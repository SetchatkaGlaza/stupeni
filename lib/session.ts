// Текущий пользователь из cookie и проверки ролей для серверных страниц и действий.
import 'server-only'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { SESSION_COOKIE, SESSION_DAYS, createSession, deleteSession, isStaff, sessionUser, type User } from './auth'

export async function currentUser(): Promise<User | null> {
  return sessionUser((await cookies()).get(SESSION_COOKIE)?.value)
}

async function here(): Promise<string> {
  const h = await headers()
  return h.get('x-invoke-path') || h.get('next-url') || ''
}

export async function requireUser(next?: string): Promise<User> {
  const u = await currentUser()
  if (!u) redirect(`/login?next=${encodeURIComponent(next || (await here()) || '/learn')}`)
  return u
}
export async function requireStaff(): Promise<User> {
  const u = await requireUser('/admin')
  if (!isStaff(u)) redirect('/learn')
  return u
}
export async function requireAdmin(): Promise<User> {
  const u = await requireStaff()
  if (u.role !== 'admin') redirect('/admin/homework')
  return u
}

export async function startSession(userId: number) {
  const token = createSession(userId)
  ;(await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && !process.env.INSECURE_COOKIES,
    path: '/',
    maxAge: SESSION_DAYS * 86400,
  })
}
export async function endSession() {
  const c = await cookies()
  const t = c.get(SESSION_COOKIE)?.value
  if (t) deleteSession(t)
  c.delete(SESSION_COOKIE)
}

/** Публичный адрес сайта: PUBLIC_URL или заголовки запроса (для ссылок в письмах, Telegram, QR сертификата). */
export async function siteUrl(): Promise<string> {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '')
  const h = await headers()
  const host = h.get('x-forwarded-host') || h.get('host') || 'localhost:3000'
  const proto = h.get('x-forwarded-proto') || (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https')
  return `${proto}://${host}`
}
