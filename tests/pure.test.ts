// Чистые функции: форматирование, тесты к урокам, промокоды, правила доступа, Markdown, пароли, видео.
import { describe, expect, it } from 'vitest'
import { lessonStates, type LessonLite } from '@/lib/access'
import { hashPassword, validEmail, verifyPassword } from '@/lib/auth'
import { minutes, pct, pl, rub, slugify } from '@/lib/format'
import { plain, renderMarkdown } from '@/lib/markdown'
import { MIN_TOTAL, promoError, quote, type PromoLite } from '@/lib/pricing'
import { attemptsLeft, gradeQuiz, publicQuiz, validateQuiz, type Quiz } from '@/lib/quiz'
import { validVideoUrl, videoSource } from '@/lib/video'

const NBSP = '\u00a0'

describe('форматирование', () => {
  it('склоняет числительные', () => {
    expect(pl(1, 'урок', 'урока', 'уроков')).toBe(`1${NBSP}урок`)
    expect(pl(3, 'урок', 'урока', 'уроков')).toBe(`3${NBSP}урока`)
    expect(pl(11, 'урок', 'урока', 'уроков')).toBe(`11${NBSP}уроков`)
    expect(pl(21, 'урок', 'урока', 'уроков')).toBe(`21${NBSP}урок`)
    expect(pl(4, 'академический час', 'академических часа', 'академических часов')).toBe(`4${NBSP}академических часа`)
  })
  it('пишет рубли с разделителем тысяч', () => {
    expect(rub(14900).replace(/\s/g, ' ')).toBe('14 900 ₽')
    expect(rub(0).replace(/\s/g, ' ')).toBe('0 ₽')
  })
  it('длительность, проценты, slug', () => {
    expect(minutes(45)).toBe('45 мин')
    expect(minutes(60)).toBe('1 ч')
    expect(minutes(125)).toBe('2 ч 5 мин')
    expect(pct(1, 3)).toBe(33)
    expect(pct(5, 0)).toBe(0)
    expect(slugify('Мобильная фотография 2.0!')).toBe('mobilnaya-fotografiya-2-0')
  })
})

const QUIZ: Quiz = {
  pass: 70,
  attempts: 3,
  questions: [
    { id: 'a', text: 'Один ответ', kind: 'single', options: ['x', 'y', 'z'], correct: [1], explain: 'потому что' },
    { id: 'b', text: 'Несколько', kind: 'multi', options: ['1', '2', '3', '4'], correct: [0, 2] },
    { id: 'c', text: 'Ещё один', kind: 'single', options: ['да', 'нет'], correct: [0] },
  ],
}

describe('тест к уроку', () => {
  it('считает баллы и порог', () => {
    const all = gradeQuiz(QUIZ, { a: [1], b: [2, 0], c: [0] })
    expect(all).toMatchObject({ score: 100, passed: true, correct: 3, total: 3 })
    const two = gradeQuiz(QUIZ, { a: [1], b: [0], c: [0] })
    expect(two.score).toBe(67)
    expect(two.passed).toBe(false)
    expect(two.perQuestion).toEqual({ a: true, b: false, c: true })
  })
  it('множественный выбор: лишний вариант = ошибка, дубли не важны', () => {
    expect(gradeQuiz(QUIZ, { a: [1], b: [0, 2, 3], c: [0] }).perQuestion.b).toBe(false)
    expect(gradeQuiz(QUIZ, { a: [1, 1], b: [0, 2, 2], c: [0] }).score).toBe(100)
  })
  it('не отдаёт в браузер правильные ответы и пояснения', () => {
    const pub = JSON.stringify(publicQuiz(QUIZ))
    expect(pub).not.toContain('correct')
    expect(pub).not.toContain('потому что')
  })
  it('проверяет тест из конструктора', () => {
    expect(validateQuiz(QUIZ)).toBeNull()
    expect(validateQuiz({ ...QUIZ, questions: [] })).toBe('Добавьте хотя бы один вопрос')
    expect(validateQuiz({ ...QUIZ, pass: 0 })).toMatch(/Порог/)
    expect(validateQuiz({ ...QUIZ, questions: [{ ...QUIZ.questions[0]!, text: ' ' }] })).toBe('Вопрос 1: нет текста')
    expect(validateQuiz({ ...QUIZ, questions: [{ ...QUIZ.questions[0]!, correct: [] }] })).toMatch(/отметьте правильный/)
    expect(validateQuiz({ ...QUIZ, questions: [{ ...QUIZ.questions[0]!, correct: [0, 1] }] })).toMatch(/ровно один/)
    expect(validateQuiz({ ...QUIZ, questions: [{ ...QUIZ.questions[0]!, options: ['x', ''] }] })).toMatch(/минимум два|пустой/)
  })
  it('попытки', () => {
    expect(attemptsLeft(QUIZ, 1)).toBe(2)
    expect(attemptsLeft(QUIZ, 5)).toBe(0)
    expect(attemptsLeft({ ...QUIZ, attempts: 0 }, 99)).toBeNull()
  })
})

const promo = (p: Partial<PromoLite>): PromoLite => ({ code: 'TEST', kind: 'percent', value: 10, course_id: null, max_uses: null, used: 0, expires_at: null, active: 1, ...p })
const NOW = new Date('2026-12-10T12:00:00Z')

describe('промокоды', () => {
  it('процент и фиксированная скидка', () => {
    expect(quote(7900, promo({}), 1, NOW)).toMatchObject({ discount: 790, total: 7110, promo: 'TEST', error: null })
    expect(quote(7900, promo({ kind: 'fixed', value: 1500 }), 1, NOW).total).toBe(6400)
  })
  it('скидка не делает заказ бесплатным', () => {
    expect(quote(1000, promo({ kind: 'fixed', value: 5000 }), 1, NOW).total).toBe(MIN_TOTAL)
  })
  it('срок, лимит, отключение, привязка к курсу', () => {
    expect(promoError(promo({ expires_at: '2026-12-10' }), 1, NOW)).toBeNull() // действует до конца дня
    expect(promoError(promo({ expires_at: '2026-12-09' }), 1, NOW)).toMatch(/истёк/)
    expect(promoError(promo({ max_uses: 5, used: 5 }), 1, NOW)).toMatch(/максимальное/)
    expect(promoError(promo({ active: 0 }), 1, NOW)).toMatch(/отключён/)
    expect(promoError(promo({ course_id: 2 }), 1, NOW)).toMatch(/не действует/)
    expect(promoError(null, 1, NOW)).toBe('Такого промокода нет')
  })
  it('ошибочный промокод не меняет цену', () => {
    expect(quote(7900, promo({ active: 0 }), 1, NOW)).toMatchObject({ total: 7900, discount: 0, promo: null })
  })
})

const L = (id: number, o: Partial<LessonLite> = {}): LessonLite => ({ id, is_free: 0, open_after_days: 0, is_stop: 0, hw_task: null, ...o })
const base = { completed: new Set<number>(), accepted: new Set<number>(), enrolled: true, startedAt: new Date('2026-12-01T00:00:00Z'), expiresAt: null, now: NOW }

describe('правила доступа к урокам', () => {
  it('без покупки открыты только бесплатные', () => {
    const s = lessonStates({ ...base, enrolled: false, mode: 'open', lessons: [L(1, { is_free: 1 }), L(2)] })
    expect(s.get(1)!.open).toBe(true)
    expect(s.get(2)).toMatchObject({ open: false, reason: 'buy' })
  })
  it('по порядку: следующий после прохождения предыдущего', () => {
    const lessons = [L(1), L(2), L(3)]
    const s = lessonStates({ ...base, mode: 'sequential', lessons, completed: new Set([1]) })
    expect(s.get(2)!.open).toBe(true)
    expect(s.get(3)).toMatchObject({ open: false, reason: 'previous' })
  })
  it('по расписанию: открытие на N-й день', () => {
    const s = lessonStates({ ...base, mode: 'drip', lessons: [L(1), L(2, { open_after_days: 7 }), L(3, { open_after_days: 14 })] })
    expect(s.get(2)!.open).toBe(true) // 01.12 + 7 = 08.12 < 10.12
    expect(s.get(3)).toMatchObject({ open: false, reason: 'drip' })
    expect(s.get(3)!.opensAt!.toISOString().slice(0, 10)).toBe('2026-12-15')
  })
  it('стоп-урок держит следующие, пока задание не принято', () => {
    const lessons = [L(1), L(2, { is_stop: 1, hw_task: 'сделать' }), L(3)]
    const closed = lessonStates({ ...base, mode: 'open', lessons })
    expect(closed.get(3)).toMatchObject({ open: false, reason: 'stop', blockedBy: 2 })
    const opened = lessonStates({ ...base, mode: 'open', lessons, accepted: new Set([2]) })
    expect(opened.get(3)!.open).toBe(true)
  })
  it('истёкший доступ закрывает платные уроки, сотрудникам открыто всё', () => {
    const lessons = [L(1, { is_free: 1 }), L(2)]
    const exp = lessonStates({ ...base, mode: 'open', lessons, expiresAt: new Date('2026-12-05T00:00:00Z') })
    expect(exp.get(2)).toMatchObject({ open: false, reason: 'expired' })
    const staff = lessonStates({ ...base, enrolled: false, staff: true, mode: 'sequential', lessons })
    expect(staff.get(2)!.open).toBe(true)
  })
})

describe('Markdown уроков', () => {
  it('экранирует HTML и опасные ссылки', () => {
    const html = renderMarkdown('<script>alert(1)</script>\n\n[клик](javascript:alert(1)) ![x](javascript:1)')
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
    expect(html).not.toMatch(/href="javascript/i)
    expect(html).not.toMatch(/src="javascript/i)
  })
  it('заголовки, списки, выноски, внешние ссылки', () => {
    const html = renderMarkdown('## Тема\n\n- раз\n- два\n\n> [!tip] Совет дня\n\n[Сайт](https://example.com) и **жирный**')
    expect(html).toContain('<h3>Тема</h3>') // h2 на странице урока заняты разделами
    expect(html).toMatch(/<ul>[\s\S]*<li>раз<\/li>/)
    expect(html).toContain('callout')
    expect(html).toContain('target="_blank" rel="noopener noreferrer"')
    expect(html).toContain('<strong>жирный</strong>')
  })
  it('plain() даёт короткий текст без разметки', () => {
    expect(plain('## Заголовок\n\n**Жирный** текст', 100)).not.toMatch(/[#*]/)
  })
})

describe('пароли и email', () => {
  it('scrypt-хеш с солью', () => {
    const h = hashPassword('secret123')
    expect(h).toMatch(/^scrypt\$/)
    expect(hashPassword('secret123')).not.toBe(h)
    expect(verifyPassword('secret123', h)).toBe(true)
    expect(verifyPassword('secret124', h)).toBe(false)
    expect(verifyPassword('x', 'plain-text')).toBe(false)
  })
  it('валидация email', () => {
    expect(validEmail('anna@mail.ru')).toBe(true)
    expect(validEmail('anna@mail')).toBe(false)
    expect(validEmail('an na@mail.ru')).toBe(false)
  })
})

describe('видео уроков', () => {
  it('распознаёт площадки и свои файлы', () => {
    expect(videoSource('https://youtu.be/dQw4w9WgXcQ', 5)).toMatchObject({ kind: 'embed', provider: 'YouTube' })
    expect(videoSource('https://rutube.ru/video/0123456789abcdef0123456789abcdef/', 5)).toMatchObject({ provider: 'Rutube' })
    expect(videoSource('https://vk.com/video-123_456', 5)).toMatchObject({ provider: 'VK Видео' })
    expect(videoSource('/video/intro.mp4', 5)).toEqual({ kind: 'file', src: '/api/lesson-video/5' })
    expect(videoSource('https://evil.example/video.mp4', 5)).toBeNull()
    expect(validVideoUrl('https://evil.example/video.mp4')).toBe(false)
    expect(validVideoUrl('')).toBe(true)
  })
})
