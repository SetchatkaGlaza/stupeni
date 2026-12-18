// Секреты для входящих запросов: ключ планировщика и секрет вебхука Telegram. Установка вебхука.
import crypto from 'node:crypto'
import { tgCall, tgEnabled } from './telegram'

const safeEq = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))

/** /api/cron: заголовок X-Cron-Key или ?key=. Без CRON_KEY внешний вызов запрещён. */
export function cronAuthorized(req: Request): boolean {
  const key = process.env.CRON_KEY
  if (!key) return false
  const got = req.headers.get('x-cron-key') || new URL(req.url).searchParams.get('key') || ''
  return safeEq(got, key)
}

/** Секрет вебхука: TELEGRAM_WEBHOOK_SECRET или производный от токена бота. */
export function tgWebhookSecret(): string {
  if (process.env.TELEGRAM_WEBHOOK_SECRET) return process.env.TELEGRAM_WEBHOOK_SECRET
  return crypto.createHash('sha256').update(`stupeni:${process.env.TELEGRAM_BOT_TOKEN || ''}`).digest('hex').slice(0, 48)
}
export function tgWebhookAuthorized(req: Request): boolean {
  return tgEnabled() && safeEq(req.headers.get('x-telegram-bot-api-secret-token') || '', tgWebhookSecret())
}

export async function setTelegramWebhook(baseUrl: string) {
  if (!baseUrl.startsWith('https://')) throw new Error('Telegram принимает вебхук только по https. Укажите PUBLIC_URL сайта.')
  await tgCall('setWebhook', { url: `${baseUrl}/api/telegram/webhook`, secret_token: tgWebhookSecret(), allowed_updates: ['message'], drop_pending_updates: true }, 15_000)
}
export async function deleteTelegramWebhook() {
  await tgCall('deleteWebhook', {}, 15_000)
}
export async function telegramWebhookInfo(): Promise<{ url: string; pending_update_count: number; last_error_message?: string } | null> {
  if (!tgEnabled()) return null
  try {
    return await tgCall('getWebhookInfo', {}, 8_000)
  } catch {
    return null
  }
}
