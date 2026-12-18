// Геймификация: баллы, уровни-ступени, серии дней подряд, тепловая карта и достижения.
// Всё считается из уже существующих данных (прогресс, тесты, задания, сертификаты, отзывы),
// поэтому баллы нельзя «накрутить» отдельным запросом и они всегда совпадают с реальной учёбой.
// Отдельно хранится только факт «ученик уже видел всплывашку о достижении».
import { db } from './db'
import { toDate } from './format'

const TZ = process.env.SCHOOL_TZ || 'Europe/Moscow'

export const POINTS = { lesson: 10, quiz: 15, quizAce: 10, hw: 30, course: 100, review: 20 } as const

export const LEVELS = [
  { min: 0, name: 'Старт' },
  { min: 50, name: 'Разминка' },
  { min: 150, name: 'В ритме' },
  { min: 300, name: 'Практик' },
  { min: 500, name: 'Уверенный' },
  { min: 800, name: 'Профи' },
  { min: 1200, name: 'Эксперт' },
  { min: 1700, name: 'Мастер' },
  { min: 2400, name: 'Легенда' },
] as const

export type EventKind = 'lesson' | 'quiz' | 'hw' | 'course' | 'review'
export interface GameEvent {
  kind: EventKind
  at: string
  points: number
  title: string
  course: string
}

export interface Achievement {
  code: string
  title: string
  text: string
  icon: string
  at: string | null
}

export interface LevelInfo {
  n: number
  name: string
  min: number
  next: { n: number; name: string; min: number } | null
  pct: number
  toNext: number
}

export interface GameStats {
  points: number
  level: LevelInfo
  streak: number
  bestStreak: number
  activeToday: boolean
  days: { date: string; n: number }[]
  events: GameEvent[]
  achievements: Achievement[]
  unlocked: number
  counts: { lessons: number; quizzes: number; hws: number; courses: number }
  week: number
}

/** Дата в часовом поясе школы, YYYY-MM-DD. */
export function dayKey(d: Date): string {
  return d.toLocaleDateString('en-CA', { timeZone: TZ })
}
function hourIn(d: Date): number {
  return Number(d.toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: TZ })) % 24
}
function shiftDay(key: string, delta: number): string {
  const d = new Date(key + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + delta)
  return d.toISOString().slice(0, 10)
}

export function levelFor(points: number): LevelInfo {
  let i = 0
  while (i + 1 < LEVELS.length && points >= LEVELS[i + 1]!.min) i++
  const cur = LEVELS[i]!
  const nx = LEVELS[i + 1]
  const pct = nx ? Math.round(((points - cur.min) / (nx.min - cur.min)) * 100) : 100
  return {
    n: i + 1,
    name: cur.name,
    min: cur.min,
    next: nx ? { n: i + 2, name: nx.name, min: nx.min } : null,
    pct: Math.max(0, Math.min(100, pct)),
    toNext: nx ? nx.min - points : 0,
  }
}

/** Текущая и лучшая серия по набору активных дней. Серия не сгорает, пока не закончился следующий день. */
export function streaks(days: Set<string>, today: string): { current: number; best: number; reached: Map<number, string> } {
  const sorted = [...days].sort()
  let best = 0
  let run = 0
  let prev = ''
  const reached = new Map<number, string>()
  for (const d of sorted) {
    run = prev && shiftDay(prev, 1) === d ? run + 1 : 1
    prev = d
    best = Math.max(best, run)
    if (!reached.has(run)) reached.set(run, d)
  }
  let current = 0
  let cursor = days.has(today) ? today : shiftDay(today, -1)
  while (days.has(cursor)) {
    current++
    cursor = shiftDay(cursor, -1)
  }
  return { current, best, reached }
}

const ACH: { code: string; title: string; text: string; icon: string }[] = [
  { code: 'first_lesson', title: 'Первый шаг', text: 'Пройти первый урок', icon: 'play' },
  { code: 'lessons_10', title: 'Десятка', text: 'Пройти 10 уроков', icon: 'layers' },
  { code: 'lessons_30', title: 'Марафонец', text: 'Пройти 30 уроков', icon: 'rocket' },
  { code: 'first_quiz', title: 'Проверил себя', text: 'Сдать первый тест', icon: 'quiz' },
  { code: 'quiz_ace', title: 'Отличник', text: 'Сдать тест на 100%', icon: 'star' },
  { code: 'first_hw', title: 'Работа принята', text: 'Получить зачёт по заданию', icon: 'homework' },
  { code: 'hw_5', title: 'Практик', text: '5 принятых заданий', icon: 'target' },
  { code: 'streak_3', title: 'Разгон', text: 'Учиться 3 дня подряд', icon: 'flame' },
  { code: 'streak_7', title: 'Неделя в ритме', text: 'Учиться 7 дней подряд', icon: 'zap' },
  { code: 'course_done', title: 'Финишер', text: 'Пройти курс целиком', icon: 'award' },
  { code: 'courses_2', title: 'Коллекционер', text: 'Пройти два курса', icon: 'trophy' },
  { code: 'reviewer', title: 'Голос ученика', text: 'Оставить отзыв о курсе', icon: 'chat' },
  { code: 'night_owl', title: 'Сова', text: 'Пройти урок после 23:00', icon: 'moon' },
  { code: 'early_bird', title: 'Жаворонок', text: 'Пройти урок до 8:00', icon: 'sun' },
]
export const ACHIEVEMENTS = ACH

type Row = { at: string; title: string; course: string }

export function gameStats(userId: number, now = new Date()): GameStats {
  const lessons = db
    .prepare(
      `SELECT p.completed_at at, l.title, c.title course FROM progress p JOIN lessons l ON l.id = p.lesson_id JOIN courses c ON c.id = l.course_id
       WHERE p.user_id = ? AND p.completed_at IS NOT NULL ORDER BY p.completed_at`,
    )
    .all(userId) as Row[]
  const quizzes = db
    .prepare(
      `SELECT MIN(q.created_at) at, MAX(q.score) best, l.title, c.title course FROM quiz_attempts q JOIN lessons l ON l.id = q.lesson_id JOIN courses c ON c.id = l.course_id
       WHERE q.user_id = ? AND q.passed = 1 GROUP BY q.lesson_id ORDER BY at`,
    )
    .all(userId) as (Row & { best: number })[]
  const aceAt = (db.prepare('SELECT MIN(created_at) at FROM quiz_attempts WHERE user_id = ? AND score = 100').get(userId) as { at: string | null }).at
  const hws = db
    .prepare(
      `SELECT COALESCE(h.reviewed_at, h.updated_at) at, l.title, c.title course FROM homeworks h JOIN lessons l ON l.id = h.lesson_id JOIN courses c ON c.id = h.course_id
       WHERE h.user_id = ? AND h.status = 'accepted' ORDER BY at`,
    )
    .all(userId) as Row[]
  const courses = db
    .prepare(`SELECT ce.issued_at at, c.title, c.title course FROM certificates ce JOIN courses c ON c.id = ce.course_id WHERE ce.user_id = ? ORDER BY ce.issued_at`)
    .all(userId) as Row[]
  const reviews = db.prepare(`SELECT r.created_at at, c.title, c.title course FROM reviews r JOIN courses c ON c.id = r.course_id WHERE r.user_id = ? ORDER BY r.created_at`).all(userId) as Row[]
  // активностью дня считаем и просмотр видео, и попытки тестов, и отправку заданий, даже если они ещё не зачтены
  const extra = db
    .prepare(`SELECT created_at at FROM quiz_attempts WHERE user_id = ? UNION ALL SELECT created_at FROM homeworks WHERE user_id = ? UNION ALL SELECT created_at FROM hw_messages WHERE user_id = ? UNION ALL SELECT updated_at FROM progress WHERE user_id = ?`)
    .all(userId, userId, userId, userId) as { at: string }[]

  const events: GameEvent[] = [
    ...lessons.map((r) => ({ kind: 'lesson' as const, at: r.at, points: POINTS.lesson, title: r.title, course: r.course })),
    ...quizzes.map((r) => ({ kind: 'quiz' as const, at: r.at, points: POINTS.quiz + (r.best === 100 ? POINTS.quizAce : 0), title: r.title, course: r.course })),
    ...hws.map((r) => ({ kind: 'hw' as const, at: r.at, points: POINTS.hw, title: r.title, course: r.course })),
    ...courses.map((r) => ({ kind: 'course' as const, at: r.at, points: POINTS.course, title: r.title, course: r.course })),
    ...reviews.map((r) => ({ kind: 'review' as const, at: r.at, points: POINTS.review, title: r.title, course: r.course })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1))
  const points = events.reduce((s, e) => s + e.points, 0)

  const dayCount = new Map<string, number>()
  for (const at of [...events.map((e) => e.at), ...extra.map((e) => e.at)]) {
    const d = toDate(at)
    if (!d) continue
    const k = dayKey(d)
    dayCount.set(k, (dayCount.get(k) ?? 0) + 1)
  }
  const today = dayKey(now)
  const st = streaks(new Set(dayCount.keys()), today)

  // тепловая карта: 52 полные недели, колонка начинается с понедельника (компоненты берут нужный хвост)
  const weeks = 52
  const dow = (new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7
  const start = shiftDay(today, -(weeks - 1) * 7 - dow)
  const days: { date: string; n: number }[] = []
  for (let k = start; k <= today; k = shiftDay(k, 1)) days.push({ date: k, n: dayCount.get(k) ?? 0 })

  const lessonHours = lessons.map((l) => ({ at: l.at, h: hourIn(toDate(l.at)!) }))
  const nth = (rows: { at: string }[], n: number) => rows[n - 1]?.at ?? null
  const unlockedAt: Record<string, string | null> = {
    first_lesson: nth(lessons, 1),
    lessons_10: nth(lessons, 10),
    lessons_30: nth(lessons, 30),
    first_quiz: nth(quizzes, 1),
    quiz_ace: aceAt,
    first_hw: nth(hws, 1),
    hw_5: nth(hws, 5),
    streak_3: [...st.reached].find(([n]) => n >= 3)?.[1] ?? null,
    streak_7: [...st.reached].find(([n]) => n >= 7)?.[1] ?? null,
    course_done: nth(courses, 1),
    courses_2: nth(courses, 2),
    reviewer: nth(reviews, 1),
    night_owl: lessonHours.find((l) => l.h >= 23)?.at ?? null,
    early_bird: lessonHours.find((l) => l.h >= 4 && l.h < 8)?.at ?? null,
  }
  const achievements = ACH.map((a) => {
    const at = unlockedAt[a.code] ?? null
    // для серий храним только дату дня, приводим к полуночи
    return { ...a, at: at && at.length === 10 ? `${at} 00:00:00` : at }
  })

  return {
    points,
    level: levelFor(points),
    streak: st.current,
    bestStreak: st.best,
    activeToday: dayCount.has(today),
    days,
    events,
    achievements,
    unlocked: achievements.filter((a) => a.at).length,
    counts: { lessons: lessons.length, quizzes: quizzes.length, hws: hws.length, courses: courses.length },
    week: events.filter((e) => now.getTime() - (toDate(e.at)?.getTime() ?? 0) < 7 * 864e5).reduce((a, e) => a + e.points, 0),
  }
}

export interface Celebration {
  achievements: Achievement[]
  level: { n: number; name: string; code: string } | null
}

/**
 * Что ещё не праздновали: открытые, но не показанные достижения (новые сверху)
 * и новый уровень. Уровень хранится той же таблицей с кодом level_N.
 */
export function pendingCelebration(userId: number, stats = gameStats(userId)): Celebration {
  const seen = new Set((db.prepare('SELECT code FROM achievements_seen WHERE user_id = ?').all(userId) as { code: string }[]).map((r) => r.code))
  const achievements = stats.achievements.filter((a) => a.at && !seen.has(a.code)).sort((a, b) => (a.at! < b.at! ? 1 : -1))
  const code = `level_${stats.level.n}`
  const level = stats.level.n > 1 && !seen.has(code) ? { n: stats.level.n, name: stats.level.name, code } : null
  return { achievements, level }
}

export function markAchievementsSeen(userId: number, codes: string[]) {
  const known = new Set(ACH.map((a) => a.code))
  const ok = (c: string) => known.has(c) || /^level_\d{1,2}$/.test(c)
  const ins = db.prepare('INSERT OR IGNORE INTO achievements_seen (user_id, code) VALUES (?, ?)')
  db.transaction(() => {
    for (const c of codes.slice(0, 40)) if (ok(c)) ins.run(userId, c)
  })()
}
