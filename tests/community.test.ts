// Этап C: заметки, вопросы к уроку, модерация отзывов, рассылки, поиск по админке, миграция старой базы.
import Database from 'better-sqlite3'
import { beforeAll, describe, expect, it } from 'vitest'
import type * as AuthT from '@/lib/auth'
import type * as SchoolT from '@/lib/school'
import type * as CommT from '@/lib/community'
import type * as DbT from '@/lib/db'

let auth: typeof AuthT, school: typeof SchoolT, comm: typeof CommT, dbm: typeof DbT

beforeAll(async () => {
  dbm = await import('@/lib/db')
  auth = await import('@/lib/auth')
  school = await import('@/lib/school')
  comm = await import('@/lib/community')
})

let n = 0
const student = () => auth.createUser({ email: `comm${++n}@example.ru`, name: `Ученик Тестов${n}`, password: 'password123' })
const enroll = (uid: number, slug: string, code?: string) => {
  const c = school.courseBySlug(slug)!
  const t = school.tariffs(c.id).find((x) => !code || x.code === code)!
  school.grantEnrollment(uid, c.id, t.id, null, null)
  return c
}
const lessons = (slug: string) => school.program(school.courseBySlug(slug)!.id).flatMap((m) => m.lessons)
const inbox = (uid: number) => dbm.db.prepare('SELECT kind, title, url FROM notifications WHERE user_id = ? ORDER BY id DESC').all(uid) as { kind: string; title: string; url: string }[]
const staff = () => auth.userByEmail('curator@stupeni.demo')!

describe('заметки', () => {
  it('создаются к открытому уроку, сортируются по таймкоду, редактируются и удаляются только владельцем', () => {
    const u = student()
    enroll(u.id, 'mobile-photo')
    const l = lessons('mobile-photo')[0]!
    const a = comm.addNote(u, l.id, '  Вторая мысль  ', 40)
    comm.addNote(u, l.id, 'Первая мысль', 5)
    comm.addNote(u, l.id, 'Без таймкода', null)
    const list = comm.lessonNotes(u.id, l.id)
    expect(list.map((x) => x.body)).toEqual(['Первая мысль', 'Вторая мысль', 'Без таймкода'])
    comm.updateNote(u.id, a, 'Исправлено')
    expect(comm.lessonNotes(u.id, l.id)[1]!.body).toBe('Исправлено')
    const other = student()
    expect(() => comm.updateNote(other.id, a, 'чужое')).toThrow(/не найдена/)
    expect(() => comm.deleteNote(other.id, a)).toThrow(/не найдена/)
    comm.deleteNote(u.id, a)
    expect(comm.notesCount(u.id)).toBe(2)
  })

  it('к закрытому уроку и пустые заметки нельзя, таймкод проверяется', () => {
    const u = student()
    const paid = lessons('mobile-photo').find((l) => !l.is_free)!
    expect(() => comm.addNote(u, paid.id, 'текст', null)).toThrow(/закрыт/)
    const free = lessons('mobile-photo').find((l) => l.is_free)!
    expect(() => comm.addNote(u, free.id, '   ', null)).toThrow(/пустая/)
    const id = comm.addNote(u, free.id, 'бесплатный урок можно', -5)
    expect(comm.lessonNotes(u.id, free.id).find((x) => x.id === id)!.video_pos).toBeNull()
  })

  it('поиск по-русски без учёта регистра и выгрузка конспекта в Markdown', () => {
    const u = student()
    enroll(u.id, 'excel-pro')
    const l = lessons('excel-pro')[0]!
    comm.addNote(u, l.id, 'Сводные таблицы обновлять через Alt+F5', 75)
    comm.addNote(u, l.id, 'Горячие клавиши', null)
    expect(comm.allNotes(u.id, 'СВОДНЫЕ')).toHaveLength(1)
    expect(comm.allNotes(u.id, 'интерфейс').length).toBe(2) // совпадение в названии урока
    const md = comm.notesMarkdown(u.id, u.name)
    expect(md).toContain('## Excel')
    expect(md).toContain(`### ${l.title}`)
    expect(md).toContain('**[1:15]** Сводные таблицы')
    expect(comm.timecode(3725)).toBe('1:02:05')
  })
})

describe('вопросы к уроку', () => {
  it('ученик спрашивает, куратор отвечает, ученику приходит уведомление со ссылкой на вопрос', async () => {
    const u = student()
    const c = enroll(u.id, 'figma-start')
    const l = lessons('figma-start')[0]!
    await expect(comm.askQuestion(u, l.id, 'коротко')).rejects.toThrow(/подробнее/)
    const id = await comm.askQuestion(u, l.id, 'Как сделать фрейм под iPhone 15?')
    await expect(comm.askQuestion(u, l.id, 'Как сделать фрейм под iPhone 15?')).rejects.toThrow(/уже отправлен/)
    expect(comm.questionQueue('open').some((q) => q.id === id)).toBe(true)
    expect(inbox(staff().id)[0]!.kind).toBe('question')
    await comm.answerQuestion(staff(), id, 'Выберите пресет iPhone 15 справа в панели фрейма.')
    const q = comm.lessonQuestions(l.id).find((x) => x.id === id)!
    expect(q.answer).toContain('пресет')
    expect(q.answerer).toBe('Илья Кузнецов')
    expect(inbox(u.id)[0]).toMatchObject({ kind: 'question', url: `/learn/${c.slug}/${l.id}#q-${id}` })
    expect(comm.questionQueue('open').some((x) => x.id === id)).toBe(false)
  })

  it('удалить можно только свой вопрос без ответа, ученик не может отвечать', async () => {
    const u = student()
    enroll(u.id, 'figma-start')
    const l = lessons('figma-start')[0]!
    const id = await comm.askQuestion(u, l.id, 'Где найти плагин для иконок?')
    const other = student()
    expect(() => comm.deleteQuestion(other, id)).toThrow(/свой/)
    await expect(comm.answerQuestion(u, id, 'сам себе отвечу')).rejects.toThrow(/кураторы/)
    comm.deleteQuestion(u, id)
    const id2 = await comm.askQuestion(u, l.id, 'Ещё один вопрос по уроку')
    await comm.answerQuestion(staff(), id2, 'Ответ')
    expect(() => comm.deleteQuestion(u, id2)).toThrow(/без ответа/)
  })

  it('к закрытому уроку вопрос задать нельзя', async () => {
    const u = student()
    const paid = lessons('english-travel').find((l) => !l.is_free)!
    await expect(comm.askQuestion(u, paid.id, 'Можно ли посмотреть урок без покупки?')).rejects.toThrow(/закрыт/)
  })
})

describe('модерация отзывов', () => {
  it('с премодерацией отзыв не виден на сайте до публикации, ответ школы показывается под ним', async () => {
    const u = student()
    const c = enroll(u.id, 'english-travel')
    for (const l of lessons('english-travel').slice(0, 4)) dbm.db.prepare("INSERT OR REPLACE INTO progress (user_id, lesson_id, video_pct, completed_at, updated_at) VALUES (?, ?, 100, datetime('now'), datetime('now'))").run(u.id, l.id)
    expect(school.leaveReview(u.id, c.id, 4, 'Очень полезные фразы для аэропорта и отеля, спасибо!').premod).toBe(true)
    const mine = () => school.courseReviews(c.id, 100).find((r) => r.name === u.name)
    expect(mine()).toBeUndefined()
    expect(school.myReview(u.id, c.id)!.status).toBe('pending')
    const pending = comm.reviewsFor('pending').find((r) => r.user_id === u.id)!
    await comm.moderateReview(pending.id, 'publish', 'Спасибо! Удачной поездки.')
    expect(mine()!.reply).toBe('Спасибо! Удачной поездки.')
    expect(inbox(u.id)[0]!.title).toMatch(/опубликован/)
    await comm.moderateReview(pending.id, 'hide')
    expect(mine()).toBeUndefined()
    expect(school.myReview(u.id, c.id)!.status).toBe('hidden')
    // правка скрытого отзыва снова отправляет его на проверку
    school.leaveReview(u.id, c.id, 5, 'Переписал отзыв: курс правда помог в поездке в Стамбул.')
    expect(school.myReview(u.id, c.id)!.status).toBe('pending')
  })

  it('без премодерации отзыв публикуется сразу', () => {
    dbm.setSetting('reviews_premod', '0')
    try {
      const u = student()
      const c = enroll(u.id, 'ai-for-work')
      for (const l of lessons('ai-for-work').slice(0, 3)) dbm.db.prepare("INSERT OR REPLACE INTO progress (user_id, lesson_id, video_pct, completed_at, updated_at) VALUES (?, ?, 100, datetime('now'), datetime('now'))").run(u.id, l.id)
      expect(school.leaveReview(u.id, c.id, 5, 'Промпты из курса использую каждый день на работе.').premod).toBe(false)
      expect(school.myReview(u.id, c.id)!.status).toBe('published')
    } finally {
      dbm.setSetting('reviews_premod', '1')
    }
  })
})

describe('рассылки', () => {
  it('уходят только ученикам выбранного сегмента и пишутся в историю', async () => {
    const a = student()
    const b = student()
    const c = enroll(a.id, 'figma-start')
    enroll(b.id, 'figma-start')
    dbm.db.prepare("INSERT OR REPLACE INTO progress (user_id, lesson_id, video_pct, completed_at, updated_at) VALUES (?, ?, 100, datetime('now'), datetime('now'))").run(b.id, lessons('figma-start')[0]!.id)
    const notStarted = comm.audience(c.id, 'not_started')
    expect(notStarted).toContain(a.id)
    expect(notStarted).not.toContain(b.id)
    expect(comm.audience(c.id, 'active')).toEqual(expect.arrayContaining([a.id, b.id]))
    expect(comm.audience(null, 'active')).not.toContain(staff().id)
    const admin = auth.userByEmail('admin@stupeni.demo')!
    const before = comm.broadcasts().length
    const sent = await comm.sendBroadcast(admin, { title: 'Начните первый урок', body: 'Он короткий', url: `/learn/${c.slug}`, courseId: c.id, segment: 'not_started', channels: ['tg'] })
    expect(sent).toBe(notStarted.length)
    expect(inbox(a.id)[0]).toMatchObject({ kind: 'broadcast', title: 'Начните первый урок' })
    expect(inbox(b.id)[0]?.title).not.toBe('Начните первый урок')
    const h = comm.broadcasts()
    expect(h.length).toBe(before + 1)
    expect(h[0]!.channels).toEqual(['inapp', 'tg'])
    await expect(comm.sendBroadcast(admin, { title: 'Ещё одна', body: '', url: '', courseId: c.id, segment: 'active', channels: [] })).rejects.toThrow(/Подождите/)
  })

  it('проверяет ссылку и заголовок', async () => {
    const admin = auth.userByEmail('admin@stupeni.demo')!
    await expect(comm.sendBroadcast(admin, { title: 'Ок', body: '', url: '', courseId: null, segment: 'active', channels: [] })).rejects.toThrow(/заголовок/)
    await expect(comm.sendBroadcast(admin, { title: 'Нормальный заголовок', body: '', url: 'javascript:alert(1)', courseId: null, segment: 'active', channels: [] })).rejects.toThrow(/Ссылка/)
  })
})

describe('поиск Ctrl+K и миграция', () => {
  it('находит ученика по имени в любом регистре, заказ по номеру, сертификат по коду; куратору заказы не показывает', () => {
    const hits = comm.adminSearch('алексей смир', true)
    expect(hits.some((h) => h.kind === 'student' && h.href.startsWith('/admin/students/'))).toBe(true)
    expect(comm.adminSearch('1041', true).some((h) => h.kind === 'order')).toBe(true)
    expect(comm.adminSearch('1041', false).some((h) => h.kind === 'order')).toBe(false)
    expect(comm.adminSearch('ST-DEMO', false)[0]).toMatchObject({ kind: 'cert', href: '/cert/ST-DEMO-2026' })
    expect(comm.adminSearch('сводные', true).some((h) => h.kind === 'lesson')).toBe(true)
    expect(comm.adminSearch('a', true)).toEqual([])
  })

  it('добавляет новые колонки в базу прошлой версии и не падает при повторе', () => {
    const d = new Database(':memory:')
    d.exec('CREATE TABLE reviews (id INTEGER PRIMARY KEY, user_id INTEGER, course_id INTEGER, rating INTEGER, text TEXT, published INTEGER DEFAULT 1, created_at TEXT)')
    dbm.migrate(d)
    dbm.migrate(d)
    const cols = (d.prepare('PRAGMA table_info(reviews)').all() as { name: string }[]).map((c) => c.name)
    expect(cols).toEqual(expect.arrayContaining(['reply', 'moderated_at']))
  })
})
