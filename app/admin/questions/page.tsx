import type { Metadata } from 'next'
import Link from 'next/link'
import { AnswerForm } from '@/components/admin-extras'
import { ConfirmButton } from '@/components/client'
import { Icon } from '@/components/icons'
import { Avatar, Empty, PageHead } from '@/components/ui'
import { deleteQuestionAction } from '@/app/actions/community'
import { openQuestionsCount, questionQueue } from '@/lib/community'
import { ago, dateRu } from '@/lib/format'
import { requireStaff } from '@/lib/session'

export const metadata: Metadata = { title: 'Вопросы к урокам' }

export default async function Questions({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  await requireStaff()
  const s = (await searchParams).s === 'all' ? 'all' : 'open'
  const rows = questionQueue(s)
  const open = openQuestionsCount()
  return (
    <div className="stack-lg">
      <PageHead title="Вопросы к урокам" sub="Ученики спрашивают прямо под уроком. Ответ видят все ученики курса, автор получает уведомление." />
      <nav className="tabs" aria-label="Фильтр">
        <Link href="/admin/questions" aria-current={s === 'open' ? 'page' : undefined}>
          Без ответа <span className="count">{open}</span>
        </Link>
        <Link href="/admin/questions?s=all" aria-current={s === 'all' ? 'page' : undefined}>
          Все вопросы
        </Link>
      </nav>
      {rows.length === 0 ? (
        <Empty icon="checkCircle" title={s === 'open' ? 'Все вопросы отвечены' : 'Вопросов пока нет'}>
          {s === 'open' ? 'Новые вопросы появятся здесь, кураторы получат уведомление в кабинет и Telegram.' : 'Когда ученики начнут задавать вопросы к урокам, они появятся здесь.'}
        </Empty>
      ) : (
        <div className="qq-list">
          {rows.map((q) => (
            <article key={q.id} className="card qq" style={{ ['--c' as string]: q.course_color }}>
              <header className="qq-head">
                <Avatar name={q.author} size="sm" />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="row wrap-row" style={{ gap: 8 }}>
                    <Link href={`/admin/students/${q.user_id}`} className="qq-name">
                      {q.author}
                    </Link>
                    <span className="xs muted" title={dateRu(q.created_at, true)}>
                      {ago(q.created_at)}
                    </span>
                    {!q.answer && <span className="badge badge-warn">Ждёт ответа</span>}
                  </div>
                  <Link href={`/learn/${q.course_slug}/${q.lesson_id}#q-${q.id}`} className="qq-lesson" target="_blank">
                    <i /> {q.course_title} · {q.lesson_title} <Icon name="external" className="ico-sm" />
                  </Link>
                </div>
                <ConfirmButton action={deleteQuestionAction} fields={{ id: q.id }} confirm="Удалить вопрос вместе с ответом?" className="btn btn-icon btn-light btn-sm">
                  <Icon name="trash" className="ico-sm" />
                  <span className="sr">Удалить</span>
                </ConfirmButton>
              </header>
              <p className="qq-body">{q.body}</p>
              {q.answer && (
                <div className="qq-answer">
                  <b>
                    {q.answerer ?? 'Куратор'} <span className="xs muted">· {q.answered_at ? ago(q.answered_at) : ''}</span>
                  </b>
                  <p>{q.answer}</p>
                </div>
              )}
              {!q.answer && <AnswerForm id={q.id} />}
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
