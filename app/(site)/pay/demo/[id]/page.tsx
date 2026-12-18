import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { DemoPayForm } from '@/components/DemoPayForm'
import { Icon } from '@/components/icons'
import { orderById } from '@/lib/orders'
import { courseById, tariffById } from '@/lib/school'
import { requireUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Оплата', robots: { index: false } }

export default async function DemoPay({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const u = await requireUser(`/pay/demo/${id}`)
  const o = orderById(id)
  if (!o || o.user_id !== u.id || o.provider !== 'demo') notFound()
  if (o.status === 'paid') redirect(`/pay/return/${o.id}`)
  const c = courseById(o.course_id)!
  const t = tariffById(o.tariff_id)!
  return (
    <section className="section-sm">
      <div className="wrap pay-card">
        <div className="card stack">
          <div className="between">
            <span className="row small muted" style={{ gap: 6 }}>
              <Icon name="lock" className="ico-sm" /> Защищённая оплата
            </span>
            <span className="badge badge-warn">Демо</span>
          </div>
          <div>
            <h1 style={{ fontSize: 24 }}>Заказ № {o.no}</h1>
            <p className="muted small">
              «{c.title}», тариф «{t.title}»
            </p>
          </div>
          <DemoPayForm orderId={o.id} amount={o.amount} email={u.email} prevError={o.status === 'failed' ? o.error : null} />
        </div>
      </div>
    </section>
  )
}
