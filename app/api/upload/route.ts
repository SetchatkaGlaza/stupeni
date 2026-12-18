import { isStaff } from '@/lib/auth'
import { currentUser } from '@/lib/session'
import { MAX_STAFF_UPLOAD, MAX_UPLOAD, UploadError, saveUpload } from '@/lib/uploads'

export const runtime = 'nodejs'

// Загрузка файла: домашние задания учеников (до 20 МБ) и материалы сотрудников (видео, обложки, до 300 МБ).
export async function POST(req: Request) {
  const u = await currentUser()
  if (!u) return Response.json({ error: 'Войдите в аккаунт' }, { status: 401 })
  const purpose = new URL(req.url).searchParams.get('purpose') === 'staff' ? 'staff' : 'hw'
  if (purpose === 'staff' && !isStaff(u)) return Response.json({ error: 'Нет прав' }, { status: 403 })
  const max = purpose === 'staff' ? MAX_STAFF_UPLOAD : MAX_UPLOAD
  const len = Number(req.headers.get('content-length') || 0)
  if (len > max + 1024 * 64) return Response.json({ error: `Файл больше ${Math.round(max / 1024 / 1024)} МБ` }, { status: 413 })
  let fd: FormData
  try {
    fd = await req.formData()
  } catch {
    return Response.json({ error: 'Не удалось прочитать файл' }, { status: 400 })
  }
  const file = fd.get('file')
  if (!(file instanceof File)) return Response.json({ error: 'Файл не передан' }, { status: 400 })
  try {
    const saved = saveUpload(u.id, file.name, Buffer.from(await file.arrayBuffer()), max)
    return Response.json(saved)
  } catch (e) {
    if (e instanceof UploadError) return Response.json({ error: e.message }, { status: 400 })
    console.error('[upload]', e)
    return Response.json({ error: 'Не удалось сохранить файл' }, { status: 500 })
  }
}
