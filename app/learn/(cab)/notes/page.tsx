import type { Metadata } from 'next'
import Link from 'next/link'
import { Icon } from '@/components/icons'
import { Empty, PageHead } from '@/components/ui'
import { allNotes, notesCount, timecode, type NoteFull } from '@/lib/community'
import { dateShort, pl } from '@/lib/format'
import { requireUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Мои заметки' }

/** Подсветка найденного фрагмента без dangerouslySetInnerHTML. */
function Mark({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>
  const low = text.toLowerCase()
  const n = q.toLowerCase()
  const out: React.ReactNode[] = []
  let i = 0
  for (let at = low.indexOf(n); at >= 0 && out.length < 40; at = low.indexOf(n, i)) {
    out.push(text.slice(i, at), <mark key={at}>{text.slice(at, at + n.length)}</mark>)
    i = at + n.length
  }
  out.push(text.slice(i))
  return <>{out}</>
}

export default async function Notes({ searchParams }: { searchParams: Promise<{ q?: string; course?: string }> }) {
  const u = await requireUser('/learn/notes')
  const sp = await searchParams
  const q = (sp.q ?? '').trim().slice(0, 80)
  const total = notesCount(u.id)
  const rows = allNotes(u.id, q)
  const courses = [...new Map(allNotes(u.id).map((r) => [r.course_slug, { slug: r.course_slug, title: r.course_title, color: r.course_color }])).values()]
  const cf = courses.some((c) => c.slug === sp.course) ? sp.course! : ''
  const list = cf ? rows.filter((r) => r.course_slug === cf) : rows

  // курс → урок → заметки, в порядке программы
  const groups: { slug: string; title: string; color: string; lessons: { id: number; title: string; notes: NoteFull[] }[] }[] = []
  for (const r of list) {
    let g = groups.find((x) => x.slug === r.course_slug)
    if (!g) groups.push((g = { slug: r.course_slug, title: r.course_title, color: r.course_color, lessons: [] }))
    let l = g.lessons.find((x) => x.id === r.lesson_id)
    if (!l) g.lessons.push((l = { id: r.lesson_id, title: r.lesson_title, notes: [] }))
    l.notes.push(r)
  }
  const qs = (o: Record<string, string>) => {
    const p = new URLSearchParams({ ...(q ? { q } : {}), ...(cf ? { course: cf } : {}), ...o })
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k)
    const s = p.toString()
    return s ? `/learn/notes?${s}` : '/learn/notes'
  }

  return (
    <div className="stack-lg">
      <PageHead
        title="Мои заметки"
        sub="Конспект по всем курсам: заметки из уроков с таймкодами видео. Видны только вам."
        actions={
          total > 0 && (
            <a href="/api/notes/export" className="btn btn-light btn-sm">
              <Icon name="download" className="ico-sm" /> Скачать конспект .md
            </a>
          )
        }
      />
      {total === 0 ? (
        <Empty icon="note" title="Заметок пока нет" action={<Link href="/learn" className="btn btn-accent">К урокам</Link>}>
          Пишите заметки прямо под видео урока. Нажмите N во время просмотра, и заметка запомнит момент: потом один клик вернёт к нему.
        </Empty>
      ) : (
        <>
          <div className="notes-tools">
            <form className="notes-search" action="/learn/notes">
              <Icon name="search" className="ico-sm" />
              <input name="q" className="input" defaultValue={q} placeholder="Поиск по заметкам и урокам" aria-label="Поиск по заметкам" />
              {cf && <input type="hidden" name="course" value={cf} />}
            </form>
            {courses.length > 1 && (
              <div className="chips" role="tablist" aria-label="Курс">
                <Link href={qs({ course: '' })} className={`chip${!cf ? ' on' : ''}`} role="tab" aria-selected={!cf}>
                  Все
                </Link>
                {courses.map((c) => (
                  <Link key={c.slug} href={qs({ course: c.slug })} className={`chip${cf === c.slug ? ' on' : ''}`} role="tab" aria-selected={cf === c.slug}>
                    <i className="chip-dot" style={{ background: c.color }} /> {c.title}
                  </Link>
                ))}
              </div>
            )}
          </div>
          <p className="small muted" style={{ marginTop: -8 }}>
            {q || cf ? `Найдено: ${pl(list.length, 'заметка', 'заметки', 'заметок')}` : pl(total, 'заметка', 'заметки', 'заметок')}
            {q && (
              <>
                {' '}
                · <Link href={qs({ q: '' })}>сбросить поиск</Link>
              </>
            )}
          </p>
          {list.length === 0 ? (
            <Empty icon="search" title="Ничего не нашлось">
              Попробуйте другое слово или сбросьте фильтр.
            </Empty>
          ) : (
            groups.map((g) => (
              <section key={g.slug} className="nb-course" style={{ ['--c' as string]: g.color }}>
                <h2>
                  <i /> {g.title}
                </h2>
                <div className="nb-lessons">
                  {g.lessons.map((l) => (
                    <article key={l.id} className="card nb-lesson">
                      <header>
                        <Link href={`/learn/${g.slug}/${l.id}#notes`} className="nb-title">
                          <Mark text={l.title} q={q} />
                        </Link>
                        <span className="xs muted">{pl(l.notes.length, 'заметка', 'заметки', 'заметок')}</span>
                      </header>
                      <ul>
                        {l.notes.map((n) => (
                          <li key={n.id}>
                            {n.video_pos != null ? (
                              <Link href={`/learn/${g.slug}/${l.id}?t=${n.video_pos}`} className="tc" title="Открыть урок на этом моменте">
                                <Icon name="play" className="ico-sm" /> {timecode(n.video_pos)}
                              </Link>
                            ) : (
                              <span className="tc tc-none">
                                <Icon name="note" className="ico-sm" />
                              </span>
                            )}
                            <p>
                              <Mark text={n.body} q={q} />
                            </p>
                            <time className="xs muted">{dateShort(n.updated_at)}</time>
                          </li>
                        ))}
                      </ul>
                    </article>
                  ))}
                </div>
              </section>
            ))
          )}
        </>
      )}
    </div>
  )
}
