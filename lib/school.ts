// Логика школы: каталог, программа, доступы, прогресс, тесты, домашние задания, сертификаты, отзывы.
import crypto from 'node:crypto'
import { db, json, setting, tx } from './db'
import { lessonStates, type AccessMode, type LessonState } from './access'
import { addDays, sqlNow, toDate } from './format'
import { notify, notifyStaff } from './notify'
import { gradeQuiz, attemptsLeft, type Answers, type Quiz, type QuizResult } from './quiz'

export class SchoolError extends Error {}

/* ============================== типы ============================== */
export interface CourseInfo {
  outcomes: string[]
  forWhom: { title: string; text: string }[]
  faq: { q: string; a: string }[]
  tools: string[]
  result: string
}
export interface Course {
  id: number
  slug: string
  title: string
  subtitle: string
  category: string
  level: string
  color: string
  cover: string | null
  author_id: number | null
  duration_weeks: number
  access_mode: AccessMode
  published: number
  info: CourseInfo
  sort: number
  created_at: string
}
export interface Attachment {
  name: string
  url: string
  size?: number
}
export interface Lesson {
  id: number
  course_id: number
  module_id: number
  title: string
  sort: number
  duration_min: number
  video_url: string | null
  content: string
  attachments: Attachment[]
  is_free: number
  open_after_days: number
  is_stop: number
  hw_task: string | null
  quiz: Quiz | null
}
export interface Module {
  id: number
  course_id: number
  title: string
  sort: number
  lessons: Lesson[]
}
export interface Tariff {
  id: number
  course_id: number
  code: string
  title: string
  price: number
  old_price: number | null
  features: string[]
  hw_review: number
  access_days: number | null
  active: number
  sort: number
}
export interface Author {
  id: number
  name: string
  title: string
  bio: string
  photo: string | null
}
export interface Enrollment {
  id: number
  user_id: number
  course_id: number
  tariff_id: number | null
  order_id: string | null
  status: 'active' | 'revoked'
  started_at: string
  expires_at: string | null
  completed_at: string | null
}

const EMPTY_INFO: CourseInfo = { outcomes: [], forWhom: [], faq: [], tools: [], result: '' }

type Row = Record<string, unknown>
const toCourse = (r: Row): Course => ({ ...(r as unknown as Course), info: { ...EMPTY_INFO, ...json<Partial<CourseInfo>>(r.info as string, {}) } })
const toLesson = (r: Row): Lesson => ({
  ...(r as unknown as Lesson),
  attachments: json<Attachment[]>(r.attachments as string, []),
  quiz: json<Quiz | null>(r.quiz as string, null),
})
const toTariff = (r: Row): Tariff => ({ ...(r as unknown as Tariff), features: json<string[]>(r.features as string, []) })

/* ============================== каталог ============================== */
export interface CourseCard extends Course {
  lessons: number
  minutes: number
  students: number
  min_price: number
  old_price: number | null
  rating: number | null
  reviews: number
  author_name: string | null
  author_photo: string | null
}

export function catalog(o: { includeHidden?: boolean; category?: string } = {}): CourseCard[] {
  const rows = db
    .prepare(
      `SELECT c.*, a.name author_name, a.photo author_photo,
        (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) lessons,
        (SELECT COALESCE(SUM(duration_min), 0) FROM lessons l WHERE l.course_id = c.id) minutes,
        (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status = 'active') students,
        (SELECT MIN(price) FROM tariffs t WHERE t.course_id = c.id AND t.active = 1) min_price,
        (SELECT old_price FROM tariffs t WHERE t.course_id = c.id AND t.active = 1 ORDER BY price LIMIT 1) old_price,
        (SELECT ROUND(AVG(rating), 1) FROM reviews r WHERE r.course_id = c.id AND r.published = 1) rating,
        (SELECT COUNT(*) FROM reviews r WHERE r.course_id = c.id AND r.published = 1) reviews
       FROM courses c LEFT JOIN authors a ON a.id = c.author_id
       WHERE (? = 1 OR c.published = 1) AND (? IS NULL OR c.category = ?)
       ORDER BY c.sort, c.id`,
    )
    .all(o.includeHidden ? 1 : 0, o.category ?? null, o.category ?? null) as Row[]
  return rows.map((r) => ({ ...toCourse(r), min_price: (r.min_price as number) ?? 0 }) as CourseCard)
}

export function courseById(id: number): Course | null {
  const r = db.prepare('SELECT * FROM courses WHERE id = ?').get(id) as Row | undefined
  return r ? toCourse(r) : null
}
export function courseBySlug(slug: string): Course | null {
  const r = db.prepare('SELECT * FROM courses WHERE slug = ?').get(slug) as Row | undefined
  return r ? toCourse(r) : null
}
export function courseCard(id: number): CourseCard | null {
  return catalog({ includeHidden: true }).find((c) => c.id === id) ?? null
}

export function authors(): Author[] {
  return db.prepare('SELECT * FROM authors ORDER BY id').all() as Author[]
}
export function authorById(id: number | null): Author | null {
  return id ? ((db.prepare('SELECT * FROM authors WHERE id = ?').get(id) as Author) ?? null) : null
}

export function program(courseId: number): Module[] {
  const mods = db.prepare('SELECT * FROM modules WHERE course_id = ? ORDER BY sort, id').all(courseId) as Module[]
  const lessons = (db.prepare('SELECT * FROM lessons WHERE course_id = ? ORDER BY sort, id').all(courseId) as Row[]).map(toLesson)
  return mods.map((m) => ({ ...m, lessons: lessons.filter((l) => l.module_id === m.id) }))
}
/** Уроки курса в порядке прохождения (модули, затем уроки). */
export function flatLessons(courseId: number): Lesson[] {
  return program(courseId).flatMap((m) => m.lessons)
}
export function lessonById(id: number): Lesson | null {
  const r = db.prepare('SELECT * FROM lessons WHERE id = ?').get(id) as Row | undefined
  return r ? toLesson(r) : null
}

export function tariffs(courseId: number, all = false): Tariff[] {
  return (db.prepare(`SELECT * FROM tariffs WHERE course_id = ? ${all ? '' : 'AND active = 1'} ORDER BY sort, price`).all(courseId) as Row[]).map(toTariff)
}
export function tariffById(id: number): Tariff | null {
  const r = db.prepare('SELECT * FROM tariffs WHERE id = ?').get(id) as Row | undefined
  return r ? toTariff(r) : null
}

export interface ReviewRow {
  id: number
  rating: number
  text: string
  created_at: string
  name: string
  course_title?: string
  reply?: string | null
}
export function courseReviews(courseId: number, limit = 6): ReviewRow[] {
  return db
    .prepare('SELECT r.id, r.rating, r.text, r.reply, r.created_at, u.name FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.course_id = ? AND r.published = 1 ORDER BY r.created_at DESC LIMIT ?')
    .all(courseId, limit) as ReviewRow[]
}
export function topReviews(limit = 6): ReviewRow[] {
  return db
    .prepare(
      `SELECT r.id, r.rating, r.text, r.created_at, u.name, c.title course_title FROM reviews r JOIN users u ON u.id = r.user_id JOIN courses c ON c.id = r.course_id
       WHERE r.published = 1 AND c.published = 1 AND r.rating = 5 AND length(r.text) > 90 ORDER BY r.created_at DESC LIMIT ?`,
    )
    .all(limit) as ReviewRow[]
}

export function schoolStats() {
  const q = (sql: string) => (db.prepare(sql).get() as { n: number }).n ?? 0
  return {
    students: q("SELECT COUNT(DISTINCT user_id) n FROM enrollments WHERE status = 'active'"),
    courses: q('SELECT COUNT(*) n FROM courses WHERE published = 1'),
    certificates: q('SELECT COUNT(*) n FROM certificates'),
    rating: q('SELECT ROUND(AVG(rating), 1) n FROM reviews WHERE published = 1'),
  }
}

/* ============================== доступ и прогресс ============================== */
export function enrollment(userId: number, courseId: number): Enrollment | null {
  return (db.prepare('SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?').get(userId, courseId) as Enrollment) ?? null
}

export interface Progress {
  course: Course
  enrollment: Enrollment | null
  tariff: Tariff | null
  lessons: Lesson[]
  completed: Set<number>
  accepted: Set<number>
  states: Map<number, LessonState>
  pct: number
  next: Lesson | null
  done: boolean
  expired: boolean
  /** есть ли у ученика проверка заданий куратором */
  review: boolean
}

export function progressFor(userId: number, course: Course, o: { staff?: boolean; now?: Date } = {}): Progress {
  const lessons = flatLessons(course.id)
  const e = enrollment(userId, course.id)
  const active = e?.status === 'active' ? e : null
  const tariff = active?.tariff_id ? tariffById(active.tariff_id) : null
  const review = !!tariff?.hw_review
  const completed = new Set(
    (db.prepare('SELECT p.lesson_id FROM progress p JOIN lessons l ON l.id = p.lesson_id WHERE p.user_id = ? AND l.course_id = ? AND p.completed_at IS NOT NULL').all(userId, course.id) as { lesson_id: number }[]).map(
      (r) => r.lesson_id,
    ),
  )
  const accepted = new Set(
    (db.prepare("SELECT lesson_id FROM homeworks WHERE user_id = ? AND course_id = ? AND status = 'accepted'").all(userId, course.id) as { lesson_id: number }[]).map((r) => r.lesson_id),
  )
  // без проверки куратором стоп-уроки не блокируют: проверять задание некому
  if (!review) for (const l of lessons) if (l.is_stop) accepted.add(l.id)
  const now = o.now ?? new Date()
  const expiresAt = toDate(active?.expires_at)
  const states = lessonStates({
    mode: course.access_mode,
    lessons,
    completed,
    accepted,
    enrolled: !!active,
    startedAt: toDate(active?.started_at),
    expiresAt,
    staff: o.staff,
    now,
  })
  const pct = lessons.length ? Math.round((lessons.filter((l) => completed.has(l.id)).length / lessons.length) * 100) : 0
  const next = lessons.find((l) => states.get(l.id)?.open && !completed.has(l.id)) ?? null
  return {
    course,
    enrollment: active,
    tariff,
    lessons,
    completed,
    accepted,
    states,
    pct,
    next,
    done: lessons.length > 0 && pct === 100,
    expired: !!(active && expiresAt && expiresAt <= now),
    review,
  }
}

export function lessonProgress(userId: number, lessonId: number) {
  return (
    (db.prepare('SELECT video_pos, video_pct, completed_at FROM progress WHERE user_id = ? AND lesson_id = ?').get(userId, lessonId) as
      | { video_pos: number; video_pct: number; completed_at: string | null }
      | undefined) ?? null
  )
}

function touch(userId: number, courseId: number) {
  db.prepare("UPDATE enrollments SET last_activity_at = datetime('now') WHERE user_id = ? AND course_id = ?").run(userId, courseId)
}

export function saveVideoProgress(userId: number, lesson: Lesson, pos: number, pctWatched: number): { completed: boolean } {
  const p = Math.max(0, Math.min(100, Math.round(pctWatched)))
  db.prepare(
    `INSERT INTO progress (user_id, lesson_id, video_pos, video_pct) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, lesson_id) DO UPDATE SET video_pos = excluded.video_pos, video_pct = MAX(progress.video_pct, excluded.video_pct), updated_at = datetime('now')`,
  ).run(userId, lesson.id, Math.max(0, Math.round(pos)), p)
  touch(userId, lesson.course_id)
  // урок только с видео засчитывается сам, когда досмотрен почти до конца
  if (p >= 95 && !lesson.quiz && !lesson.hw_task && !lessonProgress(userId, lesson.id)?.completed_at) {
    completeLesson(userId, lesson.id, { auto: true })
    return { completed: true }
  }
  return { completed: false }
}

/** Что мешает отметить урок пройденным (null, если ничего). */
export function completionBlocker(userId: number, lesson: Lesson, pr: Progress): string | null {
  const st = pr.states.get(lesson.id)
  if (!st?.open) return 'Урок пока закрыт'
  if (!pr.enrollment) return lesson.is_free ? 'Отмечать прогресс можно после покупки курса' : 'Урок доступен после покупки курса'
  if (pr.expired) return 'Срок доступа к курсу закончился'
  if (lesson.quiz && !quizState(userId, lesson.id, lesson.quiz).passed) return 'Сначала пройдите тест'
  if (lesson.hw_task && pr.review) {
    const hw = homeworkRow(userId, lesson.id)
    if (lesson.is_stop && hw?.status !== 'accepted') return hw ? 'Стоп-урок засчитается, когда куратор примет задание' : 'Отправьте домашнее задание на проверку'
    if (!hw) return 'Отправьте домашнее задание на проверку'
  }
  return null
}

export interface CompleteResult {
  courseDone: boolean
  certificate: string | null
  next: Lesson | null
}

export function completeLesson(userId: number, lessonId: number, o: { auto?: boolean; force?: boolean } = {}): CompleteResult {
  const lesson = lessonById(lessonId)
  if (!lesson) throw new SchoolError('Урок не найден')
  const course = courseById(lesson.course_id)!
  if (!o.force && !o.auto) {
    const pr = progressFor(userId, course)
    const why = completionBlocker(userId, lesson, pr)
    if (why) throw new SchoolError(why)
  }
  db.prepare(
    `INSERT INTO progress (user_id, lesson_id, completed_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(user_id, lesson_id) DO UPDATE SET completed_at = COALESCE(progress.completed_at, datetime('now')), updated_at = datetime('now')`,
  ).run(userId, lessonId)
  touch(userId, course.id)
  const pr = progressFor(userId, course)
  let certificate: string | null = null
  if (pr.done && pr.enrollment && !pr.enrollment.completed_at) {
    db.prepare("UPDATE enrollments SET completed_at = datetime('now') WHERE id = ?").run(pr.enrollment.id)
    certificate = issueCertificate(userId, course.id)
    void notify(userId, { kind: 'certificate', title: `Курс «${course.title}» пройден!`, body: 'Сертификат готов: его можно скачать в PDF и показать работодателю.', url: `/cert/${certificate}` })
  }
  return { courseDone: pr.done, certificate, next: pr.next }
}

/* ============================== тесты ============================== */
export interface QuizState {
  attempts: number
  best: number
  passed: boolean
  left: number | null
  last: (QuizResult & { answers: Answers }) | null
}
export function quizState(userId: number, lessonId: number, quiz: Quiz): QuizState {
  const rows = db.prepare('SELECT score, passed, answers, result FROM quiz_attempts WHERE user_id = ? AND lesson_id = ? ORDER BY id DESC').all(userId, lessonId) as {
    score: number
    passed: number
    answers: string
    result: string
  }[]
  const last = rows[0] ? { ...json<QuizResult>(rows[0].result, { score: 0, passed: false, correct: 0, total: 0, perQuestion: {} }), answers: json<Answers>(rows[0].answers, {}) } : null
  return {
    attempts: rows.length,
    best: rows.reduce((m, r) => Math.max(m, r.score), 0),
    passed: rows.some((r) => r.passed),
    left: attemptsLeft(quiz, rows.length),
    last,
  }
}

export function submitQuiz(userId: number, lessonId: number, answers: Answers): QuizResult & { left: number | null; completed: boolean } {
  const lesson = lessonById(lessonId)
  if (!lesson?.quiz) throw new SchoolError('В уроке нет теста')
  const pr = progressFor(userId, courseById(lesson.course_id)!)
  if (!pr.states.get(lessonId)?.open || !pr.enrollment) throw new SchoolError('Тест доступен после покупки курса')
  const st = quizState(userId, lessonId, lesson.quiz)
  if (st.passed) throw new SchoolError('Тест уже пройден')
  if (st.left === 0) throw new SchoolError('Попытки закончились. Напишите куратору, если нужна ещё одна.')
  const res = gradeQuiz(lesson.quiz, answers)
  db.prepare('INSERT INTO quiz_attempts (user_id, lesson_id, score, passed, answers, result) VALUES (?, ?, ?, ?, ?, ?)').run(
    userId,
    lessonId,
    res.score,
    res.passed ? 1 : 0,
    JSON.stringify(answers),
    JSON.stringify(res),
  )
  touch(userId, lesson.course_id)
  let completed = false
  if (res.passed && !(lesson.hw_task && pr.review)) {
    completeLesson(userId, lessonId, { auto: true })
    completed = true
  }
  return { ...res, left: attemptsLeft(lesson.quiz, st.attempts + 1), completed }
}

/* ============================== домашние задания ============================== */
export interface HomeworkRow {
  id: number
  user_id: number
  lesson_id: number
  course_id: number
  status: 'submitted' | 'revision' | 'accepted'
  attempts: number
  curator_id: number | null
  created_at: string
  updated_at: string
  reviewed_at: string | null
}
export interface HwMessage {
  id: number
  user_id: number
  name: string
  role: 'student' | 'curator' | 'admin'
  body: string
  files: { id: string; name: string; size: number }[]
  verdict: 'accepted' | 'revision' | null
  created_at: string
}

export function homeworkRow(userId: number, lessonId: number): HomeworkRow | null {
  return (db.prepare('SELECT * FROM homeworks WHERE user_id = ? AND lesson_id = ?').get(userId, lessonId) as HomeworkRow) ?? null
}

export function homeworkThread(hwId: number): HwMessage[] {
  const rows = db
    .prepare('SELECT m.id, m.user_id, u.name, u.role, m.body, m.files, m.verdict, m.created_at FROM hw_messages m JOIN users u ON u.id = m.user_id WHERE m.homework_id = ? ORDER BY m.id')
    .all(hwId) as (Omit<HwMessage, 'files'> & { files: string })[]
  const fileStmt = db.prepare('SELECT id, name, size FROM uploads WHERE id = ?')
  return rows.map((r) => ({
    ...r,
    files: json<string[]>(r.files, [])
      .map((id) => fileStmt.get(id) as { id: string; name: string; size: number } | undefined)
      .filter((f): f is { id: string; name: string; size: number } => !!f),
  }))
}

export function homeworkFor(userId: number, lessonId: number) {
  const hw = homeworkRow(userId, lessonId)
  return hw ? { ...hw, thread: homeworkThread(hw.id) } : null
}

export function submitHomework(userId: number, lessonId: number, body: string, fileIds: string[]): HomeworkRow {
  const lesson = lessonById(lessonId)
  if (!lesson?.hw_task) throw new SchoolError('В уроке нет домашнего задания')
  const course = courseById(lesson.course_id)!
  const pr = progressFor(userId, course)
  if (!pr.enrollment) throw new SchoolError('Задания можно сдавать после покупки курса')
  if (pr.expired) throw new SchoolError('Срок доступа к курсу закончился')
  if (!pr.states.get(lessonId)?.open) throw new SchoolError('Урок пока закрыт')
  if (!pr.review) throw new SchoolError('В вашем тарифе задания выполняются для самопроверки, без проверки куратором')
  if (lesson.quiz && !quizState(userId, lessonId, lesson.quiz).passed) throw new SchoolError('Сначала пройдите тест урока')
  const text = body.trim().slice(0, 5000)
  const files = [...new Set(fileIds)].slice(0, 5)
  if (!text && !files.length) throw new SchoolError('Напишите ответ или приложите файл')
  for (const f of files) {
    const own = db.prepare('SELECT 1 FROM uploads WHERE id = ? AND user_id = ?').get(f, userId)
    if (!own) throw new SchoolError('Файл не найден, загрузите его ещё раз')
  }
  const prev = homeworkRow(userId, lessonId)
  if (prev?.status === 'accepted') throw new SchoolError('Задание уже принято')
  if (prev?.status === 'submitted') throw new SchoolError('Задание уже на проверке. Куратор ответит в течение 24 часов.')
  const hwId = tx(() => {
    let id: number
    if (prev) {
      db.prepare("UPDATE homeworks SET status = 'submitted', attempts = attempts + 1, updated_at = datetime('now') WHERE id = ?").run(prev.id)
      id = prev.id
    } else {
      id = Number(db.prepare("INSERT INTO homeworks (user_id, lesson_id, course_id, status) VALUES (?, ?, ?, 'submitted')").run(userId, lessonId, course.id).lastInsertRowid)
    }
    db.prepare('INSERT INTO hw_messages (homework_id, user_id, body, files) VALUES (?, ?, ?, ?)').run(id, userId, text, JSON.stringify(files))
    return id
  })
  touch(userId, course.id)
  // обычный урок засчитывается при сдаче, стоп-урок только после принятия
  if (!lesson.is_stop) completeLesson(userId, lessonId, { auto: true })
  const student = db.prepare('SELECT name FROM users WHERE id = ?').get(userId) as { name: string }
  void notifyStaff({ kind: 'homework', title: prev ? 'Задание исправлено' : 'Новое задание на проверку', body: `${student.name}: «${lesson.title}» (${course.title})`, url: `/admin/homework/${hwId}` })
  return homeworkRow(userId, lessonId)!
}

export function reviewHomework(curatorId: number, hwId: number, verdict: 'accepted' | 'revision', comment: string): HomeworkRow {
  const hw = db.prepare('SELECT * FROM homeworks WHERE id = ?').get(hwId) as HomeworkRow | undefined
  if (!hw) throw new SchoolError('Задание не найдено')
  const text = comment.trim().slice(0, 5000)
  if (verdict === 'revision' && text.length < 5) throw new SchoolError('Напишите, что нужно исправить')
  if (verdict === 'accepted' && hw.status === 'accepted' && !text) throw new SchoolError('Задание уже принято')
  tx(() => {
    db.prepare("UPDATE homeworks SET status = ?, curator_id = ?, reviewed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(verdict, curatorId, hwId)
    db.prepare('INSERT INTO hw_messages (homework_id, user_id, body, verdict) VALUES (?, ?, ?, ?)').run(hwId, curatorId, text, verdict)
  })
  const lesson = lessonById(hw.lesson_id)!
  const course = courseById(hw.course_id)!
  let extra = ''
  if (verdict === 'accepted') {
    const r = completeLesson(hw.user_id, hw.lesson_id, { force: true })
    if (lesson.is_stop) extra = ' Следующие уроки открыты.'
    if (r.certificate) extra = ' Курс пройден, сертификат готов!'
  } else if (lesson.is_stop) {
    // стоп-урок на доработке не считается пройденным
    db.prepare('UPDATE progress SET completed_at = NULL WHERE user_id = ? AND lesson_id = ?').run(hw.user_id, hw.lesson_id)
  }
  void notify(hw.user_id, {
    kind: 'review',
    title: verdict === 'accepted' ? `Задание принято: «${lesson.title}»` : `Задание на доработку: «${lesson.title}»`,
    body: (text ? text.slice(0, 300) : 'Куратор принял работу.') + extra,
    url: `/learn/${course.slug}/${lesson.id}#homework`,
  })
  return db.prepare('SELECT * FROM homeworks WHERE id = ?').get(hwId) as HomeworkRow
}

export interface MyHomework {
  id: number
  status: HomeworkRow['status']
  attempts: number
  updated_at: string
  lesson_id: number
  lesson: string
  course: string
  slug: string
  color: string
  last_body: string | null
  last_role: string | null
}
export function myHomeworks(userId: number, status?: string): MyHomework[] {
  return db
    .prepare(
      `SELECT h.id, h.status, h.attempts, h.updated_at, h.lesson_id, l.title lesson, c.title course, c.slug, c.color,
        (SELECT m.body FROM hw_messages m WHERE m.homework_id = h.id ORDER BY m.id DESC LIMIT 1) last_body,
        (SELECT u.role FROM hw_messages m JOIN users u ON u.id = m.user_id WHERE m.homework_id = h.id ORDER BY m.id DESC LIMIT 1) last_role
       FROM homeworks h JOIN lessons l ON l.id = h.lesson_id JOIN courses c ON c.id = h.course_id
       WHERE h.user_id = ? AND (? IS NULL OR h.status = ?)
       ORDER BY CASE h.status WHEN 'revision' THEN 0 WHEN 'submitted' THEN 1 ELSE 2 END, h.updated_at DESC`,
    )
    .all(userId, status ?? null, status ?? null) as MyHomework[]
}

/* ============================== мои курсы ============================== */
export interface MyCourse {
  course: CourseCard
  progress: Progress
  doneCount: number
  lastActivity: string | null
}
export function myCourses(userId: number): MyCourse[] {
  const rows = db.prepare("SELECT course_id, last_activity_at FROM enrollments WHERE user_id = ? AND status = 'active' ORDER BY COALESCE(last_activity_at, started_at) DESC").all(userId) as {
    course_id: number
    last_activity_at: string | null
  }[]
  return rows
    .map((r) => {
      const card = courseCard(r.course_id)
      if (!card) return null
      const progress = progressFor(userId, card)
      return { course: card, progress, doneCount: progress.lessons.filter((l) => progress.completed.has(l.id)).length, lastActivity: r.last_activity_at }
    })
    .filter((x): x is MyCourse => !!x)
}

/** Выдать или продлить доступ к курсу (оплата, ручная выдача в админке). */
export function grantEnrollment(userId: number, courseId: number, tariffId: number | null, orderId: string | null, accessDays: number | null) {
  const e = enrollment(userId, courseId)
  const now = new Date()
  if (e) {
    // продление: от текущей даты окончания, если она в будущем; бессрочный доступ остаётся бессрочным
    const cur = toDate(e.expires_at)
    const from = cur && cur > now ? cur : now
    const expires = e.status === 'active' && e.expires_at === null ? null : accessDays ? sqlNow(addDays(from, accessDays)) : null
    // активный доступ только улучшается (тариф дороже); закрытый (возврат, отзыв) выдаётся заново ровно на новый тариф,
    // иначе после возврата и ручной выдачи «Самостоятельно» у ученика остался бы оплаченный ранее тариф с куратором
    const revoked = e.status === 'revoked'
    const better = revoked
      ? (tariffId ?? e.tariff_id)
      : tariffId && (!e.tariff_id || (tariffById(tariffId)?.price ?? 0) >= (tariffById(e.tariff_id)?.price ?? 0))
        ? tariffId
        : e.tariff_id
    db.prepare(
      `UPDATE enrollments SET status = 'active', tariff_id = ?, order_id = CASE WHEN ? THEN ? ELSE COALESCE(?, order_id) END, expires_at = ?, started_at = CASE WHEN status = 'revoked' THEN datetime('now') ELSE started_at END WHERE id = ?`,
    ).run(better, revoked ? 1 : 0, orderId, orderId, expires, e.id)
  } else {
    db.prepare('INSERT INTO enrollments (user_id, course_id, tariff_id, order_id, expires_at) VALUES (?, ?, ?, ?, ?)').run(
      userId,
      courseId,
      tariffId,
      orderId,
      accessDays ? sqlNow(addDays(now, accessDays)) : null,
    )
  }
}

/* ============================== сертификаты ============================== */
export interface CertRow {
  id: number
  code: string
  user_id: number
  course_id: number
  name: string
  issued_at: string
  course_title: string
  slug: string
  color: string
  cover: string | null
  hours: number
  lessons: number
}
const CERT_SELECT = `SELECT ce.*, c.title course_title, c.slug, c.color, c.cover,
  (SELECT COALESCE(SUM(duration_min), 0) FROM lessons l WHERE l.course_id = c.id) / 60 + 1 hours,
  (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) lessons
  FROM certificates ce JOIN courses c ON c.id = ce.course_id`

export function issueCertificate(userId: number, courseId: number): string {
  const ex = db.prepare('SELECT code FROM certificates WHERE user_id = ? AND course_id = ?').get(userId, courseId) as { code: string } | undefined
  if (ex) return ex.code
  const name = (db.prepare('SELECT name FROM users WHERE id = ?').get(userId) as { name: string }).name
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const part = () => Array.from(crypto.randomBytes(4), (b) => A[b % A.length]).join('')
  const code = `ST-${part()}-${part()}`
  db.prepare('INSERT INTO certificates (code, user_id, course_id, name) VALUES (?, ?, ?, ?)').run(code, userId, courseId, name)
  return code
}
export function certificateByCode(code: string): CertRow | null {
  return (db.prepare(`${CERT_SELECT} WHERE ce.code = ?`).get(code.trim().toUpperCase()) as CertRow) ?? null
}
export function myCertificates(userId: number): CertRow[] {
  return db.prepare(`${CERT_SELECT} WHERE ce.user_id = ? ORDER BY ce.issued_at DESC`).all(userId) as CertRow[]
}
export const certSigner = () => ({ name: setting('cert_signer', 'Мария Лебедева'), title: setting('cert_signer_title', 'Директор онлайн-школы «Ступени»') })

/* ============================== отзывы ============================== */
export function myReview(userId: number, courseId: number) {
  const r = db.prepare('SELECT rating, text, published, moderated_at, reply FROM reviews WHERE user_id = ? AND course_id = ?').get(userId, courseId) as
    | { rating: number; text: string; published: number; moderated_at: string | null; reply: string | null }
    | undefined
  if (!r) return null
  return { rating: r.rating, text: r.text, reply: r.reply, status: (r.published ? 'published' : r.moderated_at ? 'hidden' : 'pending') as 'published' | 'pending' | 'hidden' }
}
export function leaveReview(userId: number, courseId: number, rating: number, text: string) {
  const course = courseById(courseId)
  if (!course) throw new SchoolError('Курс не найден')
  const pr = progressFor(userId, course)
  if (!pr.enrollment) throw new SchoolError('Отзыв могут оставить только ученики курса')
  if (pr.pct < 30) throw new SchoolError('Отзыв можно оставить, когда пройдёте хотя бы треть курса')
  if (!(rating >= 1 && rating <= 5)) throw new SchoolError('Поставьте оценку от 1 до 5')
  const t = text.trim()
  if (t.length < 20) throw new SchoolError('Напишите хотя бы пару предложений: что понравилось, что улучшить')
  // премодерация (по умолчанию включена): новый или изменённый отзыв ждёт проверки, на сайте его пока нет
  const premod = setting('reviews_premod', '1') === '1'
  const prev = db.prepare('SELECT text, rating FROM reviews WHERE user_id = ? AND course_id = ?').get(userId, courseId) as { text: string; rating: number } | undefined
  const changed = !prev || prev.text !== t.slice(0, 2000) || prev.rating !== Math.round(rating)
  db.prepare(
    `INSERT INTO reviews (user_id, course_id, rating, text, published) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, course_id) DO UPDATE SET rating = excluded.rating, text = excluded.text, created_at = datetime('now')${premod ? ', published = 0, moderated_at = NULL' : ''}`,
  ).run(userId, courseId, Math.round(rating), t.slice(0, 2000), premod ? 0 : 1)
  if (premod && changed) void notifyStaff({ kind: 'review', title: `Новый отзыв на модерации: «${course.title}»`, body: `${'★'.repeat(Math.round(rating))} ${t.slice(0, 160)}`, url: '/admin/reviews' }, ['admin'])
  return { premod }
}

/** Распределение опубликованных оценок курса: индекс 0 = 1 звезда … 4 = 5 звёзд. */
export function ratingStats(courseId: number): number[] {
  const out = [0, 0, 0, 0, 0]
  const rows = db.prepare('SELECT rating, COUNT(*) n FROM reviews WHERE course_id = ? AND published = 1 GROUP BY rating').all(courseId) as { rating: number; n: number }[]
  for (const r of rows) if (r.rating >= 1 && r.rating <= 5) out[r.rating - 1] = r.n
  return out
}

/** Сводка по автору для блока «Автор курса»: опубликованные курсы, ученики, средняя оценка. */
export function authorStats(authorId: number): { courses: number; students: number; rating: number | null } {
  const list = catalog().filter((c) => c.author_id === authorId)
  const rated = db
    .prepare('SELECT ROUND(AVG(r.rating), 1) v FROM reviews r JOIN courses c ON c.id = r.course_id WHERE c.author_id = ? AND c.published = 1 AND r.published = 1')
    .get(authorId) as { v: number | null }
  return { courses: list.length, students: list.reduce((s, c) => s + c.students, 0), rating: rated.v }
}
