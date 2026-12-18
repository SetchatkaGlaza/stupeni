import { handleYookassaNotification } from '@/lib/orders'

export const runtime = 'nodejs'

// HTTP-уведомления ЮKassa (payment.succeeded / payment.canceled).
// Статус всегда перепроверяется запросом к API, поэтому подделка тела ничего не даёт.
export async function POST(req: Request) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return new Response('bad request', { status: 400 })
  }
  try {
    await handleYookassaNotification(body)
  } catch (e) {
    console.error('[yookassa] notification', e)
    return new Response('retry', { status: 500 })
  }
  return new Response('ok')
}
