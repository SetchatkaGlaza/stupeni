// Плановые задачи (каждые 10 минут из instrumentation.ts или по /api/cron):
//  - открылся урок по расписанию (drip);
//  - напоминание тем, кто не заходил неделю и не закончил курс;
//  - доступ к курсу заканчивается через 3 дня.
// Каждое уведомление отправляется один раз: ключ пишется в cron_marks.
import { db } from './db'
import { addDays, dateRu, toDate } from './format'
import { notify } from './notify'

const mark = (key: string) => db.prepare('INSERT OR IGNORE INTO cron_marks (key) VALUES (?)').run(key).changes > 0

export async function runScheduled(now = new Date()) {
  const stats = { opened: 0, reminded: 0, expiring: 0 }
  const jobs: Promise<unknown>[] = []

  // 1. уроки по расписанию
  const drip = db
    .prepare(
      `SELECT e.id eid, e.user_id, e.started_at, l.id lesson_id, l.title, l.open_after_days, c.slug, c.title course
       FROM enrollments e JOIN courses c ON c.id = e.course_id JOIN lessons l ON l.course_id = c.id
       WHERE e.status = 'active' AND c.access_mode = 'drip' AND l.open_after_days > 0 AND e.completed_at IS NULL
         AND (e.expires_at IS NULL OR e.expires_at > datetime('now'))`,
    )
    .all() as { eid: number; user_id: number; started_at: string; lesson_id: number; title: string; open_after_days: number; slug: string; course: string }[]
  for (const r of drip) {
    const at = addDays(toDate(r.started_at)!, r.open_after_days)
    if (at > now) continue
    if (!mark(`open:${r.eid}:${r.lesson_id}`)) continue
    // старые даты (например, после импорта) отмечаем без уведомления
    if (now.getTime() - at.getTime() > 2 * 864e5) continue
    stats.opened++
    jobs.push(notify(r.user_id, { kind: 'lesson', title: `Открыт новый урок: «${r.title}»`, body: `Курс «${r.course}». Удачи!`, url: `/learn/${r.slug}/${r.lesson_id}` }))
  }

  // 2. давно не заходил: раз в 14 дней бездействия, не больше трёх напоминаний
  const idle = db
    .prepare(
      `SELECT e.id eid, e.user_id, c.slug, c.title, COALESCE(e.last_activity_at, e.started_at) last
       FROM enrollments e JOIN courses c ON c.id = e.course_id
       WHERE e.status = 'active' AND e.completed_at IS NULL AND (e.expires_at IS NULL OR e.expires_at > datetime('now'))
         AND COALESCE(e.last_activity_at, e.started_at) < ?`,
    )
    .all(new Date(now.getTime() - 7 * 864e5).toISOString().slice(0, 19).replace('T', ' ')) as { eid: number; user_id: number; slug: string; title: string; last: string }[]
  for (const r of idle) {
    const days = Math.floor((now.getTime() - toDate(r.last)!.getTime()) / 864e5)
    const step = Math.floor((days - 7) / 14)
    if (step > 2) continue
    if (!mark(`remind:${r.eid}:${r.last}:${step}`)) continue
    stats.reminded++
    jobs.push(notify(r.user_id, { kind: 'reminder', title: `Продолжим «${r.title}»?`, body: 'Вы не заходили больше недели. Даже 15 минут в день помогают дойти до конца курса.', url: `/learn/${r.slug}` }, ['inapp', 'tg']))
  }

  // 3. доступ заканчивается через 3 дня
  const exp = db
    .prepare(
      `SELECT e.id eid, e.user_id, e.expires_at, c.slug, c.title FROM enrollments e JOIN courses c ON c.id = e.course_id
       WHERE e.status = 'active' AND e.expires_at IS NOT NULL AND e.expires_at > datetime('now') AND e.expires_at < ?`,
    )
    .all(addDays(now, 3).toISOString().slice(0, 19).replace('T', ' ')) as { eid: number; user_id: number; expires_at: string; slug: string; title: string }[]
  for (const r of exp) {
    if (!mark(`expire:${r.eid}:${r.expires_at}`)) continue
    stats.expiring++
    jobs.push(notify(r.user_id, { kind: 'access', title: `Доступ к «${r.title}» заканчивается`, body: `Доступ открыт до ${dateRu(r.expires_at)}. Продлить его можно на странице курса.`, url: `/courses/${r.slug}#tariffs` }))
  }

  await Promise.allSettled(jobs)
  return stats
}
