// Цена заказа с промокодом. Чистая функция: проверка срока, лимита, привязки к курсу.

export interface PromoLite {
  code: string
  kind: 'percent' | 'fixed'
  value: number
  course_id: number | null
  max_uses: number | null
  used: number
  expires_at: string | null
  active: number
}
export interface Quote {
  base: number
  discount: number
  total: number
  promo: string | null
  error: string | null
}

/** Минимальная сумма к оплате: ЮKassa не принимает платежи меньше 1 ₽, а курс за 0 ₽ выдаётся без оплаты отдельно. */
export const MIN_TOTAL = 1

/** «2026-12-31» действует до конца дня (UTC), «2026-12-31 18:00:00» до указанного момента. */
const expiry = (s: string) => new Date(s.length <= 10 ? `${s}T23:59:59Z` : `${s.replace(' ', 'T')}Z`)

export function promoError(p: PromoLite | null, courseId: number, now = new Date()): string | null {
  if (!p) return 'Такого промокода нет'
  if (!p.active) return 'Промокод отключён'
  if (p.expires_at && expiry(p.expires_at) < now) return 'Срок действия промокода истёк'
  if (p.max_uses != null && p.used >= p.max_uses) return 'Промокод уже использован максимальное число раз'
  if (p.course_id != null && p.course_id !== courseId) return 'Промокод не действует для этого курса'
  return null
}

export function quote(price: number, p: PromoLite | null, courseId: number, now = new Date()): Quote {
  if (!p) return { base: price, discount: 0, total: price, promo: null, error: null }
  const err = promoError(p, courseId, now)
  if (err) return { base: price, discount: 0, total: price, promo: null, error: err }
  let discount = p.kind === 'percent' ? Math.round((price * Math.min(100, p.value)) / 100) : p.value
  discount = Math.min(discount, price - MIN_TOTAL)
  discount = Math.max(0, discount)
  return { base: price, discount, total: price - discount, promo: p.code.toUpperCase(), error: null }
}
