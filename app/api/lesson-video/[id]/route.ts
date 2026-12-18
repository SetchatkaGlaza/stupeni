import { lessonGuard } from '@/lib/guard'
import { currentUser } from '@/lib/session'
import { assetPath, streamFile, uploadById, uploadPath } from '@/lib/uploads'

export const runtime = 'nodejs'

// Видео урока: только тем, у кого урок открыт. Поддерживает Range (перемотка).
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = lessonGuard(await currentUser(), Number((await params).id))
  if (!g.ok) return new Response(g.error, { status: g.status })
  const url = g.lesson.video_url ?? ''
  let file: string | null = null
  if (url.startsWith('/video/')) file = assetPath('video', url.slice('/video/'.length))
  else if (url.startsWith('upload:')) {
    const up = uploadById(url.slice('upload:'.length))
    file = up ? uploadPath(up) : null
  }
  if (!file) return new Response('Видео не найдено', { status: 404 })
  return streamFile(file, req, { type: 'video/mp4', cache: 'private, max-age=86400' })
}
