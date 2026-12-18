// Админка: аналитика, воронка курса, очередь заданий, ученики, заказы, редактор курсов, промокоды, команда.
import crypto from 'node:crypto'
import { createUser, hashPassword, normEmail, userByEmail, validEmail, type Role } from './auth'
import { db, isDemo, json, tx } from './db'
import { notify } from './notify'
import { promoError, type PromoLite } from './pricing'
import { validateQuiz, type Quiz } from './quiz'
import { courseById, flatLessons, grantEnrollment, progressFor, SchoolError, tariffById, type CourseInfo } from './school'

type Row = Record<string, unknown>
const iso = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ')
const one = <T = number>(sql: string, ...args: unknown[]) => (db.prepare(sql).get(...args) as { n: T }).n

/* ============================== обзор ============================== */
export function dashboard(days = 30, now = new Date()) {
  const from = iso(new Date(now.getTime() - days * 864e5))
  const prevFrom = iso(new Date(now.getTime() - 2 * days * 864e5))
  const to = iso(now)
  const sum = (a: string, b: string) => one("SELECT COALESCE(SUM(amount), 0) n FROM orders WHERE status = 'paid' AND paid_at >= ? AND paid_at < ?", a, b)
  const cnt = (a: string, b: string) => one("SELECT COUNT(*) n FROM orders WHERE status = 'paid' AND paid_at >= ? AND paid_at < ?", a, b)
  const regsQ = (a: string, b: string) => one("SELECT COUNT(*) n FROM users WHERE role = 'student' AND created_at >= ? AND created_at < ?", a, b)

  const revenue = sum(from, to)
  const orders = cnt(from, to)
  const regs = regsQ(from, to)
  const buyers = one(
    "SELECT COUNT(DISTINCT u.id) n FROM users u JOIN orders o ON o.user_id = u.id AND o.status = 'paid' WHERE u.role = 'student' AND u.created_at >= ? AND u.created_at < ?",
    from,
    to,
  )
  const reviewHours = (
    db
      .prepare(
        `SELECT AVG((julianday(m.created_at) - julianday((SELECT s.created_at FROM hw_messages s WHERE s.homework_id = m.homework_id AND s.id < m.id AND s.verdict IS NULL ORDER BY s.id DESC LIMIT 1))) * 24) n
         FROM hw_messages m WHERE m.verdict IS NOT NULL AND m.created_at >= ?`,
      )
      .get(iso(new Date(now.getTime() - 30 * 864e5))) as { n: number | null }
  ).n

  const dailyRows = db
    .prepare("SELECT substr(paid_at, 1, 10) day, SUM(amount) sum, COUNT(*) n FROM orders WHERE status = 'paid' AND paid_at >= ? GROUP BY day")
    .all(from) as { day: string; sum: number; n: number }[]
  const byDay = new Map(dailyRows.map((r) => [r.day, r]))
  const daily: { day: string; sum: number; n: number }[] = []
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 864e5).toISOString().slice(0, 10)
    daily.push(byDay.get(d) ?? { day: d, sum: 0, n: 0 })
  }

  const courses = (
    db
      .prepare(
        `SELECT c.id, c.title, c.color, c.slug,
          (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status = 'active') students,
          (SELECT COALESCE(SUM(amount), 0) FROM orders o WHERE o.course_id = c.id AND o.status = 'paid') revenue,
          (SELECT COALESCE(SUM(amount), 0) FROM orders o WHERE o.course_id = c.id AND o.status = 'paid' AND o.paid_at >= ?) revenue_period,
          (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status = 'active' AND e.completed_at IS NOT NULL) completed,
          (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) lessons,
          (SELECT COUNT(*) FROM progress p JOIN lessons l ON l.id = p.lesson_id JOIN enrollments e ON e.user_id = p.user_id AND e.course_id = l.course_id AND e.status = 'active'
             WHERE l.course_id = c.id AND p.completed_at IS NOT NULL) done_lessons,
          (SELECT ROUND(AVG(rating), 1) FROM reviews r WHERE r.course_id = c.id) rating
         FROM courses c ORDER BY revenue DESC`,
      )
      .all(from) as { id: number; title: string; color: string; slug: string; students: number; revenue: number; revenue_period: number; completed: number; lessons: number; done_lessons: number; rating: number | null }[]
  ).map((c) => ({
    ...c,
    avgProgress: c.students && c.lessons ? Math.round((c.done_lessons / (c.students * c.lessons)) * 100) : 0,
    completionRate: c.students ? Math.round((c.completed / c.students) * 100) : 0,
  }))

  const tariffMix = db
    .prepare("SELECT t.title, SUM(o.amount) s FROM orders o JOIN tariffs t ON t.id = o.tariff_id WHERE o.status = 'paid' GROUP BY t.title ORDER BY s DESC")
    .all() as { title: string; s: number }[]
  const promos = db
    .prepare("SELECT promo_code code, COUNT(*) n, SUM(discount) d FROM orders WHERE status = 'paid' AND promo_code IS NOT NULL GROUP BY promo_code ORDER BY n DESC LIMIT 6")
    .all() as { code: string; n: number; d: number }[]

  return {
    revenue,
    revenuePrev: sum(prevFrom, from),
    orders,
    ordersPrev: cnt(prevFrom, from),
    avgCheck: orders ? Math.round(revenue / orders) : 0,
    regs,
    regsPrev: regsQ(prevFrom, from),
    conversion: regs ? Math.round((buyers / regs) * 100) : 0,
    active7: one("SELECT COUNT(*) n FROM users WHERE role = 'student' AND last_seen_at >= ?", iso(new Date(now.getTime() - 7 * 864e5))),
    queue: queueCount(),
    reviewHours: reviewHours == null ? null : Math.round(reviewHours * 10) / 10,
    daily,
    courses,
    tariffMix,
    promos,
  }
}

/* ============================== воронка курса ============================== */
export function courseFunnel(courseId: number) {
  const lessons = flatLessons(courseId)
  const ids = db.prepare("SELECT user_id FROM enrollments WHERE course_id = ? AND status = 'active'").all(courseId) as { user_id: number }[]
  const doneBy = db.prepare(
    `SELECT p.lesson_id, COUNT(*) n FROM progress p JOIN enrollments e ON e.user_id = p.user_id AND e.course_id = ? AND e.status = 'active'
     JOIN lessons l ON l.id = p.lesson_id AND l.course_id = ? WHERE p.completed_at IS NOT NULL GROUP BY p.lesson_id`,
  )
  const counts = new Map((doneBy.all(courseId, courseId) as { lesson_id: number; n: number }[]).map((r) => [r.lesson_id, r.n]))
  const perUser = db
    .prepare(
      `SELECT e.user_id, COUNT(p.lesson_id) n FROM enrollments e LEFT JOIN progress p ON p.user_id = e.user_id AND p.completed_at IS NOT NULL
         AND p.lesson_id IN (SELECT id FROM lessons WHERE course_id = ?)
       WHERE e.course_id = ? AND e.status = 'active' GROUP BY e.user_id`,
    )
    .all(courseId, courseId) as { user_id: number; n: number }[]
  const total = lessons.length || 1
  const perLesson = lessons.map((l, i) => ({ id: l.id, n: i + 1, title: l.title, isStop: !!l.is_stop, hasHw: !!l.hw_task, completed: counts.get(l.id) ?? 0 }))
  let worst: { title: string; lost: number } | null = null
  for (let i = 1; i < perLesson.length; i++) {
    const lost = perLesson[i - 1]!.completed - perLesson[i]!.completed
    if (!worst || lost > worst.lost) worst = { title: perLesson[i]!.title, lost }
  }
  return {
    enrolled: ids.length,
    started: perUser.filter((u) => u.n > 0).length,
    halfway: perUser.filter((u) => u.n / total >= 0.5).length,
    done: one("SELECT COUNT(*) n FROM enrollments WHERE course_id = ? AND status = 'active' AND completed_at IS NOT NULL", courseId),
    perLesson,
    worst,
  }
}

/* ============================== домашние задания ============================== */
export interface QueueRow {
  id: number
  status: 'submitted' | 'revision' | 'accepted'
  attempts: number
  created_at: string
  updated_at: string
  user_id: number
  name: string
  email: string
  lesson: string
  is_stop: number
  course: string
  color: string
  curator: string | null
}
export function homeworkQueue(f: { status?: string; courseId?: number; q?: string } = {}): QueueRow[] {
  const st = f.status && f.status !== 'all' ? f.status : null
  const q = f.q ? `%${f.q.toLowerCase()}%` : null
  return db
    .prepare(
      `SELECT h.id, h.status, h.attempts, h.created_at, h.updated_at, h.user_id, u.name, u.email, l.title lesson, l.is_stop, c.title course, c.color, cu.name curator
       FROM homeworks h JOIN users u ON u.id = h.user_id JOIN lessons l ON l.id = h.lesson_id JOIN courses c ON c.id = h.course_id LEFT JOIN users cu ON cu.id = h.curator_id
       WHERE (? IS NULL OR h.status = ?) AND (? IS NULL OR h.course_id = ?) AND (? IS NULL OR lower(u.name) LIKE ? OR lower(u.email) LIKE ?)
       ORDER BY CASE WHEN h.status = 'submitted' THEN h.updated_at END ASC, h.updated_at DESC LIMIT 200`,
    )
    .all(st, st, f.courseId ?? null, f.courseId ?? null, q, q, q) as QueueRow[]
}
export const queueCount = () => one("SELECT COUNT(*) n FROM homeworks WHERE status = 'submitted'")
export function nextInQueue(excludeId: number): number | null {
  const r = db.prepare("SELECT id FROM homeworks WHERE status = 'submitted' AND id != ? ORDER BY updated_at ASC LIMIT 1").get(excludeId) as { id: number } | undefined
  return r?.id ?? null
}
export function homeworkDetail(id: number) {
  return (
    (db
      .prepare(
        `SELECT h.*, u.name, u.email, l.title lesson, l.hw_task, l.is_stop, c.title course, c.slug, t.title tariff
         FROM homeworks h JOIN users u ON u.id = h.user_id JOIN lessons l ON l.id = h.lesson_id JOIN courses c ON c.id = h.course_id
         LEFT JOIN enrollments e ON e.user_id = h.user_id AND e.course_id = h.course_id LEFT JOIN tariffs t ON t.id = e.tariff_id
         WHERE h.id = ?`,
      )
      .get(id) as
      | { id: number; user_id: number; lesson_id: number; course_id: number; status: QueueRow['status']; attempts: number; created_at: string; updated_at: string; name: string; email: string; lesson: string; hw_task: string; is_stop: number; course: string; slug: string; tariff: string | null }
      | undefined) ?? null
  )
}

/* ============================== ученики ============================== */
export interface StudentRow {
  id: number
  name: string
  email: string
  role: Role
  created_at: string
  last_seen_at: string | null
  tg_chat_id: string | null
  courses: number
  spent: number
}
export function students(q = '', courseId?: number, page = 1, per = 25) {
  const like = q.trim() ? `%${q.trim().toLowerCase()}%` : null
  const where = `u.role = 'student' AND (? IS NULL OR lower(u.name) LIKE ? OR lower(u.email) LIKE ?)
    AND (? IS NULL OR EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id = u.id AND e.course_id = ? AND e.status = 'active'))`
  const args = [like, like, like, courseId ?? null, courseId ?? null]
  const total = one(`SELECT COUNT(*) n FROM users u WHERE ${where}`, ...args)
  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.created_at, u.last_seen_at, u.tg_chat_id,
        (SELECT COUNT(*) FROM enrollments e WHERE e.user_id = u.id AND e.status = 'active') courses,
        (SELECT COALESCE(SUM(amount), 0) FROM orders o WHERE o.user_id = u.id AND o.status = 'paid') spent
       FROM users u WHERE ${where} ORDER BY u.created_at DESC LIMIT ? OFFSET ?`,
    )
    .all(...args, per, (Math.max(1, page) - 1) * per) as StudentRow[]
  return { rows, total, pages: Math.max(1, Math.ceil(total / per)) }
}
export function studentEnrollments(userId: number) {
  const rows = db
    .prepare(
      `SELECT e.*, c.title, c.slug, c.color, t.title tariff FROM enrollments e JOIN courses c ON c.id = e.course_id LEFT JOIN tariffs t ON t.id = e.tariff_id
       WHERE e.user_id = ? ORDER BY e.started_at DESC`,
    )
    .all(userId) as (Row & { course_id: number; status: string; started_at: string; expires_at: string | null; completed_at: string | null; title: string; slug: string; color: string; tariff: string | null })[]
  return rows.map((r) => {
    const c = courseById(r.course_id)!
    const p = progressFor(userId, c)
    return { ...r, pct: p.pct, done: p.completed.size, total: p.lessons.length }
  })
}
export function studentOrders(userId: number) {
  return db
    .prepare('SELECT o.id, o.no, o.amount, o.status, o.created_at, o.paid_at, o.promo_code, c.title course, t.title tariff FROM orders o JOIN courses c ON c.id = o.course_id JOIN tariffs t ON t.id = o.tariff_id WHERE o.user_id = ? ORDER BY o.created_at DESC')
    .all(userId) as { id: string; no: number; amount: number; status: string; created_at: string; paid_at: string | null; promo_code: string | null; course: string; tariff: string }[]
}
export function studentHomeworks(userId: number) {
  return db
    .prepare('SELECT h.id, h.status, h.updated_at, h.attempts, l.title lesson, c.title course FROM homeworks h JOIN lessons l ON l.id = h.lesson_id JOIN courses c ON c.id = h.course_id WHERE h.user_id = ? ORDER BY h.updated_at DESC LIMIT 30')
    .all(userId) as { id: number; status: string; updated_at: string; attempts: number; lesson: string; course: string }[]
}

export function grantAccess(userId: number, courseId: number, tariffId: number | null, days: number | null) {
  const c = courseById(courseId)
  if (!c) throw new SchoolError('Курс не найден')
  if (tariffId && tariffById(tariffId)?.course_id !== courseId) throw new SchoolError('Тариф не от этого курса')
  grantEnrollment(userId, courseId, tariffId, null, days)
  void notify(userId, { kind: 'access', title: `Открыт доступ к курсу «${c.title}»`, body: 'Доступ выдан администратором школы. Можно начинать!', url: `/learn/${c.slug}` })
}
export function revokeAccess(userId: number, courseId: number) {
  const r = db.prepare("UPDATE enrollments SET status = 'revoked' WHERE user_id = ? AND course_id = ?").run(userId, courseId)
  if (!r.changes) throw new SchoolError('Доступа к курсу нет')
}
export function extendAccess(userId: number, courseId: number, days: number) {
  if (!(days > 0 && days <= 3650)) throw new SchoolError('Укажите число дней от 1 до 3650')
  const e = db.prepare('SELECT expires_at FROM enrollments WHERE user_id = ? AND course_id = ?').get(userId, courseId) as { expires_at: string | null } | undefined
  if (!e) throw new SchoolError('Доступа к курсу нет')
  if (!e.expires_at) throw new SchoolError('Доступ и так бессрочный')
  db.prepare(
    `UPDATE enrollments SET status = 'active', expires_at = datetime(CASE WHEN expires_at > datetime('now') THEN expires_at ELSE datetime('now') END, ?) WHERE user_id = ? AND course_id = ?`,
  ).run(`+${Math.round(days)} days`, userId, courseId)
}

/* ============================== заказы ============================== */
export interface OrderRow {
  id: string
  no: number
  user_id: number
  name: string
  email: string
  course: string
  tariff: string
  base_price: number
  discount: number
  amount: number
  promo_code: string | null
  status: string
  provider: string
  error: string | null
  created_at: string
  paid_at: string | null
}
export function orders(f: { status?: string; q?: string; courseId?: number } = {}, limit = 100): OrderRow[] {
  const st = f.status && f.status !== 'all' ? f.status : null
  const q = f.q?.trim() ? `%${f.q.trim().toLowerCase()}%` : null
  return db
    .prepare(
      `SELECT o.*, u.name, u.email, c.title course, t.title tariff FROM orders o JOIN users u ON u.id = o.user_id JOIN courses c ON c.id = o.course_id JOIN tariffs t ON t.id = o.tariff_id
       WHERE (? IS NULL OR o.status = ?) AND (? IS NULL OR o.course_id = ?) AND (? IS NULL OR lower(u.name) LIKE ? OR lower(u.email) LIKE ? OR CAST(o.no AS TEXT) LIKE ?)
       ORDER BY o.created_at DESC LIMIT ?`,
    )
    .all(st, st, f.courseId ?? null, f.courseId ?? null, q, q, q, q, limit) as OrderRow[]
}
export function ordersSummary(f: { status?: string; q?: string; courseId?: number } = {}) {
  const rows = orders({ ...f, status: 'paid' }, 100000)
  return { paid: rows.length, sum: rows.reduce((a, r) => a + r.amount, 0) }
}

export async function refundOrder(orderId: string, actorId: number) {
  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as (OrderRow & { course_id: number; provider_id: string | null }) | undefined
  if (!o) throw new SchoolError('Заказ не найден')
  if (o.status !== 'paid') throw new SchoolError('Вернуть можно только оплаченный заказ')
  if (o.provider === 'yookassa' && !isDemo()) {
    const shop = process.env.YOOKASSA_SHOP_ID
    const key = process.env.YOOKASSA_SECRET_KEY
    if (!shop || !key || !o.provider_id) throw new SchoolError('ЮKassa не настроена')
    const r = await fetch('https://api.yookassa.ru/v3/refunds', {
      method: 'POST',
      headers: { Authorization: 'Basic ' + Buffer.from(`${shop}:${key}`).toString('base64'), 'Idempotence-Key': `refund-${o.id}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_id: o.provider_id, amount: { value: o.amount.toFixed(2), currency: 'RUB' } }),
    })
    if (!r.ok) throw new SchoolError('ЮKassa отклонила возврат: проверьте личный кабинет ЮKassa')
  }
  tx(() => {
    db.prepare("UPDATE orders SET status = 'refunded', refunded_at = datetime('now') WHERE id = ?").run(orderId)
    // доступ закрываем, только если он выдан именно этим заказом
    db.prepare("UPDATE enrollments SET status = 'revoked' WHERE user_id = ? AND course_id = ? AND order_id = ?").run(o.user_id, o.course_id, orderId)
  })
  void actorId
}

export function ordersCsv(f: { status?: string; q?: string; courseId?: number } = {}): string {
  const rows = orders(f, 100000)
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v)
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const head = ['Номер', 'Дата', 'Оплачен', 'Ученик', 'Email', 'Курс', 'Тариф', 'Цена', 'Скидка', 'Промокод', 'Сумма', 'Статус', 'Провайдер']
  const status: Record<string, string> = { pending: 'Ожидает', paid: 'Оплачен', failed: 'Ошибка', refunded: 'Возврат', canceled: 'Отменён' }
  const lines = rows.map((r) => [r.no, r.created_at, r.paid_at ?? '', r.name, r.email, r.course, r.tariff, r.base_price, r.discount, r.promo_code ?? '', r.amount, status[r.status] ?? r.status, r.provider].map(esc).join(';'))
  return '\uFEFF' + [head.join(';'), ...lines].join('\r\n')
}

/* ============================== курсы ============================== */
export function parseLines(s: string): string[] {
  return s
    .split('\n')
    .map((x) => x.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean)
}
export function parseInfoLines(f: { outcomes: string; forWhom: string; faq: string; tools: string; result: string }): CourseInfo {
  return {
    outcomes: parseLines(f.outcomes),
    forWhom: parseLines(f.forWhom).map((l) => {
      // «Кому: почему подходит» (старый формат с тире тоже понимаем)
      const m = /^(.+?)(?::\s+|\s+[—–-]\s+)(.+)$/.exec(l)
      return m ? { title: m[1]!.trim(), text: m[2]!.trim() } : { title: l.trim(), text: '' }
    }),
    faq: f.faq
      .replace(/\r/g, '')
      .split(/\n\s*\n/)
      .map((b) => b.trim())
      .filter(Boolean)
      .map((b) => {
        const [q, ...a] = b.split('\n')
        return { q: q!.trim(), a: a.join(' ').trim() }
      })
      .filter((x) => x.q && x.a),
    tools: parseLines(f.tools),
    result: f.result.trim(),
  }
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
export function createCourse(p: { title: string; slug: string; authorId: number | null }): number {
  if (p.title.trim().length < 3) throw new SchoolError('Название слишком короткое')
  if (!SLUG.test(p.slug)) throw new SchoolError('Адрес: латинские буквы, цифры и дефис')
  if (db.prepare('SELECT 1 FROM courses WHERE slug = ?').get(p.slug)) throw new SchoolError('Такой адрес уже занят')
  return tx(() => {
    const sort = one('SELECT COALESCE(MAX(sort), 0) + 1 n FROM courses')
    const id = Number(
      db.prepare('INSERT INTO courses (slug, title, author_id, sort, published, info) VALUES (?, ?, ?, ?, 0, ?)').run(p.slug, p.title.trim(), p.authorId, sort, JSON.stringify({})).lastInsertRowid,
    )
    db.prepare("INSERT INTO modules (course_id, title, sort) VALUES (?, 'Модуль 1. Введение', 1)").run(id)
    db.prepare("INSERT INTO tariffs (course_id, code, title, price, features, sort) VALUES (?, 'self', 'Самостоятельно', 4900, ?, 1)").run(id, JSON.stringify(['Все уроки курса', 'Тесты для самопроверки', 'Сертификат']))
    return id
  })
}

export function updateCourse(
  id: number,
  p: { title: string; subtitle: string; slug: string; category: string; level: string; color: string; author_id: number | null; duration_weeks: number; access_mode: string; published: boolean; cover?: string | null; info: CourseInfo },
) {
  if (p.title.trim().length < 3) throw new SchoolError('Название слишком короткое')
  if (!SLUG.test(p.slug)) throw new SchoolError('Адрес: латинские буквы, цифры и дефис')
  if (db.prepare('SELECT 1 FROM courses WHERE slug = ? AND id != ?').get(p.slug, id)) throw new SchoolError('Такой адрес уже занят другим курсом')
  if (!['open', 'sequential', 'drip'].includes(p.access_mode)) throw new SchoolError('Неизвестный режим доступа')
  if (!/^#[0-9a-f]{6}$/i.test(p.color)) throw new SchoolError('Цвет в формате #RRGGBB')
  if (p.published && !one('SELECT COUNT(*) n FROM lessons WHERE course_id = ?', id)) throw new SchoolError('Нельзя опубликовать курс без уроков')
  if (p.published && !one('SELECT COUNT(*) n FROM tariffs WHERE course_id = ? AND active = 1', id)) throw new SchoolError('Нельзя опубликовать курс без активного тарифа')
  db.prepare(
    `UPDATE courses SET title = ?, subtitle = ?, slug = ?, category = ?, level = ?, color = ?, author_id = ?, duration_weeks = ?, access_mode = ?, published = ?, info = ?,
      cover = COALESCE(?, cover) WHERE id = ?`,
  ).run(
    p.title.trim(),
    p.subtitle.trim(),
    p.slug,
    p.category,
    p.level,
    p.color,
    p.author_id,
    Math.max(1, Math.min(52, p.duration_weeks || 1)),
    p.access_mode,
    p.published ? 1 : 0,
    JSON.stringify(p.info),
    p.cover ?? null,
    id,
  )
}

export function deleteCourse(id: number) {
  if (one("SELECT COUNT(*) n FROM orders WHERE course_id = ? AND status IN ('paid','refunded')", id)) throw new SchoolError('У курса есть оплаты: его можно только снять с публикации')
  tx(() => {
    db.prepare('DELETE FROM orders WHERE course_id = ?').run(id)
    db.prepare('DELETE FROM courses WHERE id = ?').run(id)
  })
}

/* ---------- модули ---------- */
function renumberModules(courseId: number, ordered?: number[]) {
  const ids = ordered ?? (db.prepare('SELECT id FROM modules WHERE course_id = ? ORDER BY sort, id').all(courseId) as { id: number }[]).map((r) => r.id)
  const st = db.prepare('UPDATE modules SET sort = ? WHERE id = ?')
  ids.forEach((id, i) => st.run(i + 1, id))
}
export function addModule(courseId: number, title: string) {
  if (!courseById(courseId)) throw new SchoolError('Курс не найден')
  const t = title.trim() || `Модуль ${one('SELECT COUNT(*) + 1 n FROM modules WHERE course_id = ?', courseId)}`
  db.prepare('INSERT INTO modules (course_id, title, sort) VALUES (?, ?, ?)').run(courseId, t.slice(0, 120), one('SELECT COALESCE(MAX(sort), 0) + 1 n FROM modules WHERE course_id = ?', courseId))
}
export function renameModule(id: number, title: string) {
  if (!title.trim()) throw new SchoolError('Название модуля не может быть пустым')
  db.prepare('UPDATE modules SET title = ? WHERE id = ?').run(title.trim().slice(0, 120), id)
}
export function deleteModule(id: number) {
  if (one('SELECT COUNT(*) n FROM lessons WHERE module_id = ?', id)) throw new SchoolError('Сначала перенесите или удалите уроки модуля')
  const m = db.prepare('SELECT course_id FROM modules WHERE id = ?').get(id) as { course_id: number } | undefined
  if (!m) throw new SchoolError('Модуль не найден')
  if (one('SELECT COUNT(*) n FROM modules WHERE course_id = ?', m.course_id) <= 1) throw new SchoolError('В курсе должен остаться хотя бы один модуль')
  db.prepare('DELETE FROM modules WHERE id = ?').run(id)
  renumberModules(m.course_id)
}
export function moveModule(id: number, dir: 'up' | 'down') {
  const m = db.prepare('SELECT course_id FROM modules WHERE id = ?').get(id) as { course_id: number } | undefined
  if (!m) throw new SchoolError('Модуль не найден')
  const ids = (db.prepare('SELECT id FROM modules WHERE course_id = ? ORDER BY sort, id').all(m.course_id) as { id: number }[]).map((r) => r.id)
  const i = ids.indexOf(id)
  const j = dir === 'up' ? i - 1 : i + 1
  if (j < 0 || j >= ids.length) return
  ;[ids[i], ids[j]] = [ids[j]!, ids[i]!]
  renumberModules(m.course_id, ids)
}

/* ---------- уроки ---------- */
export function addLesson(moduleId: number, title: string): number {
  const m = db.prepare('SELECT course_id FROM modules WHERE id = ?').get(moduleId) as { course_id: number } | undefined
  if (!m) throw new SchoolError('Модуль не найден')
  const t = title.trim()
  if (t.length < 2) throw new SchoolError('Введите название урока')
  const sort = one('SELECT COALESCE(MAX(sort), 0) + 1 n FROM lessons WHERE module_id = ?', moduleId)
  return Number(db.prepare('INSERT INTO lessons (course_id, module_id, title, sort, content) VALUES (?, ?, ?, ?, ?)').run(m.course_id, moduleId, t.slice(0, 160), sort, `## ${t}\n\nТекст урока.`).lastInsertRowid)
}

/** Переместить урок на позицию выше/ниже в общей последовательности курса (в том числе в соседний модуль). */
export function moveLesson(id: number, dir: 'up' | 'down') {
  const l = db.prepare('SELECT course_id, module_id FROM lessons WHERE id = ?').get(id) as { course_id: number; module_id: number } | undefined
  if (!l) throw new SchoolError('Урок не найден')
  const mods = (db.prepare('SELECT id FROM modules WHERE course_id = ? ORDER BY sort, id').all(l.course_id) as { id: number }[]).map((r) => r.id)
  const byMod = new Map(mods.map((m) => [m, (db.prepare('SELECT id FROM lessons WHERE module_id = ? ORDER BY sort, id').all(m) as { id: number }[]).map((r) => r.id)]))
  const mi = mods.indexOf(l.module_id)
  const list = byMod.get(l.module_id)!
  const i = list.indexOf(id)
  if (dir === 'up') {
    if (i > 0) [list[i - 1], list[i]] = [list[i]!, list[i - 1]!]
    else if (mi > 0) {
      list.splice(i, 1)
      byMod.get(mods[mi - 1]!)!.push(id)
    } else return
  } else {
    if (i < list.length - 1) [list[i + 1], list[i]] = [list[i]!, list[i + 1]!]
    else if (mi < mods.length - 1) {
      list.splice(i, 1)
      byMod.get(mods[mi + 1]!)!.unshift(id)
    } else return
  }
  tx(() => {
    const st = db.prepare('UPDATE lessons SET module_id = ?, sort = ? WHERE id = ?')
    for (const [m, ids] of byMod) ids.forEach((lid, k) => st.run(m, k + 1, lid))
  })
}

export interface LessonInput {
  title: string
  module_id: number
  duration_min: number
  video_url: string | null
  content: string
  attachments: { name: string; url: string; size?: number }[]
  is_free: boolean
  open_after_days: number
  is_stop: boolean
  hw_task: string | null
  quiz: Quiz | null
}
export function updateLesson(id: number, p: LessonInput) {
  const l = db.prepare('SELECT course_id, module_id FROM lessons WHERE id = ?').get(id) as { course_id: number; module_id: number } | undefined
  if (!l) throw new SchoolError('Урок не найден')
  if (p.title.trim().length < 2) throw new SchoolError('Введите название урока')
  const mod = db.prepare('SELECT course_id FROM modules WHERE id = ?').get(p.module_id) as { course_id: number } | undefined
  if (!mod || mod.course_id !== l.course_id) throw new SchoolError('Модуль не найден')
  if (p.quiz) {
    const err = validateQuiz(p.quiz)
    if (err) throw new SchoolError(`Тест: ${err}`)
  }
  if (p.is_stop && !p.hw_task?.trim()) throw new SchoolError('Стоп-урок должен содержать домашнее задание')
  for (const a of p.attachments) if (!a.name?.trim() || !a.url?.trim()) throw new SchoolError('У каждого материала должно быть название и файл или ссылка')
  const moved = p.module_id !== l.module_id
  db.prepare(
    `UPDATE lessons SET title = ?, module_id = ?, duration_min = ?, video_url = ?, content = ?, attachments = ?, is_free = ?, open_after_days = ?, is_stop = ?, hw_task = ?, quiz = ?,
      sort = CASE WHEN ? THEN (SELECT COALESCE(MAX(sort), 0) + 1 FROM lessons WHERE module_id = ?) ELSE sort END WHERE id = ?`,
  ).run(
    p.title.trim().slice(0, 160),
    p.module_id,
    Math.max(1, Math.min(600, Math.round(p.duration_min) || 10)),
    p.video_url?.trim() || null,
    p.content,
    JSON.stringify(p.attachments),
    p.is_free ? 1 : 0,
    Math.max(0, Math.min(365, Math.round(p.open_after_days) || 0)),
    p.is_stop ? 1 : 0,
    p.hw_task?.trim() || null,
    p.quiz ? JSON.stringify(p.quiz) : null,
    moved ? 1 : 0,
    p.module_id,
    id,
  )
}
export function deleteLesson(id: number) {
  if (one('SELECT COUNT(*) n FROM homeworks WHERE lesson_id = ?', id)) throw new SchoolError('По уроку есть сданные задания: удалить его нельзя, можно переименовать или переместить')
  db.prepare('DELETE FROM lessons WHERE id = ?').run(id)
}

/* ---------- тарифы ---------- */
export function saveTariff(p: { id?: number; course_id: number; code: string; title: string; price: number; old_price: number | null; features: string[]; hw_review: boolean; access_days: number | null; active: boolean }) {
  if (!courseById(p.course_id)) throw new SchoolError('Курс не найден')
  if (!p.title.trim()) throw new SchoolError('Введите название тарифа')
  if (!/^[a-z0-9_-]{2,20}$/.test(p.code)) throw new SchoolError('Код тарифа: латиница, цифры, дефис (2–20 символов)')
  if (!(p.price >= 1 && p.price <= 1_000_000)) throw new SchoolError('Цена от 1 до 1 000 000 ₽')
  if (p.old_price != null && p.old_price <= p.price) throw new SchoolError('Старая цена должна быть больше текущей')
  if (p.access_days != null && !(p.access_days >= 1 && p.access_days <= 3650)) throw new SchoolError('Срок доступа от 1 до 3650 дней')
  const dup = db.prepare('SELECT id FROM tariffs WHERE course_id = ? AND code = ? AND id != ?').get(p.course_id, p.code, p.id ?? 0)
  if (dup) throw new SchoolError('Тариф с таким кодом уже есть')
  const vals = [p.code, p.title.trim(), Math.round(p.price), p.old_price, JSON.stringify(p.features), p.hw_review ? 1 : 0, p.access_days, p.active ? 1 : 0]
  if (p.id) {
    const t = tariffById(p.id)
    if (!t || t.course_id !== p.course_id) throw new SchoolError('Тариф не найден')
    if (!p.active && t.active && !one('SELECT COUNT(*) n FROM tariffs WHERE course_id = ? AND active = 1 AND id != ?', p.course_id, p.id) && courseById(p.course_id)!.published)
      throw new SchoolError('У опубликованного курса должен остаться хотя бы один продаваемый тариф')
    db.prepare('UPDATE tariffs SET code = ?, title = ?, price = ?, old_price = ?, features = ?, hw_review = ?, access_days = ?, active = ? WHERE id = ?').run(...vals, p.id)
  } else {
    db.prepare('INSERT INTO tariffs (code, title, price, old_price, features, hw_review, access_days, active, course_id, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
      ...vals,
      p.course_id,
      one('SELECT COALESCE(MAX(sort), 0) + 1 n FROM tariffs WHERE course_id = ?', p.course_id),
    )
  }
}

/* ============================== промокоды ============================== */
export function promoList() {
  const rows = db.prepare('SELECT p.*, c.title course FROM promos p LEFT JOIN courses c ON c.id = p.course_id ORDER BY p.active DESC, p.created_at DESC').all() as (PromoLite & { id: number; course: string | null; created_at: string })[]
  // состояние без учёта курса: отключён, истёк или исчерпан
  return rows.map((p) => ({ ...p, state: promoError(p, p.course_id ?? 0) }))
}
export function createPromo(p: { code: string; kind: 'percent' | 'fixed'; value: number; course_id: number | null; max_uses: number | null; expires_at: string | null }) {
  const code = p.code.trim().toUpperCase()
  if (!/^[A-Z0-9_-]{3,24}$/.test(code)) throw new SchoolError('Код: латиница и цифры, 3–24 символа')
  if (p.kind === 'percent' && !(p.value >= 1 && p.value <= 90)) throw new SchoolError('Скидка в процентах: от 1 до 90')
  if (p.kind === 'fixed' && !(p.value >= 1 && p.value <= 100000)) throw new SchoolError('Скидка в рублях: от 1 до 100 000')
  if (p.max_uses != null && !(p.max_uses >= 1)) throw new SchoolError('Лимит использований: от 1')
  if (p.expires_at && !/^\d{4}-\d{2}-\d{2}$/.test(p.expires_at)) throw new SchoolError('Некорректная дата окончания')
  if (db.prepare('SELECT 1 FROM promos WHERE code = ?').get(code)) throw new SchoolError('Такой промокод уже есть')
  db.prepare('INSERT INTO promos (code, kind, value, course_id, max_uses, expires_at) VALUES (?, ?, ?, ?, ?, ?)').run(code, p.kind, Math.round(p.value), p.course_id, p.max_uses, p.expires_at)
}
export function togglePromo(id: number) {
  db.prepare('UPDATE promos SET active = 1 - active WHERE id = ?').run(id)
}
export function deletePromo(id: number) {
  const p = db.prepare('SELECT used FROM promos WHERE id = ?').get(id) as { used: number } | undefined
  if (!p) throw new SchoolError('Промокод не найден')
  if (p.used) throw new SchoolError('Промокод уже применялся в заказах: его можно только отключить')
  db.prepare('DELETE FROM promos WHERE id = ?').run(id)
}

/* ============================== команда ============================== */
export function staff() {
  return db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.last_seen_at, u.tg_chat_id,
        (SELECT COUNT(*) FROM hw_messages m WHERE m.user_id = u.id AND m.verdict IS NOT NULL) reviewed,
        (SELECT COUNT(*) FROM hw_messages m WHERE m.user_id = u.id AND m.verdict IS NOT NULL AND m.created_at >= datetime('now', '-7 days')) reviewed7
       FROM users u WHERE u.role IN ('admin','curator') ORDER BY u.role, u.name`,
    )
    .all() as { id: number; name: string; email: string; role: Role; last_seen_at: string | null; tg_chat_id: string | null; reviewed: number; reviewed7: number }[]
}

/** Добавить сотрудника. Новому пользователю генерируется пароль, его нужно передать сотруднику. */
export function addStaff(p: { email: string; name: string; role: 'curator' | 'admin' }): { password: string | null } {
  const email = normEmail(p.email)
  if (!validEmail(email)) throw new SchoolError('Проверьте email')
  const ex = userByEmail(email)
  if (ex) {
    if (ex.role === p.role) throw new SchoolError('Этот пользователь уже в команде с такой ролью')
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(p.role, ex.id)
    return { password: null }
  }
  const password = crypto.randomBytes(6).toString('base64url')
  createUser({ email, name: p.name || email.split('@')[0]!, password, role: p.role })
  return { password }
}
export function setRole(actorId: number, userId: number, role: Role) {
  if (actorId === userId) throw new SchoolError('Свою роль поменять нельзя')
  const u = db.prepare('SELECT role FROM users WHERE id = ?').get(userId) as { role: Role } | undefined
  if (!u) throw new SchoolError('Пользователь не найден')
  if (u.role === 'admin' && role !== 'admin' && one("SELECT COUNT(*) n FROM users WHERE role = 'admin'") <= 1) throw new SchoolError('Должен остаться хотя бы один администратор')
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, userId)
  if (role === 'student') db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
}
export function resetStaffPassword(userId: number): string {
  const password = crypto.randomBytes(6).toString('base64url')
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), userId)
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
  return password
}

/* ============================== прочее ============================== */
export function notificationLog(limit = 100, kind?: string) {
  return (
    db
      .prepare(
        `SELECT n.id, n.kind, n.title, n.body, n.channels, n.read_at, n.created_at, u.name, u.email FROM notifications n JOIN users u ON u.id = n.user_id
         WHERE (? IS NULL OR n.kind = ?) ORDER BY n.created_at DESC, n.id DESC LIMIT ?`,
      )
      .all(kind ?? null, kind ?? null, limit) as { id: number; kind: string; title: string; body: string; channels: string; read_at: string | null; created_at: string; name: string; email: string }[]
  ).map((r) => ({ ...r, channels: json<string[]>(r.channels, []) }))
}
export function courseOptions() {
  return db.prepare('SELECT id, title FROM courses ORDER BY sort, id').all() as { id: number; title: string }[]
}
export function tariffOptions(courseId?: number) {
  return db.prepare('SELECT id, course_id, title, price FROM tariffs WHERE (? IS NULL OR course_id = ?) ORDER BY course_id, sort').all(courseId ?? null, courseId ?? null) as {
    id: number
    course_id: number
    title: string
    price: number
  }[]
}
