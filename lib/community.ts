// Заметки к урокам, вопросы к уроку, модерация отзывов, рассылки ученикам и поиск по админке.
import { isStaff, type User } from './auth'
import { db, isDemo, json, setting } from './db'
import { notify, notifyStaff, type Channel } from './notify'
import { courseById, lessonById, progressFor, SchoolError, type Lesson } from './school'

/** Таймкод 0:00 / 1:02:03 из секунд. */
export function timecode(sec: number | null | undefined): string {
  const s = Math.max(0, Math.floor(sec ?? 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/** Урок, который пользователь сейчас может открыть: иначе ошибка (заметки и вопросы только к доступным урокам). */
function openLesson(user: Pick<User, 'id' | 'role'>, lessonId: number): Lesson {
  const lesson = lessonById(lessonId)
  const course = lesson ? courseById(lesson.course_id) : null
  if (!lesson || !course) throw new SchoolError('Урок не найден')
  if (isStaff(user)) return lesson
  const st = progressFor(user.id, course).states.get(lesson.id)
  if (!st?.open) throw new SchoolError('Урок пока закрыт')
  return lesson
}

const today = (userId: number, table: 'notes' | 'questions') =>
  (db.prepare(`SELECT COUNT(*) n FROM ${table} WHERE user_id = ? AND created_at > datetime('now', '-1 day')`).get(userId) as { n: number }).n

/* ============================== заметки ============================== */
export interface NoteRow {
  id: number
  lesson_id: number
  body: string
  video_pos: number | null
  created_at: string
  updated_at: string
}
export interface NoteFull extends NoteRow {
  lesson_title: string
  lesson_sort: number
  module_sort: number
  course_id: number
  course_slug: string
  course_title: string
  course_color: string
}

export function lessonNotes(userId: number, lessonId: number): NoteRow[] {
  return db
    .prepare('SELECT id, lesson_id, body, video_pos, created_at, updated_at FROM notes WHERE user_id = ? AND lesson_id = ? ORDER BY COALESCE(video_pos, 1e9), created_at')
    .all(userId, lessonId) as NoteRow[]
}

export function addNote(user: Pick<User, 'id' | 'role'>, lessonId: number, body: string, videoPos: number | null) {
  openLesson(user, lessonId)
  const t = body.trim()
  if (!t) throw new SchoolError('Заметка пустая')
  if (t.length > 5000) throw new SchoolError('Слишком длинная заметка: до 5000 символов')
  if (today(user.id, 'notes') >= 300) throw new SchoolError('Слишком много заметок за сутки')
  const pos = videoPos != null && Number.isFinite(videoPos) && videoPos >= 0 && videoPos < 86400 ? Math.floor(videoPos) : null
  return Number(db.prepare('INSERT INTO notes (user_id, lesson_id, body, video_pos) VALUES (?, ?, ?, ?)').run(user.id, lessonId, t, pos).lastInsertRowid)
}

export function updateNote(userId: number, id: number, body: string) {
  const t = body.trim()
  if (!t) throw new SchoolError('Заметка пустая')
  if (t.length > 5000) throw new SchoolError('Слишком длинная заметка: до 5000 символов')
  const r = db.prepare("UPDATE notes SET body = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?").run(t, id, userId)
  if (!r.changes) throw new SchoolError('Заметка не найдена')
}

export function deleteNote(userId: number, id: number) {
  const r = db.prepare('DELETE FROM notes WHERE id = ? AND user_id = ?').run(id, userId)
  if (!r.changes) throw new SchoolError('Заметка не найдена')
}

/** Все заметки ученика по порядку программы, с поиском по тексту и названию урока. */
export function allNotes(userId: number, q = ''): NoteFull[] {
  const like = `%${q.trim().toLowerCase()}%`
  const rows = db
    .prepare(
      `SELECT n.id, n.lesson_id, n.body, n.video_pos, n.created_at, n.updated_at,
              l.title lesson_title, l.sort lesson_sort, m.sort module_sort, c.id course_id, c.slug course_slug, c.title course_title, c.color course_color
       FROM notes n JOIN lessons l ON l.id = n.lesson_id JOIN modules m ON m.id = l.module_id JOIN courses c ON c.id = l.course_id
       WHERE n.user_id = ?
       ORDER BY c.sort, c.id, m.sort, l.sort, COALESCE(n.video_pos, 1e9), n.created_at`,
    )
    .all(userId) as NoteFull[]
  // lower() в SQLite не знает кириллицу, поэтому фильтруем в JS
  if (!q.trim()) return rows
  const needle = like.slice(1, -1)
  return rows.filter((r) => r.body.toLowerCase().includes(needle) || r.lesson_title.toLowerCase().includes(needle) || r.course_title.toLowerCase().includes(needle))
}

export const notesCount = (userId: number) => (db.prepare('SELECT COUNT(*) n FROM notes WHERE user_id = ?').get(userId) as { n: number }).n

/** Конспект в Markdown для скачивания. */
export function notesMarkdown(userId: number, name: string): string {
  const rows = allNotes(userId)
  const out = [`# Конспект: ${name}`, '', `Выгружено ${new Date().toLocaleDateString('ru-RU')} · заметок: ${rows.length}`, '']
  let course = ''
  let lesson = 0
  for (const r of rows) {
    if (r.course_title !== course) {
      course = r.course_title
      out.push('', `## ${course}`, '')
      lesson = 0
    }
    if (r.lesson_id !== lesson) {
      lesson = r.lesson_id
      out.push(`### ${r.lesson_title}`, '')
    }
    out.push(`- ${r.video_pos != null ? `**[${timecode(r.video_pos)}]** ` : ''}${r.body.replace(/\n+/g, ' ')}`)
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n') + '\n'
}

/* ============================== вопросы к уроку ============================== */
export interface QuestionRow {
  id: number
  lesson_id: number
  user_id: number
  body: string
  answer: string | null
  answered_at: string | null
  created_at: string
  author: string
  answerer: string | null
  answerer_role: string | null
}
const Q_SELECT = `SELECT q.id, q.lesson_id, q.user_id, q.body, q.answer, q.answered_at, q.created_at, u.name author, a.name answerer, a.role answerer_role
  FROM questions q JOIN users u ON u.id = q.user_id LEFT JOIN users a ON a.id = q.answered_by`

/** Вопросы урока: видят все, кому открыт урок. Свежие отвеченные и свои сверху. */
export function lessonQuestions(lessonId: number): QuestionRow[] {
  return db.prepare(`${Q_SELECT} WHERE q.lesson_id = ? ORDER BY q.created_at DESC`).all(lessonId) as QuestionRow[]
}

export async function askQuestion(user: Pick<User, 'id' | 'role' | 'name'>, lessonId: number, body: string) {
  const lesson = openLesson(user, lessonId)
  const t = body.trim()
  if (t.length < 10) throw new SchoolError('Опишите вопрос чуть подробнее: хотя бы одно предложение')
  if (t.length > 2000) throw new SchoolError('Слишком длинный вопрос: до 2000 символов')
  if (today(user.id, 'questions') >= 10) throw new SchoolError('Не больше 10 вопросов в сутки. Остальное можно спросить завтра')
  const dup = db.prepare("SELECT 1 FROM questions WHERE user_id = ? AND lesson_id = ? AND body = ? AND created_at > datetime('now', '-1 day')").get(user.id, lessonId, t)
  if (dup) throw new SchoolError('Такой вопрос уже отправлен')
  const id = Number(db.prepare('INSERT INTO questions (lesson_id, user_id, body) VALUES (?, ?, ?)').run(lessonId, user.id, t).lastInsertRowid)
  if (!isStaff(user)) await notifyStaff({ kind: 'question', title: `Вопрос к уроку «${lesson.title}»`, body: `${user.name}: ${t.slice(0, 180)}`, url: '/admin/questions' })
  return id
}

export function deleteQuestion(user: Pick<User, 'id' | 'role'>, id: number) {
  const q = db.prepare('SELECT user_id, answer FROM questions WHERE id = ?').get(id) as { user_id: number; answer: string | null } | undefined
  if (!q) throw new SchoolError('Вопрос не найден')
  if (!isStaff(user) && (q.user_id !== user.id || q.answer)) throw new SchoolError('Удалить можно только свой вопрос без ответа')
  db.prepare('DELETE FROM questions WHERE id = ?').run(id)
}

export async function answerQuestion(staff: Pick<User, 'id' | 'role'>, id: number, answer: string) {
  if (!isStaff(staff)) throw new SchoolError('Отвечать могут кураторы и администраторы')
  const t = answer.trim()
  if (t.length < 2) throw new SchoolError('Напишите ответ')
  if (t.length > 4000) throw new SchoolError('Слишком длинный ответ: до 4000 символов')
  const q = db.prepare('SELECT q.user_id, q.lesson_id, q.answer, l.title, c.slug FROM questions q JOIN lessons l ON l.id = q.lesson_id JOIN courses c ON c.id = l.course_id WHERE q.id = ?').get(id) as
    | { user_id: number; lesson_id: number; answer: string | null; title: string; slug: string }
    | undefined
  if (!q) throw new SchoolError('Вопрос не найден')
  db.prepare("UPDATE questions SET answer = ?, answered_by = ?, answered_at = datetime('now') WHERE id = ?").run(t, staff.id, id)
  if (!q.answer) await notify(q.user_id, { kind: 'question', title: `Ответ на ваш вопрос к уроку «${q.title}»`, body: t.slice(0, 300), url: `/learn/${q.slug}/${q.lesson_id}#q-${id}` })
}

export interface QueueQuestion extends QuestionRow {
  lesson_title: string
  course_title: string
  course_slug: string
  course_color: string
  email: string
}
export function questionQueue(filter: 'open' | 'all' = 'open', limit = 100): QueueQuestion[] {
  return db
    .prepare(
      `SELECT q.id, q.lesson_id, q.user_id, q.body, q.answer, q.answered_at, q.created_at, u.name author, u.email, a.name answerer, a.role answerer_role,
              l.title lesson_title, c.title course_title, c.slug course_slug, c.color course_color
       FROM questions q JOIN users u ON u.id = q.user_id LEFT JOIN users a ON a.id = q.answered_by JOIN lessons l ON l.id = q.lesson_id JOIN courses c ON c.id = l.course_id
       ${filter === 'open' ? 'WHERE q.answer IS NULL' : ''}
       ORDER BY ${filter === 'open' ? 'q.created_at ASC' : 'q.created_at DESC'} LIMIT ?`,
    )
    .all(limit) as QueueQuestion[]
}
export const openQuestionsCount = () => (db.prepare('SELECT COUNT(*) n FROM questions WHERE answer IS NULL').get() as { n: number }).n

/* ============================== модерация отзывов ============================== */
export type ReviewStatus = 'pending' | 'published' | 'hidden'
export const reviewPremod = () => setting('reviews_premod', '1') === '1'

export interface ModReview {
  id: number
  rating: number
  text: string
  reply: string | null
  published: number
  moderated_at: string | null
  created_at: string
  user_id: number
  name: string
  email: string
  course_id: number
  course_title: string
  course_color: string
  status: ReviewStatus
}
const statusOf = (r: { published: number; moderated_at: string | null }): ReviewStatus => (r.published ? 'published' : r.moderated_at ? 'hidden' : 'pending')
const WHERE: Record<ReviewStatus, string> = { pending: 'r.published = 0 AND r.moderated_at IS NULL', published: 'r.published = 1', hidden: 'r.published = 0 AND r.moderated_at IS NOT NULL' }

export function reviewsFor(status: ReviewStatus, courseId?: number): ModReview[] {
  const rows = db
    .prepare(
      `SELECT r.id, r.rating, r.text, r.reply, r.published, r.moderated_at, r.created_at, r.user_id, u.name, u.email, r.course_id, c.title course_title, c.color course_color
       FROM reviews r JOIN users u ON u.id = r.user_id JOIN courses c ON c.id = r.course_id
       WHERE ${WHERE[status]} ${courseId ? 'AND r.course_id = ?' : ''} ORDER BY r.created_at ${status === 'pending' ? 'ASC' : 'DESC'} LIMIT 200`,
    )
    .all(...(courseId ? [courseId] : [])) as Omit<ModReview, 'status'>[]
  return rows.map((r) => ({ ...r, status: statusOf(r) }))
}
export function reviewCounts(): Record<ReviewStatus, number> {
  const n = (w: string) => (db.prepare(`SELECT COUNT(*) n FROM reviews r WHERE ${w}`).get() as { n: number }).n
  return { pending: n(WHERE.pending), published: n(WHERE.published), hidden: n(WHERE.hidden) }
}

export async function moderateReview(id: number, action: 'publish' | 'hide', reply?: string | null) {
  const r = db.prepare('SELECT r.user_id, r.published, c.title, c.slug FROM reviews r JOIN courses c ON c.id = r.course_id WHERE r.id = ?').get(id) as
    | { user_id: number; published: number; title: string; slug: string }
    | undefined
  if (!r) throw new SchoolError('Отзыв не найден')
  const rep = reply == null ? undefined : reply.trim().slice(0, 1500) || null
  db.prepare(`UPDATE reviews SET published = ?, moderated_at = datetime('now')${rep !== undefined ? ', reply = ?' : ''} WHERE id = ?`).run(
    action === 'publish' ? 1 : 0,
    ...(rep !== undefined ? [rep, id] : [id]),
  )
  if (action === 'publish' && !r.published) await notify(r.user_id, { kind: 'review', title: 'Ваш отзыв опубликован', body: `Спасибо за отзыв о курсе «${r.title}»!`, url: `/courses/${r.slug}#reviews` }, ['inapp'])
}

export function replyReview(id: number, reply: string) {
  const r = db.prepare('UPDATE reviews SET reply = ? WHERE id = ?').run(reply.trim().slice(0, 1500) || null, id)
  if (!r.changes) throw new SchoolError('Отзыв не найден')
}

/* ============================== рассылки ============================== */
export type Segment = 'active' | 'not_started' | 'in_progress' | 'completed' | 'inactive'
export const SEGMENTS: Record<Segment, string> = {
  active: 'Все с активным доступом',
  not_started: 'Ещё не начали',
  in_progress: 'Учатся сейчас',
  completed: 'Прошли курс',
  inactive: 'Не заходили 7+ дней',
}

/** Ученики (без сотрудников) по курсу или по всей школе и сегменту. */
export function audience(courseId: number | null, seg: Segment): number[] {
  const where: Record<Segment, string> = {
    active: '1',
    not_started: 'NOT EXISTS (SELECT 1 FROM progress p JOIN lessons l ON l.id = p.lesson_id WHERE p.user_id = e.user_id AND l.course_id = e.course_id AND p.completed_at IS NOT NULL)',
    in_progress:
      "e.completed_at IS NULL AND EXISTS (SELECT 1 FROM progress p JOIN lessons l ON l.id = p.lesson_id WHERE p.user_id = e.user_id AND l.course_id = e.course_id AND p.completed_at IS NOT NULL) AND COALESCE(e.last_activity_at, e.started_at) > datetime('now', '-7 days')",
    completed: 'e.completed_at IS NOT NULL',
    inactive: "e.completed_at IS NULL AND COALESCE(e.last_activity_at, e.started_at) <= datetime('now', '-7 days')",
  }
  const rows = db
    .prepare(
      `SELECT DISTINCT e.user_id id FROM enrollments e JOIN users u ON u.id = e.user_id
       WHERE e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > datetime('now')) AND u.role = 'student'
       ${courseId ? 'AND e.course_id = ?' : ''} AND ${where[seg]}`,
    )
    .all(...(courseId ? [courseId] : [])) as { id: number }[]
  return rows.map((r) => r.id)
}

/** Размер каждого сегмента для каждого курса: форма показывает охват сразу, без запросов. */
export function audienceMatrix(courseIds: number[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const c of [0, ...courseIds]) for (const s of Object.keys(SEGMENTS) as Segment[]) out[`${c}:${s}`] = audience(c || null, s).length
  return out
}

export interface BroadcastRow {
  id: number
  title: string
  body: string
  url: string | null
  course_title: string | null
  segment: Segment
  channels: Channel[]
  recipients: number
  author: string | null
  created_at: string
}
export function broadcasts(limit = 20): BroadcastRow[] {
  const rows = db
    .prepare(
      `SELECT b.id, b.title, b.body, b.url, c.title course_title, b.segment, b.channels, b.recipients, u.name author, b.created_at
       FROM broadcasts b LEFT JOIN courses c ON c.id = b.course_id LEFT JOIN users u ON u.id = b.created_by ORDER BY b.created_at DESC, b.id DESC LIMIT ?`,
    )
    .all(limit) as (Omit<BroadcastRow, 'channels'> & { channels: string })[]
  return rows.map((r) => ({ ...r, channels: json<Channel[]>(r.channels, ['inapp']) }))
}

export async function sendBroadcast(
  by: Pick<User, 'id'>,
  o: { title: string; body: string; url: string; courseId: number | null; segment: Segment; channels: Channel[] },
): Promise<number> {
  const title = o.title.trim()
  const body = o.body.trim()
  const url = o.url.trim()
  if (title.length < 3) throw new SchoolError('Добавьте заголовок')
  if (title.length > 120) throw new SchoolError('Заголовок до 120 символов')
  if (body.length > 1500) throw new SchoolError('Текст до 1500 символов')
  if (url && !/^\/[\w\-/#?=&%.]*$/.test(url) && !/^https:\/\/[^\s]+$/.test(url)) throw new SchoolError('Ссылка: адрес на сайте (/courses/...) или https://')
  if (!(o.segment in SEGMENTS)) throw new SchoolError('Неизвестный сегмент')
  if (o.courseId && !courseById(o.courseId)) throw new SchoolError('Курс не найден')
  const recent = db.prepare("SELECT 1 FROM broadcasts WHERE created_at > datetime('now', ?)").get(isDemo() ? '-30 seconds' : '-5 seconds')
  if (recent) throw new SchoolError('Рассылка только что ушла. Подождите немного перед следующей')
  const channels = (['inapp', ...o.channels.filter((c) => c === 'tg' || c === 'email')] as Channel[]).filter((c, i, a) => a.indexOf(c) === i)
  const ids = audience(o.courseId, o.segment)
  if (!ids.length) throw new SchoolError('В выбранном сегменте нет учеников')
  for (let i = 0; i < ids.length; i += 20) await Promise.allSettled(ids.slice(i, i + 20).map((id) => notify(id, { kind: 'broadcast', title, body, url: url || undefined }, channels)))
  db.prepare('INSERT INTO broadcasts (title, body, url, course_id, segment, channels, recipients, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
    title,
    body,
    url || null,
    o.courseId,
    o.segment,
    JSON.stringify(channels),
    ids.length,
    by.id,
  )
  return ids.length
}

/* ============================== поиск по админке (Ctrl+K) ============================== */
export interface SearchHit {
  kind: 'student' | 'order' | 'course' | 'lesson' | 'cert'
  title: string
  sub: string
  href: string
}
export function adminSearch(qRaw: string, admin: boolean): SearchHit[] {
  const q = qRaw.trim()
  if (q.length < 2) return []
  const low = q.toLowerCase()
  const hits: SearchHit[] = []
  const has = (s: string | null | undefined) => !!s && s.toLowerCase().includes(low)
  // SQLite LIKE регистронезависим только для латиницы: берём кандидатов шире и фильтруем в JS
  const users = db.prepare("SELECT id, name, email, role FROM users WHERE role = 'student' ORDER BY id DESC LIMIT 2000").all() as { id: number; name: string; email: string; role: string }[]
  for (const u of users) if (has(u.name) || has(u.email)) hits.push({ kind: 'student', title: u.name, sub: u.email, href: `/admin/students/${u.id}` })
  if (admin) {
    const num = q.replace(/^№|#/, '')
    if (/^\d{2,}$/.test(num)) {
      const orders = db.prepare("SELECT o.no id, o.amount, o.status, u.name FROM orders o JOIN users u ON u.id = o.user_id WHERE CAST(o.no AS TEXT) LIKE ? ORDER BY o.no DESC LIMIT 5").all(`${num}%`) as {
        id: number
        amount: number
        status: string
        name: string
      }[]
      for (const o of orders) hits.push({ kind: 'order', title: `Заказ №${o.id}`, sub: `${o.name} · ${o.amount.toLocaleString('ru-RU')} ₽`, href: `/admin/orders?q=${o.id}` })
    }
    const courses = db.prepare('SELECT id, title, slug FROM courses ORDER BY sort').all() as { id: number; title: string; slug: string }[]
    for (const c of courses) if (has(c.title) || has(c.slug)) hits.push({ kind: 'course', title: c.title, sub: `/courses/${c.slug}`, href: `/admin/courses/${c.id}` })
    const lessons = db.prepare('SELECT l.id, l.title, l.course_id, c.title course FROM lessons l JOIN courses c ON c.id = l.course_id').all() as { id: number; title: string; course_id: number; course: string }[]
    for (const l of lessons) if (has(l.title)) hits.push({ kind: 'lesson', title: l.title, sub: l.course, href: `/admin/courses/${l.course_id}/lessons/${l.id}` })
  }
  if (/^st-/i.test(q)) {
    const certs = db.prepare('SELECT ce.code, ce.name, c.title FROM certificates ce JOIN courses c ON c.id = ce.course_id WHERE ce.code LIKE ? LIMIT 5').all(`${q.toUpperCase()}%`) as { code: string; name: string; title: string }[]
    for (const c of certs) hits.push({ kind: 'cert', title: c.code, sub: `${c.name} · ${c.title}`, href: `/cert/${c.code}` })
  }
  const order: SearchHit['kind'][] = ['order', 'cert', 'student', 'course', 'lesson']
  return hits.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).slice(0, 14)
}
