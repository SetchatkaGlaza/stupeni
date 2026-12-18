import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { extendAction, grantAction, refundAction, revokeAction } from '@/app/actions/admin'
import { ActionForm, ConfirmButton, Submit } from '@/components/client'
import { Icon } from '@/components/icons'
import { Avatar, Empty, HwBadge, OrderBadge, PageHead, Progress } from '@/components/ui'
import { courseOptions, studentEnrollments, studentHomeworks, studentOrders, tariffOptions } from '@/lib/admin'
import { db } from '@/lib/db'
import { ago, dateRu, rub } from '@/lib/format'
import { requireStaff } from '@/lib/session'

export const metadata: Metadata = { title: 'Ученик' }

export default async function Student({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStaff()
  const admin = me.role === 'admin'
  const id = Number((await params).id)
  const u = db.prepare('SELECT id, name, email, phone, role, tg_username, tg_chat_id, created_at, last_seen_at FROM users WHERE id = ?').get(id) as
    | { id: number; name: string; email: string; phone: string | null; role: string; tg_username: string | null; tg_chat_id: string | null; created_at: string; last_seen_at: string | null }
    | undefined
  if (!u) notFound()
  const enr = studentEnrollments(id)
  const orders = studentOrders(id)
  const hws = studentHomeworks(id)
  const certs = db.prepare('SELECT c.code, c.issued_at, co.title FROM certificates c JOIN courses co ON co.id = c.course_id WHERE c.user_id = ? ORDER BY c.issued_at DESC').all(id) as { code: string; issued_at: string; title: string }[]
  const spent = orders.filter((o) => o.status === 'paid').reduce((a, o) => a + o.amount, 0)
  const has = new Set(enr.filter((e) => e.status === 'active').map((e) => e.course_id))
  const free = courseOptions().filter((c) => !has.has(c.id))
  const tariffs = tariffOptions()

  return (
    <div className="stack-lg">
      <PageHead back={{ href: '/admin/students', label: 'Ученики' }} title={u.name} sub={u.role !== 'student' ? `Сотрудник: ${u.role === 'admin' ? 'администратор' : 'куратор'}` : `В школе с ${dateRu(u.created_at)}`} />

      <div className="split">
        <div className="stack-lg" style={{ minWidth: 0 }}>
          <section className="card stack">
            <h2 className="h3">Курсы</h2>
            {enr.length ? (
              <div className="stack">
                {enr.map((e) => {
                  const expired = !!e.expires_at && new Date(e.expires_at.replace(' ', 'T') + 'Z') < new Date()
                  return (
                    <div key={e.course_id} className="tariff-edit stack-sm">
                      <div className="between" style={{ alignItems: 'flex-start' }}>
                        <div style={{ minWidth: 0 }}>
                          <b className="row" style={{ gap: 8 }}>
                            <span className="color-dot" style={{ background: e.color }} /> {e.title}
                          </b>
                          <span className="xs muted">
                            {e.tariff ?? 'без тарифа'} · с {dateRu(e.started_at)} · {e.expires_at ? `${expired ? 'доступ истёк' : 'доступ до'} ${dateRu(e.expires_at)}` : 'бессрочно'}
                          </span>
                        </div>
                        {e.status === 'revoked' ? (
                          <span className="badge badge-err">доступ закрыт</span>
                        ) : e.completed_at ? (
                          <span className="badge badge-ok">пройден</span>
                        ) : expired ? (
                          <span className="badge badge-warn">истёк</span>
                        ) : (
                          <span className="badge badge-info">учится</span>
                        )}
                      </div>
                      <div className="row" style={{ gap: 10 }}>
                        <div className="grow">
                          <Progress value={e.pct} small />
                        </div>
                        <span className="xs muted num nowrap">
                          {e.done} из {e.total}
                        </span>
                      </div>
                      {admin && (
                        <div className="row wrap-row" style={{ gap: 8 }}>
                          {e.status === 'active' && e.expires_at && (
                            <ActionForm action={extendAction} className="row" toast refresh>
                              <input type="hidden" name="user" value={u.id} />
                              <input type="hidden" name="course" value={e.course_id} />
                              <select name="days" className="select input-sm" style={{ width: 'auto' }} aria-label="На сколько продлить" defaultValue="30">
                                <option value="7">+7 дней</option>
                                <option value="30">+30 дней</option>
                                <option value="90">+90 дней</option>
                                <option value="365">+1 год</option>
                              </select>
                              <Submit className="btn btn-light btn-sm">Продлить</Submit>
                            </ActionForm>
                          )}
                          {e.status === 'active' ? (
                            <ConfirmButton action={revokeAction} fields={{ user: u.id, course: e.course_id }} confirm={`Закрыть доступ к курсу «${e.title}»? Прогресс сохранится.`} className="btn btn-ghost btn-sm">
                              Закрыть доступ
                            </ConfirmButton>
                          ) : null}
                          <Link href={`/learn/${e.slug}`} className="btn btn-ghost btn-sm" target="_blank">
                            Программа <Icon name="external" className="ico-sm" />
                          </Link>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="muted">Курсов пока нет</p>
            )}
            {admin && free.length > 0 && (
              <details className="tariff-edit">
                <summary>
                  <Icon name="plus" className="ico-sm" /> <b>Выдать доступ вручную</b> <span className="muted small">(подарок, оплата по счёту, бартер)</span>
                </summary>
                <ActionForm action={grantAction} className="form-grid" toast refresh>
                  <input type="hidden" name="user" value={u.id} />
                  <div className="field">
                    <label htmlFor="g-course">Курс</label>
                    <select id="g-course" name="course" className="select" required>
                      {free.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="g-tariff">Тариф</label>
                    <select id="g-tariff" name="tariff" className="select">
                      <option value="">Без тарифа (только уроки)</option>
                      {tariffs
                        .filter((t) => free.some((c) => c.id === t.course_id))
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {free.find((c) => c.id === t.course_id)!.title}: {t.title}
                          </option>
                        ))}
                    </select>
                    <span className="hint">Тариф должен быть от выбранного курса</span>
                  </div>
                  <div className="field">
                    <label htmlFor="g-days">Срок, дней</label>
                    <input id="g-days" name="days" type="number" min={1} max={3650} className="input" placeholder="бессрочно" />
                  </div>
                  <div className="field" style={{ justifyContent: 'flex-end', alignItems: 'flex-start' }}>
                    <Submit>Выдать доступ</Submit>
                  </div>
                </ActionForm>
              </details>
            )}
          </section>

          <section className="card stack">
            <h2 className="h3">Домашние задания</h2>
            {hws.length ? (
              <div className="list">
                {hws.map((h) => (
                  <Link key={h.id} href={`/admin/homework/${h.id}`} className="list-item">
                    <span className="grow" style={{ minWidth: 0 }}>
                      <span className="li-title ellipsis" style={{ display: 'block' }}>
                        {h.lesson}
                      </span>
                      <span className="xs muted">
                        {h.course} · {ago(h.updated_at)}
                        {h.attempts > 1 ? ` · попытка ${h.attempts}` : ''}
                      </span>
                    </span>
                    <HwBadge status={h.status} />
                  </Link>
                ))}
              </div>
            ) : (
              <p className="muted">Заданий нет</p>
            )}
          </section>

          {admin && (
            <section className="card stack">
              <h2 className="h3">Заказы</h2>
              {orders.length ? (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>№</th>
                        <th>Курс и тариф</th>
                        <th className="r">Сумма</th>
                        <th>Статус</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((o) => (
                        <tr key={o.id}>
                          <td className="num nowrap">
                            {o.no}
                            <div className="xs muted">{dateRu(o.created_at)}</div>
                          </td>
                          <td>
                            {o.course}
                            <div className="xs muted">
                              {o.tariff}
                              {o.promo_code ? ` · ${o.promo_code}` : ''}
                            </div>
                          </td>
                          <td className="r num nowrap">{rub(o.amount)}</td>
                          <td>
                            <OrderBadge status={o.status} />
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
              ) : (
                <Empty icon="cart" title="Заказов нет" />
              )}
            </section>
          )}
        </div>

        <aside className="stack" style={{ position: 'sticky', top: 84 }}>
          <section className="card stack">
            <div className="row">
              <Avatar name={u.name} size="lg" />
              <div style={{ minWidth: 0 }}>
                <b style={{ display: 'block' }}>{u.name}</b>
                <a href={`mailto:${u.email}`} className="small ellipsis" style={{ display: 'block' }}>
                  {u.email}
                </a>
              </div>
            </div>
            <dl className="kv">
              <dt>Телефон</dt>
              <dd>{u.phone ? <a href={`tel:${u.phone.replace(/[^\d+]/g, '')}`}>{u.phone}</a> : '—'}</dd>
              <dt>Telegram</dt>
              <dd>{u.tg_chat_id ? (u.tg_username ? `@${u.tg_username}` : 'подключён') : 'не подключён'}</dd>
              <dt>Был(а) в сети</dt>
              <dd>{u.last_seen_at ? ago(u.last_seen_at) : 'не заходил(а)'}</dd>
              {admin && (
                <>
                  <dt>Оплачено</dt>
                  <dd>{rub(spent)}</dd>
                </>
              )}
            </dl>
          </section>
          {certs.length > 0 && (
            <section className="card stack-sm">
              <h3 className="h3" style={{ fontSize: 16 }}>
                Сертификаты
              </h3>
              {certs.map((c) => (
                <Link key={c.code} href={`/cert/${c.code}`} target="_blank" className="between small" style={{ padding: '4px 0' }}>
                  <span className="ellipsis">{c.title}</span>
                  <span className="mono xs muted">{c.code}</span>
                </Link>
              ))}
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
