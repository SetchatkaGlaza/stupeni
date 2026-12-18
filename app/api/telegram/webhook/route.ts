import { tgWebhookAuthorized } from '@/lib/hooks'
import { handleUpdate } from '@/lib/telegram'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  if (!tgWebhookAuthorized(req)) return new Response('forbidden', { status: 403 })
  try {
    await handleUpdate(await req.json())
  } catch (e) {
    console.error('[tg] update failed', e)
  }
  return new Response('ok')
}
