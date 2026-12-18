// Блоки геймификации для кабинета ученика (серверные компоненты).
import Link from 'next/link'
import { CelebrationPopup } from './celebrate'
import { Icon } from './icons'
import { dateRu, dateShort, num, pl } from '@/lib/format'
import { LEVELS, pendingCelebration, type Achievement, type GameStats } from '@/lib/game'

/** Ставит всплывашку, если есть непоказанные достижения или новый уровень. */
export function CelebrationGate({ userId }: { userId: number }) {
  const c = pendingCelebration(userId)
  if (!c.achievements.length && !c.level) return null
  return <CelebrationPopup achievements={c.achievements.map(({ code, title, text, icon }) => ({ code, title, text, icon }))} level={c.level} />
}

/** Ступени уровней: пройденные закрашены, текущая подсвечена. */
export function LevelStairs({ n }: { n: number }) {
  return (
    <div className="lv-stairs" aria-hidden>
      {LEVELS.map((l, i) => (
        <i key={l.name} className={i + 1 < n ? 'done' : i + 1 === n ? 'cur' : undefined} style={{ height: `${22 + i * 9}%` }} />
      ))}
    </div>
  )
}

export function LevelCard({ g, compact = false }: { g: GameStats; compact?: boolean }) {
  const L = g.level
  return (
    <section className={`lv-card${compact ? ' compact' : ''}`}>
      <div className="lv-top">
        <div>
          <span className="lv-kicker">Ваша ступень</span>
          <div className="lv-n">
            <b>{L.n}</b>
            <span>
              <strong>{L.name}</strong>
              <span>{num(g.points)} {pl(g.points, 'балл', 'балла', 'баллов', false)}</span>
            </span>
          </div>
        </div>
        <LevelStairs n={L.n} />
      </div>
      {compact && (
        <div className="lv-mini">
          <div>
            <b>+{num(g.week)}</b>
            <span>за 7 дней</span>
          </div>
          <div>
            <b>
              {g.unlocked}/{g.achievements.length}
            </b>
            <span>значков</span>
          </div>
          <div>
            <b>{g.bestStreak}</b>
            <span>лучшая серия</span>
          </div>
        </div>
      )}
      <div className="lv-bar" role="progressbar" aria-valuenow={L.pct} aria-valuemin={0} aria-valuemax={100} aria-label="До следующей ступени">
        <i style={{ width: `${L.pct}%` }} />
      </div>
      <span className="lv-next">{L.next ? `До ступени ${L.next.n} «${L.next.name}» ещё ${pl(L.toNext, 'балл', 'балла', 'баллов')}` : 'Вы на вершине лестницы!'}</span>
    </section>
  )
}

export function StreakCard({ g }: { g: GameStats }) {
  const hot = g.streak > 0
  return (
    <section className={`streak-card${hot ? ' hot' : ''}`}>
      <span className="streak-ico">
        <Icon name="flame" />
      </span>
      <div className="grow">
        <b className="streak-n">{pl(g.streak, 'день', 'дня', 'дней')} подряд</b>
        <span className="streak-sub">
          {hot ? (g.activeToday ? 'Сегодня вы уже занимались. Отлично!' : 'Пройдите урок сегодня, чтобы не прервать серию') : 'Пройдите урок сегодня и начните новую серию'}
        </span>
      </div>
      <span className="streak-best" title="Лучшая серия">
        <Icon name="trophy" className="ico-sm" /> {g.bestStreak}
      </span>
    </section>
  )
}

const LV = (n: number) => (n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 5 ? 3 : 4)
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']

/** Тепловая карта активности: последние N недель, колонки по неделям, строки пн–вс. */
export function Heatmap({ days: all, weeks: count = 26 }: { days: { date: string; n: number }[]; weeks?: number }) {
  // days начинается с понедельника, поэтому отрезаем целые недели с начала
  const fullWeeks = Math.ceil(all.length / 7)
  const days = all.slice(Math.max(0, fullWeeks - count) * 7)
  const weeks: { date: string; n: number }[][] = []
  days.forEach((d, i) => {
    if (i % 7 === 0) weeks.push([])
    weeks[weeks.length - 1]!.push(d)
  })
  const active = days.filter((d) => d.n).length
  return (
    <div className="heat">
      <div className="heat-scroll">
        <div className="heat-months" aria-hidden>
          {weeks.map((w, i) => {
            const m = Number(w[0]!.date.slice(5, 7)) - 1
            const prev = i ? Number(weeks[i - 1]![0]!.date.slice(5, 7)) - 1 : -1
            return <span key={w[0]!.date}>{m !== prev ? MONTHS[m] : ''}</span>
          })}
        </div>
        <div className="heat-grid" role="img" aria-label={`Активных дней за ${pl(weeks.length, 'неделю', 'недели', 'недель')}: ${active}`}>
          {weeks.map((w) => (
            <div key={w[0]!.date} className="heat-col">
              {w.map((d) => (
                <i key={d.date} className={`h${LV(d.n)}`} title={`${dateShort(d.date + 'T12:00:00Z')}: ${d.n ? pl(d.n, 'действие', 'действия', 'действий') : 'нет активности'}`} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="heat-legend">
        <span>
          {pl(active, 'активный день', 'активных дня', 'активных дней')} за {weeks.length >= 52 ? 'год' : pl(weeks.length, 'неделю', 'недели', 'недель')}
        </span>
        <span className="heat-scale" aria-hidden>
          меньше <i className="h0" />
          <i className="h1" />
          <i className="h2" />
          <i className="h3" />
          <i className="h4" /> больше
        </span>
      </div>
    </div>
  )
}

export function AchBadge({ a }: { a: Achievement }) {
  return (
    <div className={`ach${a.at ? ' on' : ''}`} title={a.at ? `Получено ${dateRu(a.at)}` : 'Ещё не получено'}>
      <span className="ach-ico">
        <Icon name={a.at ? a.icon : 'lock'} />
      </span>
      <b>{a.title}</b>
      <span className="ach-text">{a.text}</span>
      {a.at && <span className="ach-date">{dateShort(a.at)}</span>}
    </div>
  )
}

/** Компактная полоса последних достижений для главной кабинета. */
export function AchStrip({ g }: { g: GameStats }) {
  const got = g.achievements.filter((a) => a.at).sort((a, b) => (a.at! < b.at! ? 1 : -1))
  const next = g.achievements.filter((a) => !a.at).slice(0, Math.max(0, 5 - got.length))
  return (
    <section className="card stack-sm">
      <div className="card-head between">
        <h3 style={{ fontSize: 17 }}>Достижения</h3>
        <Link href="/learn/achievements" className="small muted">
          {g.unlocked} из {g.achievements.length}
        </Link>
      </div>
      <div className="ach-strip">
        {[...got.slice(0, 5), ...next].map((a) => (
          <span key={a.code} className={`ach-dot${a.at ? ' on' : ''}`} title={`${a.title}: ${a.text}`}>
            <Icon name={a.at ? a.icon : 'lock'} />
          </span>
        ))}
      </div>
    </section>
  )
}
