// Telegram-бот в режиме long polling: удобно для локальной разработки и для хостинга без HTTPS.
// На сервере с доменом лучше вебхук: POST /api/telegram/webhook (см. README).
// Запуск: npm run bot (нужны TELEGRAM_BOT_TOKEN и TELEGRAM_BOT_USERNAME в .env или окружении).
import fs from 'node:fs'

if (fs.existsSync('.env')) process.loadEnvFile('.env')

interface Update {
  update_id: number
  message?: { chat: { id: number; type: string }; from?: { username?: string; first_name?: string }; text?: string }
}

async function main() {
  const { tgCall, tgEnabled, handleUpdate } = await import('../lib/telegram')
  if (!tgEnabled()) {
    console.error('TELEGRAM_BOT_TOKEN не задан. Создайте бота у @BotFather и добавьте токен в .env')
    process.exit(1)
  }
  const me = await tgCall<{ username: string }>('getMe')
  // polling и вебхук не работают одновременно: снимаем вебхук, если он был
  await tgCall('deleteWebhook', { drop_pending_updates: false })
  await tgCall('setMyCommands', {
    commands: [
      { command: 'progress', description: 'Прогресс по курсам' },
      { command: 'stop', description: 'Отключить уведомления' },
      { command: 'help', description: 'Что умеет бот' },
    ],
  })
  console.log(`Бот @${me.username} запущен (polling). Ctrl+C для остановки.`)

  let offset = 0
  let stopping = false
  const stop = () => {
    stopping = true
    console.log('\nОстанавливаю бота...')
    // последний getUpdates (до 30 с) тихо завершится, процесс выйдет сам
    setTimeout(() => process.exit(0), 1500).unref()
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)

  let backoff = 1000
  while (!stopping) {
    try {
      const updates = await tgCall<Update[]>('getUpdates', { offset, timeout: 30, allowed_updates: ['message'] }, 40_000)
      backoff = 1000
      for (const u of updates) {
        offset = u.update_id + 1
        try {
          const reply = await handleUpdate(u)
          if (reply) console.log(`[${new Date().toLocaleTimeString('ru-RU')}] ${u.message?.from?.username ?? u.message?.chat.id}: ${u.message?.text}`)
        } catch (e) {
          console.error('Ошибка обработки сообщения', e)
        }
      }
    } catch (e) {
      if (stopping) break
      console.error(`Нет связи с Telegram (${(e as Error).message}), повтор через ${backoff / 1000} с`)
      await new Promise((r) => setTimeout(r, backoff))
      backoff = Math.min(backoff * 2, 30_000)
    }
  }
}

void main()
