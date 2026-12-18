// Заказы и оплата. Провайдер: ЮKassa (если заданы ключи) или демо-оплата тестовой картой.
// Статус оплаты никогда не берётся из тела уведомления на веру: платёж перепроверяется запросом к API ЮKassa.
import crypto from 'node:crypto'
import { db, isDemo, tx } from './db'
import { notify, notifyStaff } from './notify'
import { quote, type PromoLite, type Quote } from './pricing'
import { rub } from './format'
import { courseById, enrollment, grantEnrollment, SchoolError, tariffById, type Tariff } from './school'

export interface Order {
  id: string
  no: number
  user_id: number
  course_id: number
  tariff_id: number
  base_price: number
  discount: number
  amount: number
  promo_code: string | null
  status: 'pending' | 'paid' | 'failed' | 'refunded' | 'canceled'
  provider: 'demo' | 'yookassa'
  provider_id: string | null
  error: string | null
  created_at: string
  paid_at: string | null
  refunded_at: string | null
}

const yk = () => (process.env.YOOKASSA_SHOP_ID && process.env.YOOKASSA_SECRET_KEY && !isDemo() ? { shop: process.env.YOOKASSA_SHOP_ID, key: process.env.YOOKASSA_SECRET_KEY } : null)
export const paymentProvider = (): Order['provider'] => (yk() ? 'yookassa' : 'demo')

export function promoByCode(code: string): PromoLite | null {
  return (db.prepare('SELECT * FROM promos WHERE code = ?').get(code.trim()) as PromoLite) ?? null
}

export function quoteFor(t: Tariff, code: string | null | undefined): Quote {
  const c = code?.trim()
  return quote(t.price, c ? promoByCode(c) : null, t.course_id)
}

export function orderById(id: string): Order | null {
  return (db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Order) ?? null
}

/** Можно ли купить тариф: нельзя купить повторно тот же или более дешёвый тариф при бессрочном доступе. */
export function purchaseBlocker(userId: number, t: Tariff): string | null {
  const e = enrollment(userId, t.course_id)
  if (!e || e.status !== 'active') return null
  const cur = e.tariff_id ? tariffById(e.tariff_id) : null
  const unlimited = !e.expires_at
  if (unlimited && cur && cur.price >= t.price) return 'У вас уже есть доступ к этому курсу'
  return null
}

export function createOrder(userId: number, tariffId: number, promoCode?: string | null): Order {
  const t = tariffById(tariffId)
  if (!t || !t.active) throw new SchoolError('Тариф недоступен')
  const course = courseById(t.course_id)
  if (!course?.published) throw new SchoolError('Курс недоступен для покупки')
  const why = purchaseBlocker(userId, t)
  if (why) throw new SchoolError(why)
  const q = quoteFor(t, promoCode)
  if (q.error) throw new SchoolError(q.error)
  const id = crypto.randomUUID()
  tx(() => {
    const no = ((db.prepare('SELECT MAX(no) n FROM orders').get() as { n: number | null }).n ?? 1000) + 1
    db.prepare('INSERT INTO orders (id, no, user_id, course_id, tariff_id, base_price, discount, amount, promo_code, provider) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
      id,
      no,
      userId,
      t.course_id,
      t.id,
      q.base,
      q.discount,
      q.total,
      q.promo,
      paymentProvider(),
    )
  })
  return orderById(id)!
}

/** Ссылка на оплату: демо-страница или страница ЮKassa. */
export async function startPayment(o: Order, baseUrl: string): Promise<string> {
  if (o.provider === 'demo') return `/pay/demo/${o.id}`
  const cfg = yk()
  if (!cfg) throw new SchoolError('Оплата временно недоступна')
  const user = db.prepare('SELECT email FROM users WHERE id = ?').get(o.user_id) as { email: string }
  const t = tariffById(o.tariff_id)!
  const course = courseById(o.course_id)!
  const value = o.amount.toFixed(2)
  const description = `Курс «${course.title}», тариф «${t.title}»`.slice(0, 128)
  const r = await fetch('https://api.yookassa.ru/v3/payments', {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${cfg.shop}:${cfg.key}`).toString('base64'),
      'Idempotence-Key': o.id,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: { value, currency: 'RUB' },
      capture: true,
      confirmation: { type: 'redirect', return_url: `${baseUrl}/pay/return/${o.id}` },
      description,
      metadata: { order_id: o.id },
      // чек по 54-ФЗ: услуга, полный расчёт
      receipt: {
        customer: { email: user.email },
        items: [
          {
            description,
            quantity: '1.00',
            amount: { value, currency: 'RUB' },
            vat_code: Number(process.env.YOOKASSA_VAT_CODE || 1),
            payment_subject: 'service',
            payment_mode: 'full_payment',
          },
        ],
      },
    }),
  })
  const j = (await r.json()) as { id?: string; confirmation?: { confirmation_url: string }; description?: string }
  if (!r.ok || !j.id || !j.confirmation) {
    console.error('[yookassa] create failed', j)
    throw new SchoolError('Не удалось создать платёж. Попробуйте ещё раз через минуту.')
  }
  db.prepare('UPDATE orders SET provider_id = ? WHERE id = ?').run(j.id, o.id)
  return j.confirmation.confirmation_url
}

/** Оплата прошла: выдаём доступ. Идемпотентно (повторный вызов ничего не делает). */
export function markPaid(orderId: string, providerId?: string): boolean {
  const changed = tx(() => {
    const o = orderById(orderId)
    if (!o || o.status === 'paid' || o.status === 'refunded') return null
    db.prepare("UPDATE orders SET status = 'paid', paid_at = datetime('now'), error = NULL, provider_id = COALESCE(?, provider_id) WHERE id = ?").run(providerId ?? null, orderId)
    if (o.promo_code) db.prepare('UPDATE promos SET used = used + 1 WHERE code = ?').run(o.promo_code)
    const t = tariffById(o.tariff_id)!
    grantEnrollment(o.user_id, o.course_id, t.id, o.id, t.access_days)
    return o
  })
  if (!changed) return false
  const course = courseById(changed.course_id)!
  const t = tariffById(changed.tariff_id)!
  const user = db.prepare('SELECT name FROM users WHERE id = ?').get(changed.user_id) as { name: string }
  void notify(changed.user_id, {
    kind: 'order',
    title: `Оплата прошла: «${course.title}»`,
    body: `Тариф «${t.title}», ${rub(changed.amount)}. Доступ к курсу открыт, можно начинать.`,
    url: `/learn/${course.slug}`,
  })
  void notifyStaff({ kind: 'order', title: `Новая оплата: ${rub(changed.amount)}`, body: `${user.name}: «${course.title}», тариф «${t.title}»`, url: '/admin/orders' }, ['admin'])
  return true
}

export function markFailed(orderId: string, error: string) {
  db.prepare("UPDATE orders SET status = CASE WHEN status = 'pending' OR status = 'failed' THEN 'failed' ELSE status END, error = ? WHERE id = ?").run(error, orderId)
}

/* ---------- демо-оплата ---------- */
const luhn = (n: string) => {
  let s = 0
  for (let i = 0; i < n.length; i++) {
    let d = Number(n[n.length - 1 - i])
    if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2
    s += d
  }
  return s % 10 === 0
}
export const DEMO_DECLINE = '4000000000000002'

export function demoPay(orderId: string, userId: number, card: string, exp: string, cvc: string): { ok: true } | { ok: false; error: string; declined?: boolean } {
  const o = orderById(orderId)
  if (!o || o.user_id !== userId) return { ok: false, error: 'Заказ не найден' }
  if (o.provider !== 'demo') return { ok: false, error: 'Этот заказ оплачивается через ЮKassa' }
  if (o.status === 'paid') return { ok: true }
  if (o.status !== 'pending' && o.status !== 'failed') return { ok: false, error: 'Заказ нельзя оплатить' }
  const n = card.replace(/\D/g, '')
  if (n.length < 16 || !luhn(n)) return { ok: false, error: 'Проверьте номер карты' }
  const m = /^(\d{2})\s*\/\s*(\d{2})$/.exec(exp.trim())
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) return { ok: false, error: 'Срок действия в формате ММ/ГГ' }
  const expEnd = new Date(Date.UTC(2000 + Number(m[2]), Number(m[1]), 1))
  if (expEnd < new Date()) return { ok: false, error: 'Срок действия карты истёк' }
  if (!/^\d{3}$/.test(cvc)) return { ok: false, error: 'CVC: три цифры на обороте карты' }
  if (n === DEMO_DECLINE) {
    const error = 'Банк отклонил платёж: недостаточно средств. Попробуйте другую карту.'
    markFailed(orderId, error)
    return { ok: false, error, declined: true }
  }
  markPaid(orderId, `demo_${crypto.randomBytes(6).toString('hex')}`)
  return { ok: true }
}

/* ---------- ЮKassa: проверка статуса ---------- */
async function fetchPayment(paymentId: string) {
  const cfg = yk()
  if (!cfg) return null
  const r = await fetch(`https://api.yookassa.ru/v3/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: 'Basic ' + Buffer.from(`${cfg.shop}:${cfg.key}`).toString('base64') },
    cache: 'no-store',
  })
  if (!r.ok) return null
  return (await r.json()) as { id: string; status: string; paid: boolean; metadata?: { order_id?: string }; cancellation_details?: { reason?: string } }
}

const CANCEL_TEXT: Record<string, string> = {
  insufficient_funds: 'Недостаточно средств на карте',
  card_expired: 'Срок действия карты истёк',
  expired_on_confirmation: 'Время на оплату истекло',
  canceled_by_merchant: 'Платёж отменён',
  permission_revoked: 'Платёж отклонён банком',
  general_decline: 'Банк отклонил платёж',
  '3d_secure_failed': 'Не пройдено подтверждение 3-D Secure',
}

export async function syncPayment(o: Order): Promise<Order> {
  if (o.provider !== 'yookassa' || !o.provider_id || o.status === 'paid') return o
  const p = await fetchPayment(o.provider_id)
  if (p?.status === 'succeeded') markPaid(o.id, p.id)
  else if (p?.status === 'canceled') markFailed(o.id, CANCEL_TEXT[p.cancellation_details?.reason ?? ''] ?? 'Платёж не прошёл')
  return orderById(o.id)!
}

/** Уведомление ЮKassa (HTTP-notification). Тело используем только как подсказку, какой платёж перепроверить. */
export async function handleYookassaNotification(body: unknown): Promise<boolean> {
  const obj = (body as { object?: { id?: string; metadata?: { order_id?: string } } })?.object
  if (!obj?.id) return false
  const p = await fetchPayment(obj.id)
  const orderId = p?.metadata?.order_id
  if (!p || !orderId) return false
  const o = orderById(orderId)
  if (!o || (o.provider_id && o.provider_id !== p.id)) return false
  if (p.status === 'succeeded') markPaid(orderId, p.id)
  else if (p.status === 'canceled') markFailed(orderId, CANCEL_TEXT[p.cancellation_details?.reason ?? ''] ?? 'Платёж не прошёл')
  return true
}
