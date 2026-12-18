// Чистый запуск для реальной школы (SEED=0): пустая база, один администратор, без демо-данных.
import Database from 'better-sqlite3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { verifyPassword } from '@/lib/auth'
import { SCHEMA } from '@/lib/db'
import { bootstrapClean } from '@/lib/seed'

const fresh = () => {
  const d = new Database(':memory:')
  d.exec(SCHEMA)
  return d
}
const count = (d: Database.Database, t: string) => (d.prepare(`SELECT COUNT(*) n FROM ${t}`).get() as { n: number }).n

describe('bootstrapClean', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('создаёт администратора и базовые настройки, без курсов и учеников', () => {
    vi.stubEnv('ADMIN_EMAIL', ' Owner@School.RU ')
    vi.stubEnv('ADMIN_PASSWORD', 'Owner2026pass')
    const d = fresh()
    bootstrapClean(d)
    const u = d.prepare('SELECT email, role, password_hash FROM users').all() as { email: string; role: string; password_hash: string }[]
    expect(u).toHaveLength(1)
    expect(u[0].email).toBe('owner@school.ru')
    expect(u[0].role).toBe('admin')
    expect(verifyPassword('Owner2026pass', u[0].password_hash)).toBe(true)
    expect(count(d, 'courses')).toBe(0)
    expect(count(d, 'orders')).toBe(0)
    expect(count(d, 'reviews')).toBe(0)
    for (const t of ['notes', 'questions', 'broadcasts']) expect(count(d, t)).toBe(0)
    const s = Object.fromEntries((d.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]).map((r) => [r.key, r.value]))
    expect(s.school_name).toBe('Онлайн-школа')
    expect(s.school_email).toBe('owner@school.ru')
    expect(s.legal_inn ?? '').toBe('')
  })

  it('без ADMIN_EMAIL или с коротким паролем никого не создаёт', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubEnv('ADMIN_EMAIL', 'owner@school.ru')
    vi.stubEnv('ADMIN_PASSWORD', 'short')
    const d = fresh()
    bootstrapClean(d)
    expect(count(d, 'users')).toBe(0)
  })

  it('повторный запуск ничего не меняет', () => {
    vi.stubEnv('ADMIN_EMAIL', 'owner@school.ru')
    vi.stubEnv('ADMIN_PASSWORD', 'Owner2026pass')
    const d = fresh()
    bootstrapClean(d)
    vi.stubEnv('ADMIN_EMAIL', 'other@school.ru')
    bootstrapClean(d)
    expect(count(d, 'users')).toBe(1)
  })
})
