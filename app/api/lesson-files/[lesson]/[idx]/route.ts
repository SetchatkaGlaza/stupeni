import { lessonGuard } from '@/lib/guard'
import { currentUser } from '@/lib/session'
import { assetPath, mimeFor, streamFile, uploadById, uploadPath } from '@/lib/uploads'

export const runtime = 'nodejs'

// Материалы урока (PDF, шаблоны): только для открытого урока.
export async function GET(req: Request, { params }: { params: Promise<{ lesson: string; idx: string }> }) {
  const p = await params
  const g = lessonGuard(await currentUser(), Number(p.lesson))
  if (!g.ok) return new Response(g.error, { status: g.status })
  const a = g.lesson.attachments[Number(p.idx)]
  if (!a) return new Response('Файл не найден', { status: 404 })
  let file: string | null = null
  if (a.url.startsWith('/files/')) file = assetPath('lesson-files', a.url.slice('/files/'.length))
  else if (a.url.startsWith('upload:')) {
    const up = uploadById(a.url.slice('upload:'.length))
    file = up ? uploadPath(up) : null
  }
  if (!file) return new Response('Файл не найден', { status: 404 })
  const pdf = /\.pdf$/i.test(a.name)
  // PDF открываем в браузере, остальное скачиваем с исходным именем
  return streamFile(file, req, { type: mimeFor(a.name), download: pdf ? undefined : a.name })
}
