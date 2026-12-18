import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CheckoutForm } from '@/components/CheckoutForm'
import { Icon } from '@/components/icons'
import { pl } from '@/lib/format'
import { purchaseBlocker } from '@/lib/orders'
import { courseCard, tariffById } from '@/lib/school'
import { requireUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Оформление заказа', robots: { index: false } }

export default async function Checkout({ params, searchParams }: { params: Promise<{ tariff: string }>; searchParams: Promise<{ promo?: string }> }) {
  const { tariff } = await params
  const { promo } = await searchParams
  const u = await requireUser(`/checkout/${tariff}`)
  const t = tariffById(Number(tariff))
  if (!t || !t.active) notFound()
  const c = courseCard(t.course_id)
  if (!c || !c.published) notFound()
  const blocker = purchaseBlocker(u.id, t)
  return (
    <section className="section-sm">
      <div className="wrap" style={{ maxWidth: 1040 }}>
        <Link href={`/courses/${c.slug}#tariffs`} className="back">
          <Icon name="arrowLeft" className="ico-sm" /> К тарифам
        </Link>
        <h1 style={{ fontSize: 'clamp(28px, 4vw, 38px)', margin: '12px 0 28px' }}>Оформление заказа</h1>
        <div className="checkout-grid">
          <div className="card stack">
            <div className="row" style={{ gap: 16, alignItems: 'flex-start' }}>
              {c.cover && <Image src={c.cover} alt="" width={120} height={90} style={{ borderRadius: 12, objectFit: 'cover', flex: 'none' }} />}
              <div className="stack-sm">
                <span className="badge" style={{ alignSelf: 'flex-start' }}>
                  <span className="color-dot" style={{ background: c.color }} /> Тариф «{t.title}»
                </span>
                <h2 style={{ fontSize: 22 }}>{c.title}</h2>
                <span className="muted small">
                  {pl(c.lessons, 'урок', 'урока', 'уроков')} · {t.access_days ? `доступ ${pl(t.access_days, 'день', 'дня', 'дней')}` : 'бессрочный доступ'}
                  {t.hw_review ? ' · проверка заданий куратором' : ''}
                </span>
              </div>
            </div>
            <div className="divider" />
            <ul className="list" style={{ display: 'grid', gap: 10, listStyle: 'none', padding: 0, margin: 0 }}>
              {t.features.map((f) => (
                <li key={f} className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
                  <Icon name="check" className="ico-sm" style={{ color: 'var(--ok)', marginTop: 3, flex: 'none' }} /> {f}
                </li>
              ))}
            </ul>
            <div className="divider" />
            <div className="stack-sm small muted">
              <span className="row" style={{ gap: 8 }}>
                <Icon name="zap" className="ico-sm" /> Доступ откроется сразу после оплаты, письмо придёт на {u.email}
              </span>
              <span className="row" style={{ gap: 8 }}>
                <Icon name="refresh" className="ico-sm" /> Если курс не подойдёт, вернём деньги в течение 14 дней
              </span>
              <span className="row" style={{ gap: 8 }}>
                <Icon name="shield" className="ico-sm" /> Данные карты вводятся на защищённой странице платёжного сервиса
              </span>
            </div>
          </div>
          <aside className="card" style={{ position: 'sticky', top: 90 }}>
            {blocker && (
              <div className="alert alert-warn small" style={{ marginBottom: 16 }}>
                <Icon name="info" className="ico-sm" />
                <span>
                  {blocker}. <Link href={`/learn/${c.slug}`}>Перейти к урокам</Link>
                </span>
              </div>
            )}
            <CheckoutForm tariffId={t.id} price={t.price} initialCode={promo} blocker={blocker} />
          </aside>
        </div>
      </div>
    </section>
  )
}
