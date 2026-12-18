import { ordersCsv } from '@/lib/admin'
import { isStaff } from '@/lib/auth'
import { currentUser } from '@/lib/session'

export const runtime = 'nodejs'

// Выгрузка заказов для бухгалтерии: CSV с разделителем «;» и BOM, открывается в Excel без настройки.
export async function GET(req: Request) {
  const u = await currentUser()
  if (!u || !isStaff(u) || u.role !== 'admin') return new Response('Нет доступа', { status: 403 })
  const sp = new URL(req.url).searchParams
  const csv = ordersCsv({ status: sp.get('status') ?? undefined, q: sp.get('q') ?? undefined, courseId: Number(sp.get('course')) || undefined })
  const name = `orders-${new Date().toISOString().slice(0, 10)}.csv`
  return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' } })
}
