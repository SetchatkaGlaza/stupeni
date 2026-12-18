// Файлы: домашние задания учеников, видео и материалы уроков, обложки. Хранятся в DATA_DIR/uploads,
// отдаются только через API с проверкой доступа и поддержкой Range (перемотка видео).
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { DATA_DIR, db } from './db'

export const MAX_UPLOAD = 20 * 1024 * 1024
export const MAX_STAFF_UPLOAD = 300 * 1024 * 1024
export const ASSETS_DIR = path.join(process.cwd(), 'assets')

const MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic',
  pdf: 'application/pdf', zip: 'application/zip', txt: 'text/plain; charset=utf-8', csv: 'text/csv; charset=utf-8',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', fig: 'application/octet-stream',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mp3: 'audio/mpeg', m4a: 'audio/mp4',
}
const BLOCKED = /\.(exe|bat|cmd|com|scr|msi|js|mjs|sh|ps1|vbs|jar|html?|svg|php)$/i

export const extOf = (name: string) => (name.split('.').pop() || '').toLowerCase()
export const mimeFor = (name: string) => MIME[extOf(name)] ?? 'application/octet-stream'
export const isImage = (name: string) => /\.(jpe?g|png|webp|gif)$/i.test(name)

export function humanSize(n: number): string {
  if (n < 1024) return `${n} Б`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} КБ`
  return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0).replace('.', ',')} МБ`
}

export interface UploadRow {
  id: string
  user_id: number | null
  name: string
  mime: string
  size: number
  path: string
  created_at: string
}

export class UploadError extends Error {}

export function saveUpload(userId: number, name: string, buf: Buffer, max = MAX_UPLOAD): { id: string; name: string; size: number } {
  const clean = path.basename(name).replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '_').slice(-120) || 'file'
  if (!buf.length) throw new UploadError('Файл пустой')
  if (buf.length > max) throw new UploadError(`Файл больше ${Math.round(max / 1024 / 1024)} МБ`)
  if (BLOCKED.test(clean)) throw new UploadError('Такой тип файла загружать нельзя')
  const id = crypto.randomBytes(12).toString('hex')
  const rel = path.join(/*turbopackIgnore: true*/ id.slice(0, 2), `${id}.${extOf(clean) || 'bin'}`)
  const full = path.join(/*turbopackIgnore: true*/ DATA_DIR, 'uploads', rel)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, buf)
  db.prepare('INSERT INTO uploads (id, user_id, name, mime, size, path) VALUES (?, ?, ?, ?, ?, ?)').run(id, userId, clean, mimeFor(clean), buf.length, rel)
  return { id, name: clean, size: buf.length }
}

export function uploadById(id: string): UploadRow | null {
  if (!/^[0-9a-f]{24}$/.test(id)) return null
  return (db.prepare('SELECT * FROM uploads WHERE id = ?').get(id) as UploadRow) ?? null
}
export const uploadPath = (u: UploadRow) => path.join(/*turbopackIgnore: true*/ DATA_DIR, 'uploads', u.path)

/** Путь к файлу из assets/ (демо-видео и материалы) без выхода за пределы папки. */
export function assetPath(sub: 'video' | 'lesson-files', name: string): string | null {
  const dir = path.join(ASSETS_DIR, sub)
  const full = path.resolve(/*turbopackIgnore: true*/ dir, path.basename(name))
  return full.startsWith(dir) && fs.existsSync(full) ? full : null
}

/** Отдать файл с поддержкой Range. */
export function streamFile(file: string, req: Request, o: { type?: string; cache?: string; download?: string } = {}): Response {
  let stat: fs.Stats
  try {
    stat = fs.statSync(file)
  } catch {
    return new Response('Файл не найден', { status: 404 })
  }
  const headers: Record<string, string> = {
    'Content-Type': o.type ?? mimeFor(file),
    'Accept-Ranges': 'bytes',
    'Cache-Control': o.cache ?? 'private, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  }
  if (o.download) headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(o.download)}`
  const range = req.headers.get('range')
  const m = range && /^bytes=(\d*)-(\d*)$/.exec(range)
  if (m) {
    let start = m[1] ? Number(m[1]) : stat.size - Number(m[2])
    let end = m[1] && m[2] ? Number(m[2]) : stat.size - 1
    if (!m[1]) end = stat.size - 1
    start = Math.max(0, start)
    end = Math.min(end, stat.size - 1)
    if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${stat.size}` } })
    headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`
    headers['Content-Length'] = String(end - start + 1)
    return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })) as ReadableStream, { status: 206, headers })
  }
  headers['Content-Length'] = String(stat.size)
  return new Response(Readable.toWeb(fs.createReadStream(file)) as ReadableStream, { status: 200, headers })
}
