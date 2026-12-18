import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { reviewAction } from '@/app/actions/admin'
import { ReviewBox } from '@/components/admin-client'
import { HwThread } from '@/components/HwThread'
import { Icon } from '@/components/icons'
import { Avatar, HwBadge, PageHead, Progress } from '@/components/ui'
import { homeworkDetail, nextInQueue, queueCount, studentHomeworks } from '@/lib/admin'
import { ago, dateRu } from '@/lib/format'
import { renderMarkdown } from '@/lib/markdown'
import { courseById, homeworkThread, progressFor } from '@/lib/school'
import { requireStaff } from '@/lib/session'

export const metadata: Metadata = { title: 'Задание' }

export default async function HomeworkReview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  await requireStaff()
  const id = Number((await params).id)
  const sp = await searchParams
  const hw = homeworkDetail(id)
  if (!hw) notFound()
  const thread = homeworkThread(hw.id)
  const course = courseById(hw.course_id)!
  const pr = progressFor(hw.user_id, course)
  const next = nextInQueue(hw.id)
  const left = queueCount() - (hw.status === 'submitted' ? 1 : 0)
  const others = studentHomeworks(hw.user_id).filter((h) => h.id !== hw.id).slice(0, 5)

  return (
    <div className="stack-lg">
      <PageHead
        back={{ href: '/admin/homework', label: 'Очередь проверки' }}
        title={hw.lesson}
        sub={
          <span className="row wrap-row" style={{ gap: 8 }}>
            {hw.course} <HwBadge status={hw.status} />
            {hw.is_stop ? <span className="badge badge-line">стоп-урок: без принятия дальше не пустит</span> : null}
          </span>
        }
        actions={
          next ? (
            <Link href={`/admin/homework/${next}`} className="btn btn-light btn-sm">
              Следующее <Icon name="arrowRight" className="ico-sm" />
            </Link>
          ) : null
        }
      />
      {sp.done && (
        <div className="alert alert-ok" role="status">
          <Icon name="checkCircle" />
          <span>
            Предыдущее задание {sp.done === 'accepted' ? 'принято' : 'отправлено на доработку'}. В очереди ещё {left}.
          </span>
        </div>
      )}

      <div className="split">
        <div className="stack-lg" style={{ minWidth: 0 }}>
          <section className="card stack">
            <h2 className="h3">Задание урока</h2>
            <div className="prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(hw.hw_task) }} />
            <Link href={`/learn/${hw.slug}/${hw.lesson_id}`} className="btn-link small" target="_blank" style={{ alignSelf: 'flex-start', display: 'inline-flex', gap: 6 }}>
              Открыть урок целиком <Icon name="external" className="ico-sm" />
            </Link>
          </section>

          <section className="card stack">
            <div className="between">
              <h2 className="h3">Переписка</h2>
              <span className="xs muted">
                {hw.attempts > 1 ? `попытка ${hw.attempts} · ` : ''}сдано {ago(hw.created_at)}
              </span>
            </div>
            <HwThread thread={thread} viewer="staff" />
          </section>

          <section className="card stack" id="review">
            <h2 className="h3">{hw.status === 'submitted' ? 'Ваш ответ' : 'Написать ученику'}</h2>
            {hw.status === 'revision' && (
              <div className="alert">
                <Icon name="info" />
                <span>Задание на доработке: ждём исправленную версию от ученика. Можно принять его и сейчас, если исправления не нужны.</span>
              </div>
            )}
            <ReviewBox action={reviewAction} hwId={hw.id} hasNext={!!next} status={hw.status} />
          </section>
        </div>

        <aside className="stack" style={{ position: 'sticky', top: 84 }}>
          <section className="card stack">
            <div className="row">
              <Avatar name={hw.name} />
              <div style={{ minWidth: 0 }}>
                <b className="ellipsis" style={{ display: 'block' }}>
                  {hw.name}
                </b>
                <span className="xs muted ellipsis" style={{ display: 'block' }}>
                  {hw.email}
                </span>
              </div>
            </div>
            <dl className="kv">
              <dt>Тариф</dt>
              <dd>{hw.tariff ?? '—'}</dd>
              <dt>Прогресс</dt>
              <dd>
                {pr.completed.size} из {pr.lessons.length}
              </dd>
              <dt>Учится с</dt>
              <dd>{dateRu(pr.enrollment?.started_at)}</dd>
            </dl>
            <Progress value={pr.pct} small />
            <Link href={`/admin/students/${hw.user_id}`} className="btn btn-light btn-sm">
              Карточка ученика
            </Link>
          </section>
          {others.length > 0 && (
            <section className="card stack-sm">
              <h3 className="h3" style={{ fontSize: 16 }}>
                Другие задания ученика
              </h3>
              {others.map((o) => (
                <Link key={o.id} href={`/admin/homework/${o.id}`} className="between small" style={{ padding: '6px 0' }}>
                  <span className="ellipsis">{o.lesson}</span>
                  <HwBadge status={o.status} />
                </Link>
              ))}
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
