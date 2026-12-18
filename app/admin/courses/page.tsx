import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { createCourseAction } from '@/app/actions/admin'
import { TitleSlug } from '@/components/admin-client'
import { ActionForm, Submit } from '@/components/client'
import { Icon } from '@/components/icons'
import { PageHead } from '@/components/ui'
import { dashboard } from '@/lib/admin'
import { MODES, pl, rub } from '@/lib/format'
import { authors, catalog } from '@/lib/school'
import { requireAdmin } from '@/lib/session'

export const metadata: Metadata = { title: 'Курсы' }

export default async function Courses({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  await requireAdmin()
  const sp = await searchParams
  const list = catalog({ includeHidden: true })
  const stats = new Map(dashboard(30).courses.map((c) => [c.id, c]))

  return (
    <div className="stack-lg">
      <PageHead title="Курсы" sub="Программа, тарифы, описание для сайта и аналитика по каждому курсу" />
      {sp.deleted && (
        <div className="alert alert-ok" role="status">
          <Icon name="checkCircle" /> <span>Курс удалён</span>
        </div>
      )}
      <div className="course-grid">
        {list.map((c) => {
          const s = stats.get(c.id)
          return (
            <article key={c.id} className="card card-hover rowlink-wrap stack-sm" style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ position: 'relative', aspectRatio: '16 / 9', background: c.color }}>
                {c.cover && <Image src={c.cover} alt="" fill sizes="(max-width: 640px) 100vw, 400px" style={{ objectFit: 'cover' }} />}
                <span className={`badge ${c.published ? 'badge-ok' : 'badge-dark'}`} style={{ position: 'absolute', top: 12, left: 12 }}>
                  {c.published ? 'Опубликован' : 'Черновик'}
                </span>
              </div>
              <div className="stack-sm" style={{ padding: '6px 18px 18px' }}>
                <Link href={`/admin/courses/${c.id}`} className="rowlink">
                  <h3 className="h3">{c.title}</h3>
                </Link>
                <span className="xs muted">
                  {pl(c.lessons, 'урок', 'урока', 'уроков')} · {MODES[c.access_mode] ?? c.access_mode}
                </span>
                {s && (
                  <span className="small row wrap-row" style={{ gap: 12 }}>
                    <span className="row" style={{ gap: 6 }}>
                      <Icon name="users" className="ico-sm faint" /> {s.students}
                    </span>
                    <span className="row" style={{ gap: 6 }}>
                      <Icon name="wallet" className="ico-sm faint" /> {rub(s.revenue_period)} за 30 дней
                    </span>
                  </span>
                )}
              </div>
            </article>
          )
        })}
      </div>

      <section className="card stack" style={{ maxWidth: 720 }}>
        <h2 className="h3">Новый курс</h2>
        <p className="small muted">Создадим черновик с первым модулем и базовым тарифом. Опубликовать можно после того, как добавите уроки.</p>
        <ActionForm action={createCourseAction} className="stack">
          <TitleSlug />
          <div className="field">
            <label htmlFor="c-author">Автор</label>
            <select id="c-author" name="author" className="select" defaultValue="">
              <option value="">Без автора</option>
              {authors().map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Submit>
              <Icon name="plus" /> Создать черновик
            </Submit>
          </div>
        </ActionForm>
      </section>
    </div>
  )
}
