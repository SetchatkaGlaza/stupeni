import type { Metadata } from 'next'
import Link from 'next/link'
import { AutoSubmitSelect } from '@/components/client'
import { Icon } from '@/components/icons'
import { Avatar, Empty, HwBadge, PageHead } from '@/components/ui'
import { courseOptions, homeworkQueue } from '@/lib/admin'
import { ago, HW_STATUS } from '@/lib/format'
import { requireStaff } from '@/lib/session'

export const metadata: Metadata = { title: 'Проверка заданий' }

const TABS = [
  { k: 'submitted', t: 'Ждут проверки' },
  { k: 'revision', t: HW_STATUS.revision },
  { k: 'accepted', t: HW_STATUS.accepted },
  { k: 'all', t: 'Все' },
]
const DONE: Record<string, string> = { accepted: 'Задание принято. Очередь пуста, можно выдохнуть!', revision: 'Отправлено на доработку. Очередь пуста.' }

export default async function HomeworkQueue({ searchParams }: { searchParams: Promise<{ s?: string; course?: string; q?: string; done?: string }> }) {
  await requireStaff()
  const sp = await searchParams
  const s = TABS.some((t) => t.k === sp.s) ? sp.s! : 'submitted'
  const courseId = Number(sp.course) || undefined
  const q = (sp.q ?? '').trim()
  const rows = homeworkQueue({ status: s, courseId, q })
  const counts = Object.fromEntries(TABS.map((t) => [t.k, homeworkQueue({ status: t.k, courseId }).length]))
  const qs = (k: string) => `/admin/homework?${new URLSearchParams({ ...(k !== 'submitted' ? { s: k } : {}), ...(courseId ? { course: String(courseId) } : {}), ...(q ? { q } : {}) })}`
  const oldest = s === 'submitted' && rows[0] ? rows[0] : null

  return (
    <div className="stack-lg">
      <PageHead
        title="Проверка заданий"
        sub="Сначала самые давние. Обещание ученикам: ответ в течение 24 часов."
        actions={
          rows.length > 0 && s === 'submitted' ? (
            <Link href={`/admin/homework/${rows[0]!.id}`} className="btn btn-accent">
              <Icon name="play" className="ico-sm" /> Начать проверку
            </Link>
          ) : null
        }
      />
      {sp.done && DONE[sp.done] && (
        <div className="alert alert-ok" role="status">
          <Icon name="checkCircle" />
          <span>{DONE[sp.done]}</span>
        </div>
      )}

      <nav className="tabs" aria-label="Статус">
        {TABS.map((t) => (
          <Link key={t.k} href={qs(t.k)} aria-current={s === t.k ? 'page' : undefined}>
            {t.t} <span className="count">{counts[t.k]}</span>
          </Link>
        ))}
      </nav>

      <form className="toolbar" action="/admin/homework">
        {s !== 'submitted' && <input type="hidden" name="s" value={s} />}
        <input name="q" className="input search" defaultValue={q} placeholder="Поиск по имени или email ученика" aria-label="Поиск" />
        <AutoSubmitSelect name="course" className="select" defaultValue={courseId ?? ''} aria-label="Курс">
          <option value="">Все курсы</option>
          {courseOptions().map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </AutoSubmitSelect>
        <button className="btn btn-light">Найти</button>
      </form>

      {oldest && (Date.now() - new Date(oldest.updated_at.replace(' ', 'T') + 'Z').getTime()) / 36e5 > 24 && (
        <div className="alert alert-warn">
          <Icon name="clock" />
          <span>Есть задания, которые ждут дольше 24 часов. Начните с них: они первые в списке.</span>
        </div>
      )}

      {rows.length ? (
        <div className="card" style={{ padding: 0 }}>
          <div className="list">
            {rows.map((h) => {
              const hours = (Date.now() - new Date(h.updated_at.replace(' ', 'T') + 'Z').getTime()) / 36e5
              return (
                <Link key={h.id} href={`/admin/homework/${h.id}`} className="list-item" style={{ padding: '14px 20px' }}>
                  <Avatar name={h.name} size="sm" />
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="li-title ellipsis" style={{ display: 'block' }}>
                      {h.name} <span className="muted" style={{ fontWeight: 400 }}>· {h.lesson}</span>
                    </span>
                    <span className="xs muted row wrap-row" style={{ gap: 6 }}>
                      <span className="color-dot" style={{ background: h.color, width: 8, height: 8 }} />
                      {h.course}
                      {h.is_stop ? <span className="badge badge-line">стоп-урок</span> : null}
                      {h.attempts > 1 ? <span>· попытка {h.attempts}</span> : null}
                      {h.curator && h.status !== 'submitted' ? <span>· проверил(а) {h.curator}</span> : null}
                    </span>
                  </span>
                  <span className="stack-sm" style={{ alignItems: 'flex-end', gap: 4 }}>
                    <HwBadge status={h.status} />
                    <span className={`xs muted nowrap queue-age${h.status === 'submitted' && hours > 24 ? ' late' : ''}`}>{ago(h.updated_at)}</span>
                  </span>
                </Link>
              )
            })}
          </div>
        </div>
      ) : (
        <Empty icon="checkCircle" title={s === 'submitted' ? 'Очередь пуста' : 'Ничего не найдено'}>
          {s === 'submitted' ? 'Все задания проверены. Новые появятся здесь, а уведомление придёт в Telegram.' : 'Попробуйте изменить фильтры.'}
        </Empty>
      )}
    </div>
  )
}
