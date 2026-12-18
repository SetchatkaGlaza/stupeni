import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AchStrip, Heatmap, LevelCard, StreakCard } from '@/components/game'
import { Icon } from '@/components/icons'
import { CourseCard, Empty, HwBadge, Progress, Ring } from '@/components/ui'
import { isStaff } from '@/lib/auth'
import { ago, dateRu, pl } from '@/lib/format'
import { inbox } from '@/lib/notify'
import { gameStats } from '@/lib/game'
import { catalog, myCertificates, myCourses, myHomeworks } from '@/lib/school'
import { requireUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Мои курсы' }

export default async function LearnHome({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const u = await requireUser('/learn')
  const { as } = await searchParams
  // сотрудники по умолчанию попадают в админку, но могут посмотреть кабинет ученика
  if (isStaff(u) && as !== 'student') redirect(u.role === 'curator' ? '/admin/homework' : '/admin')
  const mine = myCourses(u.id)
  const hws = myHomeworks(u.id).filter((h) => h.status !== 'accepted').slice(0, 4)
  const certs = myCertificates(u.id)
  const notes = inbox(u.id, 5)
  const current = mine.find((m) => !m.progress.done && m.progress.next) ?? null
  const others = catalog().filter((c) => !mine.some((m) => m.course.id === c.id))
  const first = u.name.split(' ')[0]
  const g = gameStats(u.id)

  return (
    <div className="stack-lg">
      <div className="page-head">
        <div className="grow">
          <h1>Привет, {first}!</h1>
          <p>{mine.length ? (current ? 'Продолжим с того места, где вы остановились.' : 'Все начатые курсы пройдены. Время выбрать новый!') : 'Начните с бесплатных уроков любого курса.'}</p>
        </div>
      </div>

      {current && current.progress.next && (
        <section className="continue rowlink-wrap card-hover">
          <div className="cover">{current.course.cover && <Image src={current.course.cover} alt="" fill sizes="280px" priority />}</div>
          <div className="inner">
            <span className="badge" style={{ alignSelf: 'flex-start' }}>
              <span className="color-dot" style={{ background: current.course.color }} /> {current.course.title}
            </span>
            <div>
              <span className="xs muted">Следующий урок</span>
              <h2 style={{ fontSize: 24, marginTop: 4 }}>
                <Link href={`/learn/${current.course.slug}/${current.progress.next.id}`} className="rowlink">
                  {current.progress.next.title}
                </Link>
              </h2>
            </div>
            <div className="stack-sm" style={{ maxWidth: 420 }}>
              <Progress value={current.progress.pct} />
              <span className="small muted">
                Пройдено {current.doneCount} из {current.progress.lessons.length} · {current.progress.pct}%
                {current.lastActivity ? ` · были ${ago(current.lastActivity)}` : ''}
              </span>
            </div>
            <span className="btn btn-accent above" style={{ alignSelf: 'flex-start' }}>
              Продолжить <Icon name="arrowRight" className="ico-sm" />
            </span>
          </div>
        </section>
      )}

      {mine.length > 0 && (
        <div className="game-row">
          <LevelCard g={g} compact />
          <section className="card game-act">
            <StreakCard g={g} />
            <Heatmap days={g.days} />
          </section>
        </div>
      )}

      <div className="dash-grid">
        <section className="stack">
          <div className="between">
            <h2 style={{ fontSize: 22 }}>Мои курсы</h2>
          </div>
          {mine.length ? (
            <div className="my-grid">
              {mine.map((m) => {
                const e = m.progress.enrollment
                const exp = e?.expires_at
                return (
                  <article key={m.course.id} className="card card-hover my-course rowlink-wrap" style={{ padding: 0, overflow: 'hidden' }}>
                    <div className="cover" style={{ position: 'relative' }}>
                      {m.course.cover && <Image src={m.course.cover} alt="" fill sizes="(max-width: 640px) 100vw, 360px" />}
                    </div>
                    <div className="stack-sm" style={{ padding: 18 }}>
                      <div className="between" style={{ alignItems: 'flex-start' }}>
                        <div className="stack-sm" style={{ minWidth: 0 }}>
                          <h3 style={{ fontSize: 17 }}>
                            <Link href={`/learn/${m.course.slug}`} className="rowlink">
                              {m.course.title}
                            </Link>
                          </h3>
                          <span className="xs muted">
                            {m.progress.tariff ? `Тариф «${m.progress.tariff.title}»` : 'Доступ выдан'}
                            {m.progress.expired ? ' · доступ закончился' : exp ? ` · доступ до ${dateRu(exp)}` : ''}
                          </span>
                        </div>
                        <Ring value={m.progress.pct} color={m.course.color} />
                      </div>
                      {m.progress.done ? (
                        <span className="badge badge-ok" style={{ alignSelf: 'flex-start' }}>
                          <Icon name="award" className="ico-sm" /> Курс пройден
                        </span>
                      ) : m.progress.next ? (
                        <span className="small muted ellipsis">Дальше: {m.progress.next.title}</span>
                      ) : (
                        <span className="small muted">Ждём проверки задания или открытия урока</span>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          ) : (
            <Empty icon="book" title="У вас пока нет курсов" action={<Link href="/courses" className="btn btn-accent">Выбрать курс</Link>}>
              Первые уроки каждого курса бесплатны: откройте любой и начните прямо сейчас.
            </Empty>
          )}
        </section>

        <aside className="stack">
          {mine.length > 0 && <AchStrip g={g} />}
          {hws.length > 0 && (
            <section className="card stack-sm">
              <div className="card-head between">
                <h3 style={{ fontSize: 17 }}>Задания</h3>
                <Link href="/learn/homework" className="small muted">
                  Все
                </Link>
              </div>
              <div className="list">
                {hws.map((h) => (
                  <Link key={h.id} href={`/learn/${h.slug}/${h.lesson_id}#homework`} className="list-item">
                    <span className="grow" style={{ minWidth: 0 }}>
                      <span className="li-title ellipsis" style={{ display: 'block' }}>
                        {h.lesson}
                      </span>
                      <span className="xs muted">{h.course}</span>
                    </span>
                    <HwBadge status={h.status} />
                  </Link>
                ))}
              </div>
            </section>
          )}
          <section className="card stack-sm">
            <div className="card-head between">
              <h3 style={{ fontSize: 17 }}>Уведомления</h3>
              <Link href="/learn/notifications" className="small muted">
                Все
              </Link>
            </div>
            {notes.length ? (
              <div className="list">
                {notes.map((n) => (
                  <Link key={n.id} href={n.url ?? '/learn/notifications'} className={`list-item${n.read_at ? '' : ' unread'}`}>
                    <span className="grow" style={{ minWidth: 0 }}>
                      <span className="li-title clamp-2">{n.title}</span>
                      <span className="xs muted">{ago(n.created_at)}</span>
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="small muted">Здесь появятся ответы кураторов и новости курсов.</p>
            )}
          </section>
          {certs.length > 0 && (
            <section className="card stack-sm">
              <h3 style={{ fontSize: 17 }}>Сертификаты</h3>
              {certs.slice(0, 3).map((c) => (
                <Link key={c.id} href={`/cert/${c.code}`} className="row small" style={{ gap: 10 }}>
                  <Icon name="award" className="ico-sm" style={{ color: c.color }} />
                  <span className="grow ellipsis">{c.course_title}</span>
                  <span className="xs muted nowrap">{dateRu(c.issued_at)}</span>
                </Link>
              ))}
            </section>
          )}
        </aside>
      </div>

      {others.length > 0 && (
        <section className="stack">
          <div className="between">
            <h2 style={{ fontSize: 22 }}>{mine.length ? 'Что изучить дальше' : 'Курсы школы'}</h2>
            <Link href="/courses" className="small muted">
              Весь каталог
            </Link>
          </div>
          <div className="course-grid">
            {others.slice(0, 3).map((c) => (
              <CourseCard key={c.id} c={c} />
            ))}
          </div>
          <p className="xs muted">{pl(others.length, 'курс доступен', 'курса доступны', 'курсов доступны', true)} с бесплатными уроками.</p>
        </section>
      )}
    </div>
  )
}
