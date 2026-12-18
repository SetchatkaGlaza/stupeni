import { runScheduled } from '@/lib/cron'
import { cronAuthorized } from '@/lib/hooks'

export const runtime = 'nodejs'

// Внешний планировщик: GET /api/cron с заголовком X-Cron-Key (или ?key=). Раз в 10–15 минут.
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return Response.json({ error: 'forbidden' }, { status: 403 })
  return Response.json({ ok: true, ...(await runScheduled()) })
}
export const POST = GET
