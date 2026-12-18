import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Icon } from '@/components/icons'
import { rub } from '@/lib/format'
import { orderById, syncPayment } from '@/lib/orders'
import { courseById, tariffById } from '@/lib/school'
import { requireUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Статус оплаты', robots: { index: false } }

export default async function PayReturn({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const u = await requireUser(`/pay/return/${id}`)
  const raw = orderById(id)
  if (!raw || raw.user_id !== u.id) notFound()
  const o = await syncPayment(raw)
  const c = courseById(o.course_id)!
  const t = tariffById(o.tariff_id)!
  const retry = o.provider === 'demo' ? `/pay/demo/${o.id}` : `/checkout/${o.tariff_id}`
  return (
    <div className="auth-page">
      <div className="auth-card stack center">
        {o.status === 'paid' ? (
          <>
            <div className="result-ico">
              <Icon name="checkCircle" />
            </div>
            <h1 style={{ fontSize: 26 }}>Оплата прошла!</h1>
            <p className="muted">
              Заказ № {o.no} на {rub(o.amount)} оплачен. Курс «{c.title}» (тариф «{t.title}») уже в вашем кабинете, чек отправлен на {u.email}.
            </p>
            <Link href={`/learn/${c.slug}`} className="btn btn-accent btn-lg btn-block">
              Начать обучение <Icon name="arrowRight" className="ico-sm" />
            </Link>
            <Link href="/learn/profile#orders" className="small muted">
              История заказов
            </Link>
          </>
        ) : o.status === 'pending' ? (
          <>
            <div className="result-ico wait">
              <Icon name="clock" />
            </div>
            <h1 style={{ fontSize: 26 }}>Ждём подтверждения</h1>
            <p className="muted">Банк ещё обрабатывает платёж по заказу № {o.no}. Обычно это занимает до минуты: обновите страницу. Как только оплата пройдёт, доступ откроется автоматически.</p>
            <a href={`/pay/return/${o.id}`} className="btn btn-accent btn-block">
              <Icon name="refresh" className="ico-sm" /> Обновить статус
            </a>
            <Link href={retry} className="small muted">
              Вернуться к оплате
            </Link>
          </>
        ) : (
          <>
            <div className="result-ico bad">
              <Icon name="x" />
            </div>
            <h1 style={{ fontSize: 26 }}>{o.status === 'refunded' ? 'Заказ возвращён' : 'Оплата не прошла'}</h1>
            <p className="muted">{o.status === 'refunded' ? `Деньги по заказу № ${o.no} возвращены.` : (o.error ?? 'Платёж отклонён.') + ' Деньги не списаны.'}</p>
            {o.status !== 'refunded' && (
              <Link href={retry} className="btn btn-accent btn-block">
                Попробовать снова
              </Link>
            )}
            <Link href={`/courses/${c.slug}`} className="small muted">
              К странице курса
            </Link>
          </>
        )}
      </div>
    </div>
  )
}
