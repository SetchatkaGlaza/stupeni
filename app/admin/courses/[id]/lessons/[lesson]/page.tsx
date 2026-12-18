import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { deleteLessonAction, saveLessonAction } from '@/app/actions/admin'
import { LessonEditor } from '@/components/admin-client'
import { ConfirmButton } from '@/components/client'
import { Icon } from '@/components/icons'
import { PageHead } from '@/components/ui'
import { db } from '@/lib/db'
import { courseById, flatLessons, lessonById, program } from '@/lib/school'
import { requireAdmin } from '@/lib/session'
import { uploadById } from '@/lib/uploads'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Редактор урока' }

export default async function LessonEditPage({ params, searchParams }: { params: Promise<{ id: string; lesson: string }>; searchParams: Promise<{ created?: string }> }) {
  await requireAdmin()
  const p = await params
  const sp = await searchParams
  const l = lessonById(Number(p.lesson))
  if (!l || l.course_id !== Number(p.id)) notFound()
  const c = courseById(l.course_id)!
  const mods = program(c.id)
  const flat = flatLessons(c.id)
  const idx = flat.findIndex((x) => x.id === l.id)
  const prev = flat[idx - 1]
  const next = flat[idx + 1]
  const videoName = l.video_url?.startsWith('upload:') ? (uploadById(l.video_url.slice(7))?.name ?? 'файл') : l.video_url?.startsWith('/video/') ? l.video_url.slice(7) : null
  const stats = db.prepare('SELECT COUNT(*) done FROM progress WHERE lesson_id = ? AND completed_at IS NOT NULL').get(l.id) as { done: number }
  const hwCount = (db.prepare('SELECT COUNT(*) n FROM homeworks WHERE lesson_id = ?').get(l.id) as { n: number }).n

  return (
    <div className="stack-lg" style={{ maxWidth: 960 }}>
      <PageHead
        back={{ href: `/admin/courses/${c.id}`, label: c.title }}
        title={l.title}
        sub={`Урок ${idx + 1} из ${flat.length} · прошли ${stats.done}${hwCount ? ` · заданий сдано: ${hwCount}` : ''}`}
        actions={
          <>
            {prev && (
              <Link href={`/admin/courses/${c.id}/lessons/${prev.id}`} className="btn btn-light btn-sm" title={prev.title}>
                <Icon name="arrowLeft" className="ico-sm" /> Предыдущий
              </Link>
            )}
            {next && (
              <Link href={`/admin/courses/${c.id}/lessons/${next.id}`} className="btn btn-light btn-sm" title={next.title}>
                Следующий <Icon name="arrowRight" className="ico-sm" />
              </Link>
            )}
          </>
        }
      />
      {sp.created && (
        <div className="alert alert-ok" role="status">
          <Icon name="checkCircle" />
          <span>Урок создан. Добавьте видео, текст и, если нужно, тест или домашнее задание.</span>
        </div>
      )}
      <LessonEditor
        action={saveLessonAction}
        mode={c.access_mode}
        modules={mods.map((m) => ({ id: m.id, title: m.title }))}
        previewHref={`/learn/${c.slug}/${l.id}`}
        lesson={{ ...l, video_name: videoName }}
      />
      <section className="card stack" style={{ borderColor: 'var(--err-soft)' }}>
        <h2 className="h3">Удаление урока</h2>
        <p className="small muted">{hwCount ? 'По уроку есть сданные задания, поэтому удалить его нельзя. Урок можно переименовать или перенести в другой модуль.' : 'Прогресс учеников по этому уроку тоже удалится.'}</p>
        {!hwCount && (
          <div>
            <ConfirmButton action={deleteLessonAction} fields={{ id: l.id, back: 1 }} confirm={`Удалить урок «${l.title}»?`} className="btn btn-danger btn-sm">
              Удалить урок
            </ConfirmButton>
          </div>
        )}
      </section>
    </div>
  )
}
