import { notesMarkdown } from '@/lib/community'
import { currentUser } from '@/lib/session'

export const runtime = 'nodejs'

// Конспект ученика в Markdown: открывается в любом редакторе, Obsidian, Notion.
export async function GET() {
  const u = await currentUser()
  if (!u) return new Response('Войдите, чтобы скачать заметки', { status: 401 })
  const md = notesMarkdown(u.id, u.name)
  const name = `konspekt-${new Date().toISOString().slice(0, 10)}.md`
  return new Response(md, { headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' } })
}
