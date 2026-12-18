import { isStaff } from '@/lib/auth'
import { db } from '@/lib/db'
import { currentUser } from '@/lib/session'
import { isImage, streamFile, uploadById, uploadPath } from '@/lib/uploads'

export const runtime = 'nodejs'

// Загруженные файлы. Обложки курсов публичны; файлы заданий видят автор задания и сотрудники.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id
  const up = uploadById(id)
  if (!up) return new Response('Файл не найден', { status: 404 })
  const ref = `/api/files/${id}`
  const isPublic = !!db.prepare('SELECT 1 FROM courses WHERE cover = ? UNION SELECT 1 FROM authors WHERE photo = ?').get(ref, ref)
  if (!isPublic) {
    const u = await currentUser()
    if (!u) return new Response('Войдите в аккаунт', { status: 401 })
    const allowed =
      isStaff(u) ||
      up.user_id === u.id ||
      !!db.prepare('SELECT 1 FROM hw_messages m JOIN homeworks h ON h.id = m.homework_id WHERE h.user_id = ? AND m.files LIKE ?').get(u.id, `%"${id}"%`)
    if (!allowed) return new Response('Нет доступа', { status: 403 })
  }
  const download = new URL(req.url).searchParams.has('download') || !(isImage(up.name) || /\.pdf$/i.test(up.name))
  return streamFile(uploadPath(up), req, { type: up.mime, cache: isPublic ? 'public, max-age=86400' : 'private, max-age=3600', download: download ? up.name : undefined })
}
