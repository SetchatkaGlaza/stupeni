// Фоновые задачи внутри процесса Next: раз в 10 минут (новые уроки, напоминания).
// Отключается CRON_INTERNAL=0 — например, если запускаете /api/cron внешним планировщиком.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.CRON_INTERNAL === '0' || process.env.VITEST) return
  const g = globalThis as { __stupeniCron?: boolean }
  if (g.__stupeniCron) return
  g.__stupeniCron = true
  const { runScheduled } = await import('./lib/cron')
  const tick = () =>
    runScheduled()
      .then((s) => (s.opened || s.reminded || s.expiring) && console.log('[cron]', s))
      .catch((e) => console.error('[cron] failed', e))
  setTimeout(tick, 30_000)
  setInterval(tick, 10 * 60_000).unref()
}
