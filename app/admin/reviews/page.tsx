import type { Metadata } from 'next'
import Link from 'next/link'
import { PremodToggle, ReviewActions } from '@/components/admin-extras'
import { AutoSubmitSelect } from '@/components/client'
import { Avatar, Empty, PageHead, Stars } from '@/components/ui'
import { courseOptions } from '@/lib/admin'
import { reviewCounts, reviewPremod, reviewsFor, type ReviewStatus } from '@/lib/community'
import { ago, dateRu } from '@/lib/format'
import { requireAdmin } from '@/lib/session'

export const metadata: Metadata = { title: 'Отзывы' }

const TABS: { k: ReviewStatus; t: string }[] = [
  { k: 'pending', t: 'На модерации' },
  { k: 'published', t: 'Опубликованы' },
  { k: 'hidden', t: 'Скрыты' },
]

export default async function Reviews({ searchParams }: { searchParams: Promise<{ s?: string; course?: string }> }) {
  await requireAdmin()
  const sp = await searchParams
  const s = TABS.some((t) => t.k === sp.s) ? (sp.s as ReviewStatus) : 'pending'
  const courseId = Number(sp.course) || undefined
  const rows = reviewsFor(s, courseId)
  const counts = reviewCounts()
  const qs = (k: string) => `/admin/reviews?${new URLSearchParams({ ...(k !== 'pending' ? { s: k } : {}), ...(courseId ? { course: String(courseId) } : {}) })}`
  const avg = rows.length ? rows.reduce((a, r) => a + r.rating, 0) / rows.length : 0
  return (
    <div className="stack-lg">
      <PageHead title="Отзывы" sub="Новые отзывы попадают на сайт после проверки. Ответ школы показывается под отзывом на странице курса." actions={<PremodToggle on={reviewPremod()} />} />
      <nav className="tabs" aria-label="Статус">
        {TABS.map((t) => (
          <Link key={t.k} href={qs(t.k)} aria-current={s === t.k ? 'page' : undefined}>
            {t.t} <span className="count">{counts[t.k]}</span>
          </Link>
        ))}
      </nav>
      <form className="toolbar" action="/admin/reviews">
        {s !== 'pending' && <input type="hidden" name="s" value={s} />}
        <AutoSubmitSelect name="course" className="select" defaultValue={courseId ?? ''} aria-label="Курс">
          <option value="">Все курсы</option>
          {courseOptions().map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </AutoSubmitSelect>
        {rows.length > 0 && (
          <span className="small muted">
            Средняя оценка в списке: <b>{avg.toFixed(1).replace('.', ',')}</b>
          </span>
        )}
      </form>
      {rows.length === 0 ? (
        <Empty icon={s === 'pending' ? 'checkCircle' : 'star'} title={s === 'pending' ? 'Очередь пуста' : 'Здесь пока пусто'}>
          {s === 'pending' ? 'Все отзывы проверены. Новые появятся здесь, администратор получит уведомление.' : 'Отзывы с этим статусом появятся здесь.'}
        </Empty>
      ) : (
        <div className="rv-mod-list">
          {rows.map((r) => (
            <article key={r.id} className={`card rv-mod${r.rating <= 3 ? ' low' : ''}`} style={{ ['--c' as string]: r.course_color }}>
              <header className="row wrap-row" style={{ gap: 12 }}>
                <Avatar name={r.name} size="sm" />
                <div className="grow" style={{ minWidth: 0 }}>
                  <Link href={`/admin/students/${r.user_id}`} className="qq-name">
                    {r.name}
                  </Link>
                  <div className="xs muted">
                    <span className="rv-course">
                      <i /> {r.course_title}
                    </span>{' '}
                    · <span title={dateRu(r.created_at, true)}>{ago(r.created_at)}</span>
                  </div>
                </div>
                <Stars value={r.rating} />
              </header>
              <p className="rv-text">{r.text}</p>
              {r.reply && (
                <div className="rv-reply">
                  <b>Ответ школы</b>
                  <p>{r.reply}</p>
                </div>
              )}
              {r.rating <= 3 && s === 'pending' && <p className="xs muted">Невысокая оценка: стоит ответить и предложить помощь, это работает лучше, чем скрыть отзыв.</p>}
              <ReviewActions id={r.id} status={r.status} reply={r.reply} />
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
