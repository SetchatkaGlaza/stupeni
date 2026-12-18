import type { Metadata } from 'next'
import Link from 'next/link'
import { refundAction } from '@/app/actions/admin'
import { AutoSubmitSelect, ConfirmButton } from '@/components/client'
import { Icon } from '@/components/icons'
import { Empty, OrderBadge, PageHead } from '@/components/ui'
import { courseOptions, orders, ordersSummary } from '@/lib/admin'
import { dateRu, dateShort, num, ORDER_STATUS, pl, rub } from '@/lib/format'
import { requireAdmin } from '@/lib/session'

export const metadata: Metadata = { title: 'Заказы' }

const PROVIDER: Record<string, string> = { yookassa: 'ЮKassa', demo: 'Демо', manual: 'Вручную', free: 'Бесплатно' }

export default async function Orders({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; course?: string }> }) {
  await requireAdmin()
  const sp = await searchParams
  const f = { status: sp.status && ORDER_STATUS[sp.status] ? sp.status : 'all', q: (sp.q ?? '').trim(), courseId: Number(sp.course) || undefined }
  const rows = orders(f, 200)
  const sum = ordersSummary(f)
  const qs = new URLSearchParams({ ...(f.status !== 'all' ? { status: f.status } : {}), ...(f.q ? { q: f.q } : {}), ...(f.courseId ? { course: String(f.courseId) } : {}) }).toString()

  return (
    <div className="stack-lg">
      <PageHead
        title="Заказы"
        sub={`Оплачено ${pl(sum.paid, 'заказ', 'заказа', 'заказов')} на ${rub(sum.sum)}${qs ? ' по фильтру' : ''}`}
        actions={
          <a href={`/admin/orders/export${qs ? `?${qs}` : ''}`} className="btn btn-light btn-sm">
            <Icon name="download" className="ico-sm" /> Выгрузить в Excel (CSV)
          </a>
        }
      />
      <form className="toolbar" action="/admin/orders">
        <input name="q" className="input search" defaultValue={f.q} placeholder="Номер заказа, имя или email" aria-label="Поиск" />
        <AutoSubmitSelect name="status" className="select" defaultValue={f.status} aria-label="Статус">
          <option value="all">Все статусы</option>
          {Object.entries(ORDER_STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </AutoSubmitSelect>
        <AutoSubmitSelect name="course" className="select" defaultValue={f.courseId ?? ''} aria-label="Курс">
          <option value="">Все курсы</option>
          {courseOptions().map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </AutoSubmitSelect>
        <button className="btn btn-light">Найти</button>
      </form>

      {rows.length ? (
        <>
          <div className="card adm-table" style={{ padding: 0 }}>
            <div className="table-wrap" style={{ border: 0 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>№</th>
                    <th>Ученик</th>
                    <th>Курс и тариф</th>
                    <th className="r">Сумма</th>
                    <th>Статус</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((o) => (
                    <tr key={o.id}>
                      <td className="num nowrap">
                        <b>{o.no}</b>
                        <div className="xs muted">{dateShort(o.created_at)}</div>
                      </td>
                      <td>
                        <Link href={`/admin/students/${o.user_id}`}>{o.name}</Link>
                        <div className="xs muted">{o.email}</div>
                      </td>
                      <td>
                        {o.course}
                        <div className="xs muted">
                          {o.tariff} · {PROVIDER[o.provider] ?? o.provider}
                        </div>
                      </td>
                      <td className="r num nowrap">
                        <b>{rub(o.amount)}</b>
                        {o.discount ? (
                          <div className="xs muted">
                            <s>{rub(o.base_price)}</s> {o.promo_code ?? 'скидка'}
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <span title={o.error ?? undefined}>
                          <OrderBadge status={o.status} />
                        </span>
                      </td>
                      <td className="r">
                        {o.status === 'paid' && (
                          <ConfirmButton action={refundAction} fields={{ order: o.id }} confirm={`Оформить возврат ${rub(o.amount)} по заказу №${o.no}? Доступ к курсу по этому заказу закроется.`} className="btn btn-ghost btn-xs">
                            Возврат
                          </ConfirmButton>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="adm-cards card" style={{ padding: 0 }}>
            <div className="list">
              {rows.map((o) => (
                <Link key={o.id} href={`/admin/students/${o.user_id}`} className="list-item">
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="li-title ellipsis" style={{ display: 'block' }}>
                      №{o.no} · {o.name}
                    </span>
                    <span className="xs muted">
                      {o.course} · {dateRu(o.created_at)}
                    </span>
                  </span>
                  <span className="stack-sm" style={{ alignItems: 'flex-end', gap: 4 }}>
                    <b className="num nowrap">{rub(o.amount)}</b>
                    <OrderBadge status={o.status} />
                  </span>
                </Link>
              ))}
            </div>
          </div>
          {rows.length === 200 && <p className="small muted">Показаны последние 200 заказов. Полный список в выгрузке CSV ({num(sum.paid)} оплаченных).</p>}
        </>
      ) : (
        <Empty icon="cart" title="Заказов не найдено">
          Измените фильтры или поисковый запрос.
        </Empty>
      )}
    </div>
  )
}
