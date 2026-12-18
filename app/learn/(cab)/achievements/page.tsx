import type { Metadata } from 'next'
import Link from 'next/link'
import { AchBadge, Heatmap, LevelCard, StreakCard } from '@/components/game'
import { Icon } from '@/components/icons'
import { PageHead } from '@/components/ui'
import { ago, num, pl } from '@/lib/format'
import { LEVELS, POINTS, gameStats, type EventKind } from '@/lib/game'
import { requireUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Достижения' }

const EV: Record<EventKind, { icon: string; label: string }> = {
  lesson: { icon: 'playCircle', label: 'Урок пройден' },
  quiz: { icon: 'quiz', label: 'Тест сдан' },
  hw: { icon: 'homework', label: 'Задание принято' },
  course: { icon: 'award', label: 'Курс пройден' },
  review: { icon: 'chat', label: 'Отзыв о курсе' },
}

export default async function AchievementsPage() {
  const u = await requireUser('/learn/achievements')
  const g = gameStats(u.id)
  const got = g.achievements.filter((a) => a.at).sort((a, b) => (a.at! < b.at! ? 1 : -1))
  const locked = g.achievements.filter((a) => !a.at)
  return (
    <div className="stack-lg">
      <PageHead title="Достижения" sub="Баллы начисляются за пройденные уроки, тесты, принятые задания и завершённые курсы. Чем больше практики, тем выше ступень." />

      <div className="game-top">
        <LevelCard g={g} />
        <div className="stack">
          <StreakCard g={g} />
          <div className="game-counts">
            <div>
              <b>{g.counts.lessons}</b>
              <span>{pl(g.counts.lessons, 'урок', 'урока', 'уроков', false)}</span>
            </div>
            <div>
              <b>{g.counts.quizzes}</b>
              <span>{pl(g.counts.quizzes, 'тест', 'теста', 'тестов', false)}</span>
            </div>
            <div>
              <b>{g.counts.hws}</b>
              <span>{pl(g.counts.hws, 'задание', 'задания', 'заданий', false)}</span>
            </div>
            <div>
              <b>{g.counts.courses}</b>
              <span>{pl(g.counts.courses, 'курс', 'курса', 'курсов', false)}</span>
            </div>
          </div>
        </div>
      </div>

      <section className="card stack">
        <div className="card-head between">
          <h2 style={{ fontSize: 20 }}>Активность</h2>
          <span className="small muted">Лучшая серия: {pl(g.bestStreak, 'день', 'дня', 'дней')}</span>
        </div>
        <Heatmap days={g.days} weeks={52} />
      </section>

      <section className="stack">
        <div className="between">
          <h2 style={{ fontSize: 22 }}>Значки</h2>
          <span className="small muted">
            Получено {g.unlocked} из {g.achievements.length}
          </span>
        </div>
        <div className="ach-grid">
          {[...got, ...locked].map((a) => (
            <AchBadge key={a.code} a={a} />
          ))}
        </div>
      </section>

      <div className="game-bottom">
        <section className="card stack">
          <h2 style={{ fontSize: 20 }}>Последние баллы</h2>
          {g.events.length ? (
            <ul className="ev-list">
              {g.events.slice(0, 12).map((e, i) => (
                <li key={`${e.kind}-${e.at}-${i}`}>
                  <span className={`ev-ico ev-${e.kind}`}>
                    <Icon name={EV[e.kind].icon} className="ico-sm" />
                  </span>
                  <span className="grow" style={{ minWidth: 0 }}>
                    <b className="ellipsis" style={{ display: 'block' }}>
                      {e.kind === 'course' || e.kind === 'review' ? EV[e.kind].label : e.title}
                    </b>
                    <span className="xs muted">
                      {e.kind === 'course' || e.kind === 'review' ? e.course : `${EV[e.kind].label} · ${e.course}`} · {ago(e.at)}
                    </span>
                  </span>
                  <span className="ev-pts">+{e.points}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">
              Пока пусто. <Link href="/learn">Откройте первый урок</Link>, и здесь появятся баллы.
            </p>
          )}
        </section>
        <section className="card stack">
          <h2 style={{ fontSize: 20 }}>Как растёт ступень</h2>
          <ul className="pts-list">
            <li>
              <span>Урок пройден</span>
              <b>+{POINTS.lesson}</b>
            </li>
            <li>
              <span>Тест сдан (на 100% ещё +{POINTS.quizAce})</span>
              <b>+{POINTS.quiz}</b>
            </li>
            <li>
              <span>Задание принято куратором</span>
              <b>+{POINTS.hw}</b>
            </li>
            <li>
              <span>Отзыв о курсе</span>
              <b>+{POINTS.review}</b>
            </li>
            <li>
              <span>Курс пройден целиком</span>
              <b>+{POINTS.course}</b>
            </li>
          </ul>
          <ol className="lv-ladder">
            {LEVELS.map((l, i) => (
              <li key={l.name} className={i + 1 < g.level.n ? 'done' : i + 1 === g.level.n ? 'cur' : undefined}>
                <span className="lv-ladder-n">{i + 1}</span>
                <span className="grow">{l.name}</span>
                <span className="xs muted">{l.min ? `от ${num(l.min)}` : 'старт'}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  )
}
