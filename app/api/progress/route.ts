import { lessonGuard } from '@/lib/guard'
import { saveVideoProgress } from '@/lib/school'
import { currentUser } from '@/lib/session'
import { isStaff } from '@/lib/auth'

export const runtime = 'nodejs'

// Позиция и процент просмотра видео. Урок только с видео засчитывается при 95%.
export async function POST(req: Request) {
  const u = await currentUser()
  let body: { lesson?: number; pos?: number; pct?: number }
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: 'Некорректный запрос' }, { status: 400 })
  }
  const g = lessonGuard(u, Number(body.lesson))
  if (!g.ok) return Response.json({ error: g.error }, { status: g.status })
  if (isStaff(u)) return Response.json({ ok: true, completed: false })
  const pos = Number(body.pos) || 0
  const pct = Number(body.pct) || 0
  const r = saveVideoProgress(u!.id, g.lesson, pos, pct)
  return Response.json({ ok: true, ...r })
}
