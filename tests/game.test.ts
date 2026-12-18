// Геймификация: уровни, серии дней, баллы и достижения на демо-базе, одноразовая всплывашка.
import { beforeAll, describe, expect, it } from 'vitest'
import type * as GameT from '@/lib/game'
import type * as AuthT from '@/lib/auth'
import type * as SchoolT from '@/lib/school'
import type * as DbT from '@/lib/db'

let game: typeof GameT, auth: typeof AuthT, school: typeof SchoolT, dbm: typeof DbT

beforeAll(async () => {
  dbm = await import('@/lib/db')
  game = await import('@/lib/game')
  auth = await import('@/lib/auth')
  school = await import('@/lib/school')
})

describe('уровни и серии', () => {
  it('уровень считается по порогам и не выходит за последнюю ступень', () => {
    expect(game.levelFor(0)).toMatchObject({ n: 1, pct: 0, toNext: 50 })
    expect(game.levelFor(49).n).toBe(1)
    expect(game.levelFor(50)).toMatchObject({ n: 2, name: 'Разминка' })
    expect(game.levelFor(225)).toMatchObject({ n: 3, pct: 50, toNext: 75 })
    const top = game.levelFor(99999)
    expect(top.n).toBe(game.LEVELS.length)
    expect(top.next).toBeNull()
    expect(top.pct).toBe(100)
  })

  it('серия не сгорает до конца следующего дня, лучшая серия запоминается', () => {
    const days = new Set(['2026-05-01', '2026-05-02', '2026-05-03', '2026-05-10', '2026-05-11'])
    expect(game.streaks(days, '2026-05-11').current).toBe(2)
    expect(game.streaks(days, '2026-05-12').current).toBe(2)
    expect(game.streaks(days, '2026-05-13').current).toBe(0)
    const s = game.streaks(days, '2026-05-11')
    expect(s.best).toBe(3)
    expect(s.reached.get(3)).toBe('2026-05-03')
  })

  it('серия переходит через границу месяца', () => {
    expect(game.streaks(new Set(['2026-02-27', '2026-02-28', '2026-03-01']), '2026-03-01').current).toBe(3)
  })
})

describe('баллы и достижения', () => {
  it('новый ученик начинает с нуля, тепловая карта начинается с понедельника', () => {
    const u = auth.createUser({ email: 'game1@example.ru', name: 'Игра Новичок', password: 'password123' })
    const g = game.gameStats(u.id)
    expect(g.points).toBe(0)
    expect(g.level.n).toBe(1)
    expect(g.unlocked).toBe(0)
    expect(g.days.length % 7 === 0 || g.days.length > 300).toBe(true)
    expect(new Date(g.days[0]!.date + 'T12:00:00Z').getUTCDay()).toBe(1)
    expect(game.pendingCelebration(u.id)).toEqual({ achievements: [], level: null })
  })

  it('баллы демо-ученика совпадают с его реальной учёбой', () => {
    const student = auth.userByEmail('student@stupeni.demo')!
    const g = game.gameStats(student.id)
    const P = game.POINTS
    const expected = g.counts.lessons * P.lesson + g.counts.hws * P.hw + g.counts.courses * P.course + P.review
    // тесты демо-данных сданы на 100%, поэтому за каждый ещё бонус
    expect(g.points).toBe(expected + g.counts.quizzes * (P.quiz + P.quizAce))
    expect(g.level.n).toBeGreaterThanOrEqual(4)
    expect(g.streak).toBeGreaterThanOrEqual(3)
    const codes = g.achievements.filter((a) => a.at).map((a) => a.code)
    expect(codes).toEqual(expect.arrayContaining(['first_lesson', 'lessons_10', 'course_done', 'reviewer', 'quiz_ace', 'streak_3']))
    expect(codes).not.toContain('courses_2')
  })

  it('прохождение урока даёт баллы и открывает достижение «Первый шаг»', () => {
    const u = auth.createUser({ email: 'game2@example.ru', name: 'Игра Урок', password: 'password123' })
    const c = school.courseBySlug('mobile-photo')!
    school.grantEnrollment(u.id, c.id, school.tariffs(c.id)[0]!.id, null, null)
    const first = school.program(c.id)[0]!.lessons[0]!
    school.completeLesson(u.id, first.id)
    const g = game.gameStats(u.id)
    expect(g.points).toBe(game.POINTS.lesson)
    expect(g.streak).toBe(1)
    expect(g.activeToday).toBe(true)
    expect(g.achievements.find((a) => a.code === 'first_lesson')?.at).toBeTruthy()
  })

  it('всплывашка показывается один раз, чужие коды игнорируются', () => {
    const student = auth.userByEmail('student@stupeni.demo')!
    const before = game.pendingCelebration(student.id)
    expect(before.achievements.length).toBeGreaterThan(0)
    expect(before.level?.code).toMatch(/^level_\d+$/)
    game.markAchievementsSeen(student.id, [...before.achievements.map((a) => a.code), before.level!.code, 'hack', "x'; DROP TABLE users;--"])
    expect(game.pendingCelebration(student.id)).toEqual({ achievements: [], level: null })
    const rows = dbm.db.prepare('SELECT code FROM achievements_seen WHERE user_id = ?').all(student.id) as { code: string }[]
    expect(rows.every((r) => r.code.startsWith('level_') || game.ACHIEVEMENTS.some((a) => a.code === r.code))).toBe(true)
  })
})
