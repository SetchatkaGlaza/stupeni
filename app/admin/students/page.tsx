import type { Metadata } from 'next'
import Link from 'next/link'
import { AutoSubmitSelect } from '@/components/client'
import { Icon } from '@/components/icons'
import { Avatar, Empty, PageHead } from '@/components/ui'
import { courseOptions, students } from '@/lib/admin'
import { ago, dateRu, num, pl, rub } from '@/lib/format'
import { requireStaff } from '@/lib/session'

export const metadata: Metadata = { title: 'Ученики' }

export default async function Students({ searchParams }: { searchParams: Promise<{ q?: string; course?: string; page?: string }> }) {
  await requireStaff()
  const sp = await searchParams
  const q = (sp.q ?? '').trim()
  const courseId = Number(sp.course) || undefined
  const page = Math.max(1, Number(sp.page) || 1)
  const r = students(q, courseId, page)
  const link = (p: number) => `/admin/students?${new URLSearchParams({ ...(q ? { q } : {}), ...(courseId ? { course: String(courseId) } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`

  return (
    <div className="stack-lg">
      <PageHead title="Ученики" sub={`${pl(r.total, 'ученик', 'ученика', 'учеников')}${q || courseId ? ' по фильтру' : ' в школе'}`} />
      <form className="toolbar" action="/admin/students">
        <input name="q" className="input search" defaultValue={q} placeholder="Имя или email" aria-label="Поиск" />
        <AutoSubmitSelect name="course" className="select" defaultValue={courseId ?? ''} aria-label="Курс">
          <option value="">Все курсы</option>
          {courseOptions().map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </AutoSubmitSelect>
        <button className="btn btn-light">
          <Icon name="search" className="ico-sm" /> Найти
        </button>
      </form>

      {r.rows.length ? (
        <>
          <div className="card adm-table" style={{ padding: 0 }}>
            <div className="table-wrap" style={{ border: 0 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Ученик</th>
                    <th className="r">Курсов</th>
                    <th className="r">Оплачено</th>
                    <th>Регистрация</th>
                    <th>Был(а) в сети</th>
                    <th>Telegram</th>
                  </tr>
                </thead>
                <tbody>
                  {r.rows.map((s) => (
                    <tr key={s.id} className="rowlink-wrap">
                      <td>
                        <Link href={`/admin/students/${s.id}`} className="rowlink row" style={{ gap: 10 }}>
                          <Avatar name={s.name} size="sm" />
                          <span style={{ minWidth: 0 }}>
                            <b style={{ display: 'block' }}>{s.name}</b>
                            <span className="xs muted">{s.email}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="r num">{s.courses}</td>
                      <td className="r num">{s.spent ? rub(s.spent) : <span className="muted">—</span>}</td>
                      <td className="nowrap small">{dateRu(s.created_at)}</td>
                      <td className="nowrap small muted">{s.last_seen_at ? ago(s.last_seen_at) : 'не заходил(а)'}</td>
                      <td>{s.tg_chat_id ? <span className="badge badge-info">подключён</span> : <span className="muted small">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="adm-cards card" style={{ padding: 0 }}>
            <div className="list">
              {r.rows.map((s) => (
                <Link key={s.id} href={`/admin/students/${s.id}`} className="list-item">
                  <Avatar name={s.name} size="sm" />
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="li-title ellipsis" style={{ display: 'block' }}>
                      {s.name}
                    </span>
                    <span className="xs muted">
                      {pl(s.courses, 'курс', 'курса', 'курсов')} · {s.spent ? rub(s.spent) : 'без оплат'}
                    </span>
                  </span>
                  <Icon name="chevronRight" className="ico-sm faint" />
                </Link>
              ))}
            </div>
          </div>
          {r.pages > 1 && (
            <nav className="pager" aria-label="Страницы">
              {page > 1 ? (
                <Link href={link(page - 1)} className="btn btn-light btn-sm">
                  <Icon name="arrowLeft" className="ico-sm" /> Назад
                </Link>
              ) : (
                <span />
              )}
              <span className="small muted">
                Страница {page} из {r.pages} · всего {num(r.total)}
              </span>
              {page < r.pages ? (
                <Link href={link(page + 1)} className="btn btn-light btn-sm">
                  Дальше <Icon name="arrowRight" className="ico-sm" />
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </>
      ) : (
        <Empty icon="users" title="Никого не нашли">
          Попробуйте другой запрос или сбросьте фильтр по курсу.
        </Empty>
      )}
    </div>
  )
}
