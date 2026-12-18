// Пользователи, пароли (scrypt), сессии, одноразовые токены (сброс пароля, привязка Telegram).
import crypto from 'node:crypto'
import { db } from './db'
import { addDays, sqlNow } from './format'

export type Role = 'student' | 'curator' | 'admin'
export interface User {
  id: number
  email: string
  name: string
  role: Role
  phone: string | null
  tg_chat_id: string | null
  tg_username: string | null
  notify_email: number
  notify_tg: number
  created_at: string
  last_seen_at: string | null
}

const COLS = 'id, email, name, role, phone, tg_chat_id, tg_username, notify_email, notify_tg, created_at, last_seen_at'
export const SESSION_COOKIE = 'stupeni_session'
export const SESSION_DAYS = 30

export const isStaff = (u: Pick<User, 'role'> | null | undefined) => !!u && (u.role === 'admin' || u.role === 'curator')
export const ROLE_LABEL: Record<Role, string> = { student: 'Ученик', curator: 'Куратор', admin: 'Администратор' }

export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16)
  const key = crypto.scryptSync(pw, salt, 32, { N: 16384, r: 8, p: 1 })
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`
}
export function verifyPassword(pw: string, stored: string): boolean {
  const [alg, s, k] = stored.split('$')
  if (alg !== 'scrypt' || !s || !k) return false
  const key = crypto.scryptSync(pw, Buffer.from(s, 'base64'), 32, { N: 16384, r: 8, p: 1 })
  const ref = Buffer.from(k, 'base64')
  return ref.length === key.length && crypto.timingSafeEqual(ref, key)
}

export const normEmail = (e: string) => e.trim().toLowerCase()
export const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)

export function userById(id: number): User | null {
  return (db.prepare(`SELECT ${COLS} FROM users WHERE id = ?`).get(id) as User) ?? null
}
export function userByEmail(email: string): (User & { password_hash: string }) | null {
  return (db.prepare(`SELECT ${COLS}, password_hash FROM users WHERE email = ?`).get(normEmail(email)) as User & { password_hash: string }) ?? null
}

export class AuthError extends Error {}

export function createUser(p: { email: string; name: string; password: string; role?: Role; phone?: string | null }): User {
  const email = normEmail(p.email)
  if (!validEmail(email)) throw new AuthError('Проверьте email')
  if (p.name.trim().length < 2) throw new AuthError('Укажите имя')
  if (p.password.length < 8) throw new AuthError('Пароль должен быть не короче 8 символов')
  if (userByEmail(email)) throw new AuthError('Пользователь с таким email уже зарегистрирован')
  const r = db
    .prepare('INSERT INTO users (email, name, password_hash, role, phone) VALUES (?, ?, ?, ?, ?)')
    .run(email, p.name.trim().slice(0, 80), hashPassword(p.password), p.role ?? 'student', p.phone?.trim() || null)
  return userById(Number(r.lastInsertRowid))!
}

export function setPassword(userId: number, pw: string) {
  if (pw.length < 8) throw new AuthError('Пароль должен быть не короче 8 символов')
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(pw), userId)
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
}

/* ---------- защита от перебора пароля: 8 попыток за 15 минут на email+IP ---------- */
const attempts = new Map<string, { n: number; until: number }>()
export function throttle(key: string): string | null {
  const a = attempts.get(key)
  if (a && a.until > Date.now() && a.n >= 8) return `Слишком много попыток. Попробуйте через ${Math.ceil((a.until - Date.now()) / 60000)} мин.`
  return null
}
export function failAttempt(key: string) {
  const a = attempts.get(key)
  if (!a || a.until < Date.now()) attempts.set(key, { n: 1, until: Date.now() + 15 * 60000 })
  else a.n++
}
export const clearAttempts = (key: string) => attempts.delete(key)

export function login(email: string, password: string): User | null {
  const u = userByEmail(email)
  if (!u || !verifyPassword(password, u.password_hash)) return null
  const { password_hash: _, ...user } = u
  return user
}

/* ---------- сессии ---------- */
export function createSession(userId: number): string {
  const token = crypto.randomBytes(32).toString('base64url')
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, sqlNow(addDays(new Date(), SESSION_DAYS)))
  return token
}
export function sessionUser(token: string | undefined): User | null {
  if (!token) return null
  const r = db
    .prepare(`SELECT ${COLS.split(', ').map((c) => 'u.' + c).join(', ')} FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > datetime('now')`)
    .get(token) as User | undefined
  if (r && (!r.last_seen_at || Date.now() - new Date(r.last_seen_at.replace(' ', 'T') + 'Z').getTime() > 5 * 60000)) {
    db.prepare("UPDATE users SET last_seen_at = datetime('now') WHERE id = ?").run(r.id)
  }
  return r ?? null
}
export function deleteSession(token: string) {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token)
}

/* ---------- одноразовые токены ---------- */
export function createToken(userId: number, kind: 'reset' | 'tg_link', hours: number): string {
  const token = kind === 'tg_link' ? crypto.randomBytes(9).toString('base64url') : crypto.randomBytes(24).toString('base64url')
  db.prepare('DELETE FROM tokens WHERE user_id = ? AND kind = ? AND used_at IS NULL').run(userId, kind)
  db.prepare('INSERT INTO tokens (token, kind, user_id, expires_at) VALUES (?, ?, ?, ?)').run(token, kind, userId, sqlNow(new Date(Date.now() + hours * 36e5)))
  return token
}
export function checkToken(token: string, kind: 'reset' | 'tg_link'): number | null {
  const r = db.prepare("SELECT user_id FROM tokens WHERE token = ? AND kind = ? AND used_at IS NULL AND expires_at > datetime('now')").get(token, kind) as { user_id: number } | undefined
  return r?.user_id ?? null
}
export function useToken(token: string, kind: 'reset' | 'tg_link'): number | null {
  const id = checkToken(token, kind)
  if (id) db.prepare("UPDATE tokens SET used_at = datetime('now') WHERE token = ?").run(token)
  return id
}
