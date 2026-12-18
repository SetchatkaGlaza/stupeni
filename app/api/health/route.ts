import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

export function GET() {
  const ok = (db.prepare('SELECT 1 ok').get() as { ok: number }).ok === 1
  return Response.json({ ok, time: new Date().toISOString() }, { status: ok ? 200 : 500 })
}
