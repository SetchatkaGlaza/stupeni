// Общий формат ответа серверных действий для форм (useActionState).
import { AuthError } from './auth'
import { SchoolError } from './school'
import { UploadError } from './uploads'

export type ActionState = { error?: string; ok?: string; at?: number; data?: Record<string, unknown> } | null

export const fail = (error: string): ActionState => ({ error, at: Date.now() })
export const done = (ok: string, data?: Record<string, unknown>): ActionState => ({ ok, data, at: Date.now() })

/** Значение поля формы строкой, без пробелов по краям. */
export const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
export const int = (fd: FormData, k: string) => {
  const n = Number(String(fd.get(k) ?? '').replace(/\s/g, ''))
  return Number.isFinite(n) ? Math.trunc(n) : 0
}
export const bool = (fd: FormData, k: string) => fd.get(k) === 'on' || fd.get(k) === '1' || fd.get(k) === 'true'

/** Ошибки предметной области показываем пользователю, остальное логируем и прячем. */
export function errMessage(e: unknown): string {
  if (e && typeof e === 'object' && 'digest' in e && String((e as { digest: string }).digest).startsWith('NEXT_')) throw e
  if (e instanceof SchoolError || e instanceof AuthError || e instanceof UploadError) return e.message
  console.error(e)
  return 'Что-то пошло не так. Попробуйте ещё раз.'
}
