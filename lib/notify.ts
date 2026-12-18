// Уведомления: в кабинете (всегда), в Telegram (если подключён) и на почту (если настроен SMTP).
import nodemailer from 'nodemailer'
import { db, setting } from './db'
import { sendTg, tgEnabled } from './telegram'

export type Channel = 'inapp' | 'tg' | 'email'
export interface Note {
  kind: string
  title: string
  body?: string
  url?: string
}
export interface InboxItem {
  id: number
  kind: string
  title: string
  body: string
  url: string | null
  read_at: string | null
  created_at: string
}

let transport: nodemailer.Transporter | null | undefined
function mailer() {
  if (transport === undefined) transport = process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL) : null
  return transport
}

const base = () => (process.env.PUBLIC_URL || '').replace(/\/$/, '')
const abs = (url?: string) => (url ? (url.startsWith('http') ? url : base() + url) : undefined)

export async function sendMail(to: string, subject: string, text: string, url?: string) {
  const m = mailer()
  const full = abs(url)
  const body = full ? `${text}\n\n${full}` : text
  if (!m) {
    if (process.env.NODE_ENV !== 'test' && !process.env.VITEST) console.log(`[mail] SMTP не настроен, письмо для ${to}: ${subject}`)
    return false
  }
  const school = setting('school_name', 'Ступени')
  const html = `<div style="font:15px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;color:#1d1b18;max-width:520px">
<p style="font-weight:700;font-size:18px">${school}</p><p>${text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>
${full ? `<p><a href="${full}" style="display:inline-block;background:#ff6a3d;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:600">Открыть</a></p>` : ''}
<p style="color:#8a847b;font-size:13px">Отключить письма можно в профиле на сайте.</p></div>`
  await m.sendMail({ from: process.env.SMTP_FROM || `${school} <no-reply@stupeni.ru>`, to, subject, text: body, html })
  return true
}

export async function notify(userId: number, n: Note, channels: Channel[] = ['inapp', 'tg', 'email']) {
  const u = db.prepare('SELECT email, tg_chat_id, notify_email, notify_tg FROM users WHERE id = ?').get(userId) as
    | { email: string; tg_chat_id: string | null; notify_email: number; notify_tg: number }
    | undefined
  if (!u) return
  const sent: Channel[] = []
  if (channels.includes('inapp')) sent.push('inapp')
  const jobs: Promise<unknown>[] = []
  if (channels.includes('tg') && u.tg_chat_id && u.notify_tg && tgEnabled()) {
    const text = `<b>${n.title.replace(/</g, '&lt;')}</b>${n.body ? `\n${n.body.replace(/</g, '&lt;')}` : ''}`
    jobs.push(sendTg(u.tg_chat_id, text, abs(n.url) ? { text: 'Открыть', url: abs(n.url)! } : undefined).then(() => sent.push('tg')))
  }
  if (channels.includes('email') && u.notify_email && process.env.SMTP_URL) {
    jobs.push(sendMail(u.email, n.title, n.body ?? '', n.url).then((ok) => ok && sent.push('email')))
  }
  await Promise.allSettled(jobs)
  if (channels.includes('inapp') || sent.length) {
    db.prepare('INSERT INTO notifications (user_id, kind, title, body, url, channels, read_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      userId,
      n.kind,
      n.title,
      n.body ?? '',
      n.url ?? null,
      JSON.stringify(sent),
      channels.includes('inapp') ? null : new Date().toISOString().slice(0, 19).replace('T', ' '),
    )
  }
}

/** Всем кураторам и администраторам (новое задание, оплата). */
export async function notifyStaff(n: Note, roles: ('admin' | 'curator')[] = ['admin', 'curator']) {
  const ids = db.prepare(`SELECT id FROM users WHERE role IN (${roles.map(() => '?').join(',')})`).all(...roles) as { id: number }[]
  await Promise.allSettled(ids.map((r) => notify(r.id, n, ['inapp', 'tg'])))
}

export function unreadCount(userId: number): number {
  return (db.prepare('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read_at IS NULL').get(userId) as { n: number }).n
}
export function inbox(userId: number, limit = 50): InboxItem[] {
  return db.prepare('SELECT id, kind, title, body, url, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ?').all(userId, limit) as InboxItem[]
}
export function markAllRead(userId: number) {
  db.prepare("UPDATE notifications SET read_at = datetime('now') WHERE user_id = ? AND read_at IS NULL").run(userId)
}
