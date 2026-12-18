// Telegram-бот: отправка сообщений, привязка аккаунта по одноразовой ссылке, команды /start, /progress, /help.
// Работает через вебхук (/api/telegram/webhook) или polling (npm run bot) для локальной разработки.
import { createToken, useToken, userById } from './auth'
import { db } from './db'

const token = () => process.env.TELEGRAM_BOT_TOKEN || ''
export const tgEnabled = () => !!token()
export const botUsername = () => (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '')

export async function tgCall<T = unknown>(method: string, params: Record<string, unknown> = {}, timeoutMs = 45_000): Promise<T> {
  if (!token()) throw new Error('TELEGRAM_BOT_TOKEN не задан')
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const r = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(params),
      signal: ctrl.signal,
    })
    const j = (await r.json()) as { ok: boolean; result: T; description?: string }
    if (!j.ok) throw new Error(j.description || `Telegram ${method}: ошибка`)
    return j.result
  } finally {
    clearTimeout(t)
  }
}

const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export async function sendTg(chatId: string, text: string, button?: { text: string; url: string }) {
  const params: Record<string, unknown> = { chat_id: chatId, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }
  // Telegram не принимает кнопки со ссылкой на localhost/http, поэтому кнопку добавляем только для https
  if (button && button.url.startsWith('https://')) params.reply_markup = { inline_keyboard: [[button]] }
  return tgCall('sendMessage', params, 10_000)
}

export function tgLinkUrl(userId: number): string | null {
  if (!botUsername()) return null
  return `https://t.me/${botUsername()}?start=${createToken(userId, 'tg_link', 24)}`
}

export function unlinkTg(userId: number) {
  db.prepare('UPDATE users SET tg_chat_id = NULL, tg_username = NULL WHERE id = ?').run(userId)
}

interface TgUpdate {
  message?: { chat: { id: number; type: string }; from?: { username?: string; first_name?: string }; text?: string }
}

function progressText(userId: number): string {
  const rows = db
    .prepare(
      `SELECT c.title,
        (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) total,
        (SELECT COUNT(*) FROM progress p JOIN lessons l ON l.id = p.lesson_id WHERE l.course_id = c.id AND p.user_id = e.user_id AND p.completed_at IS NOT NULL) done
       FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.user_id = ? AND e.status = 'active' ORDER BY e.started_at DESC`,
    )
    .all(userId) as { title: string; total: number; done: number }[]
  if (!rows.length) return 'У вас пока нет курсов. Каталог: на сайте школы.'
  return '<b>Ваш прогресс</b>\n\n' + rows.map((r) => `${escHtml(r.title)}: ${r.done} из ${r.total} (${r.total ? Math.round((r.done / r.total) * 100) : 0}%)`).join('\n')
}

/** Обработка входящего обновления. Возвращает текст ответа (удобно для тестов). */
export async function handleUpdate(u: TgUpdate): Promise<string | null> {
  const m = u.message
  if (!m?.text || m.chat.type !== 'private') return null
  const chatId = String(m.chat.id)
  const [cmd, arg] = m.text.trim().split(/\s+/, 2)
  let reply: string
  const linked = db.prepare('SELECT id, name FROM users WHERE tg_chat_id = ?').get(chatId) as { id: number; name: string } | undefined
  if (cmd === '/start' && arg) {
    const uid = useToken(arg, 'tg_link')
    if (!uid) reply = 'Ссылка устарела. Откройте профиль на сайте и нажмите «Подключить Telegram» ещё раз.'
    else {
      db.prepare('UPDATE users SET tg_chat_id = NULL WHERE tg_chat_id = ?').run(chatId)
      db.prepare('UPDATE users SET tg_chat_id = ?, tg_username = ?, notify_tg = 1 WHERE id = ?').run(chatId, m.from?.username ?? null, uid)
      const user = userById(uid)!
      reply = `Готово, ${escHtml(user.name.split(' ')[0]!)}! Аккаунт подключён.\n\nСюда будут приходить ответы куратора, новые уроки и напоминания.\n\n/progress: ваш прогресс по курсам`
    }
  } else if (cmd === '/progress') {
    reply = linked ? progressText(linked.id) : 'Аккаунт не подключён. Откройте профиль на сайте школы и нажмите «Подключить Telegram».'
  } else if (cmd === '/stop') {
    if (linked) db.prepare('UPDATE users SET notify_tg = 0 WHERE id = ?').run(linked.id)
    reply = 'Уведомления отключены. Включить снова можно в профиле на сайте.'
  } else {
    reply = linked
      ? `Здравствуйте, ${escHtml(linked.name.split(' ')[0]!)}!\n\n/progress: прогресс по курсам\n/stop: отключить уведомления`
      : 'Это бот онлайн-школы «Ступени». Чтобы получать уведомления, подключите аккаунт в профиле на сайте.'
  }
  if (tgEnabled()) await sendTg(chatId, reply).catch((e) => console.error('[tg] reply failed', e))
  return reply
}
