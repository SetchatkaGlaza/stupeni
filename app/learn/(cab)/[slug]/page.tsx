import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Icon } from '@/components/icons'
import { ReviewForm } from '@/components/ReviewForm'
import { PageHead, Progress, Ring } from '@/components/ui'
import { LOCK_TEXT } from '@/lib/access'
import { isStaff } from '@/lib/auth'
import { MODES, dateRu, minutes, pl } from '@/lib/format'
import { certificateByCode, courseBySlug, myCertificates, myReview, program, progressFor } from '@/lib/school'
import { requireUser } from '@/lib/session'
import { db } from '@/lib/db'

type P = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = courseBySlug((await params).slug)
  return { title: c?.title ?? 'Курс' }
}

export default async function LearnCourse({ params }: P) {
  const { slug } = await params
  const u = await requireUser(`/learn/${slug}`)
  const course = courseBySlug(slug)
  const staff = isStaff(u)
  if (!course || (!course.published && !staff)) notFound()
  const pr = progressFor(u.id, course, { staff })
  const mods = program(course.id)
  const doneCount = pr.lessons.filter((l) => pr.completed.has(l.id)).length
  const cert = myCertificates(u.id).find((c) => c.course_id === course.id)
  const review = myReview(u.id, course.id)
  const hwStatus = new Map(
    (db.prepare('SELECT lesson_id, status FROM homeworks WHERE user_id = ? AND course_id = ?').all(u.id, course.id) as { lesson_id: number; status: string }[]).map((r) => [r.lesson_id, r.status]),
  )
  const e = pr.enrollment
  const left = pr.lessons.filter((l) => !pr.completed.has(l.id)).reduce((a, l) => a + l.duration_min, 0)
  const certRow = cert ? certificateByCode(cert.code) : null

  return (
    <div className="stack-lg">
      <PageHead
        back={{ href: '/learn', label: 'Мои курсы' }}
        title={course.title}
        sub={
          e
            ? `${pr.tariff ? `Тариф «${pr.tariff.title}»` : 'Доступ выдан школой'} · ${e.expires_at ? `доступ до ${dateRu(e.expires_at)}` : 'бессрочный доступ'} · ${MODES[course.access_mode]}`
            : staff
              ? 'Просмотр в роли сотрудника: все уроки открыты'
              : 'Доступны бесплатные уроки'
        }
        actions={
          <>
            {pr.next && (
              <Link href={`/learn/${course.slug}/${pr.next.id}`} className="btn btn-accent">
                {doneCount ? 'Продолжить' : 'Начать'} <Icon name="arrowRight" className="ico-sm" />
              </Link>
            )}
            <Link href={`/courses/${course.slug}`} className="btn btn-ghost">
              О курсе
            </Link>
          </>
        }
      />

      {pr.expired && (
        <div className="alert alert-err">
          <Icon name="clock" />
          <span>
            Срок доступа закончился {dateRu(e!.expires_at)}. Прогресс и задания сохранены. <Link href={`/courses/${course.slug}#tariffs`}>Продлить доступ</Link>
          </span>
        </div>
      )}
      {!e && !staff && (
        <div className="alert alert-accent">
          <Icon name="gift" />
          <span>
            Сейчас открыты только бесплатные уроки. <Link href={`/courses/${course.slug}#tariffs`}>Выберите тариф</Link>, чтобы открыть весь курс.
          </span>
        </div>
      )}

      <div className="dash-grid">
        <section className="program">
          {mods.map((m, mi) => {
            const mDone = m.lessons.filter((l) => pr.completed.has(l.id)).length
            return (
              <details key={m.id} className="module" open={m.lessons.some((l) => l.id === pr.next?.id) || (mi === 0 && !pr.next)}>
                <summary>
                  <span className="m-no">{mDone === m.lessons.length && m.lessons.length ? <Icon name="check" className="ico-sm" /> : mi + 1}</span>
                  <span className="grow">
                    <b>{m.title.replace(/^Модуль \d+\.\s*/, '')}</b>
                    <span className="muted small" style={{ display: 'block' }}>
                      {mDone} из {pl(m.lessons.length, 'урока', 'уроков', 'уроков')}
                    </span>
                  </span>
                  <Icon name="chevronDown" className="ico chev" />
                </summary>
                <ul className="lesson-list">
                  {m.lessons.map((l) => {
                    const s = pr.states.get(l.id)!
                    const d = pr.completed.has(l.id)
                    const hw = hwStatus.get(l.id)
                    return (
                      <li key={l.id} className="rowlink-wrap" style={{ opacity: s.open ? 1 : 0.65 }}>
                        <Icon name={d ? 'checkCircle' : s.open ? (l.video_url ? 'playCircle' : 'fileText') : 'lock'} className="ico-sm l-ico" style={d ? { color: 'var(--ok)' } : undefined} />
                        <span className="grow">
                          <Link href={`/learn/${course.slug}/${l.id}`} className="rowlink" title={s.open ? undefined : LOCK_TEXT[s.reason ?? 'buy']}>
                            {l.title}
                          </Link>
                          {!s.open && s.reason === 'drip' && s.opensAt && <span className="xs muted" style={{ display: 'block' }}>Откроется {dateRu(s.opensAt)}</span>}
                        </span>
                        <span className="tags">
                          {l.id === pr.next?.id && <span className="badge badge-accent">Сейчас</span>}
                          {hw && <span className={`badge ${hw === 'accepted' ? 'badge-ok' : hw === 'revision' ? 'badge-warn' : 'badge-info'} hide-s`}>{hw === 'accepted' ? 'Принято' : hw === 'revision' ? 'Доработать' : 'На проверке'}</span>}
                          {!!l.is_stop && l.hw_task && pr.review && <span className="badge hide-s">Стоп</span>}
                          {!!l.is_free && !e && <span className="badge badge-ok">Бесплатно</span>}
                          <span className="xs muted nowrap">{l.duration_min} мин</span>
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </details>
            )
          })}
        </section>

        <aside className="stack">
          <section className="card stack">
            <div className="row" style={{ gap: 16 }}>
              <Ring value={pr.pct} color={course.color} />
              <div className="stack-sm">
                <b>{pr.done ? 'Курс пройден!' : `Пройдено ${doneCount} из ${pr.lessons.length}`}</b>
                <span className="small muted">{pr.done ? 'Поздравляем!' : `Осталось около ${minutes(left)}`}</span>
              </div>
            </div>
            <Progress value={pr.pct} ok={pr.done} />
            {certRow ? (
              <div className="stack-sm">
                <a href={`/cert/${certRow.code}/pdf`} className="btn btn-accent btn-block">
                  <Icon name="download" className="ico-sm" /> Сертификат PDF
                </a>
                <Link href={`/cert/${certRow.code}`} className="btn btn-ghost btn-block">
                  Страница сертификата
                </Link>
              </div>
            ) : (
              <p className="xs muted">После прохождения всех уроков здесь появится именной сертификат с QR-кодом.</p>
            )}
          </section>

          {e && (
            <section className="card stack" id="review">
              <div className="row between wrap-row" style={{ gap: 8 }}>
                <h3 style={{ fontSize: 17 }}>{review ? 'Ваш отзыв' : 'Оцените курс'}</h3>
                {review && (
                  <span className={`badge ${review.status === 'published' ? 'badge-ok' : review.status === 'pending' ? 'badge-warn' : ''}`}>
                    {review.status === 'published' ? 'Опубликован' : review.status === 'pending' ? 'На проверке' : 'Скрыт'}
                  </span>
                )}
              </div>
              {review?.reply && (
                <div className="rv-reply">
                  <b>Ответ школы</b>
                  <p>{review.reply}</p>
                </div>
              )}
              {pr.pct >= 30 ? (
                <ReviewForm courseId={course.id} initial={review} />
              ) : (
                <p className="small muted">Оставить отзыв можно, когда пройдёте хотя бы треть курса. Сейчас {pr.pct}%.</p>
              )}
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
