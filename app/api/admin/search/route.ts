import { isStaff } from '@/lib/auth'
import { adminSearch } from '@/lib/community'
import { currentUser } from '@/lib/session'

export const runtime = 'nodejs'

// Поиск для командной палитры (Ctrl+K): ученики, заказы, курсы, уроки, сертификаты.
export async function GET(req: Request) {
  const u = await currentUser()
  if (!u || !isStaff(u)) return Response.json({ hits: [] }, { status: 403 })
  const q = (new URL(req.url).searchParams.get('q') ?? '').slice(0, 80)
  return Response.json({ hits: adminSearch(q, u.role === 'admin') }, { headers: { 'Cache-Control': 'no-store' } })
}
