import type { Metadata } from 'next'
import { BroadcastForm } from '@/components/admin-extras'
import { Icon } from '@/components/icons'
import { PageHead } from '@/components/ui'
import { db } from '@/lib/db'
import { audienceMatrix, broadcasts, SEGMENTS } from '@/lib/community'
import { ago, dateRu, pl } from '@/lib/format'
import { requireAdmin } from '@/lib/session'
import { tgEnabled } from '@/lib/telegram'

export const metadata: Metadata = { title: 'Рассылка' }

const CH: Record<string, string> = { inapp: 'Кабинет', tg: 'Telegram', email: 'Почта' }

export default async function Broadcast() {
  await requireAdmin()
  const courses = db.prepare('SELECT id, title, color FROM courses ORDER BY sort, id').all() as { id: number; title: string; color: string }[]
  const matrix = audienceMatrix(courses.map((c) => c.id))
  const history = broadcasts(20)
  return (
    <div className="stack-lg">
      <PageHead title="Рассылка" sub="Сообщение ученикам курса или всей школы: в кабинет, в Telegram и на почту. Сотрудникам не отправляется." />
      <BroadcastForm courses={courses} segments={Object.entries(SEGMENTS).map(([k, t]) => ({ k, t }))} matrix={matrix} tg={tgEnabled()} mail={!!process.env.SMTP_URL} />
      <section className="stack">
        <h2 style={{ fontSize: 20 }}>История рассылок</h2>
        {history.length === 0 ? (
          <p className="muted small">Рассылок пока не было.</p>
        ) : (
          <div className="bc-history">
            {history.map((b) => (
              <article key={b.id} className="card bc-item">
                <span className="bc-ico">
                  <Icon name="megaphone" className="ico-sm" />
                </span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <b>{b.title}</b>
                  {b.body && <p className="small muted clamp-2">{b.body}</p>}
                  <div className="bc-tags">
                    <span className="badge">{b.course_title ?? 'Вся школа'}</span>
                    <span className="badge">{SEGMENTS[b.segment] ?? b.segment}</span>
                    {b.channels.map((c) => (
                      <span key={c} className="badge badge-line">
                        {CH[c] ?? c}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="bc-stat">
                  <b>{b.recipients}</b>
                  <span className="xs muted">{pl(b.recipients, 'получатель', 'получателя', 'получателей', false)}</span>
                  <span className="xs muted" title={dateRu(b.created_at, true)}>
                    {ago(b.created_at)}
                    {b.author ? ` · ${b.author.split(' ')[0]}` : ''}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
