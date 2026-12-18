'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react'
import { completeAction, homeworkAction, quizAction } from '@/app/actions/learn'
import { confetti } from './celebrate'
import { ActionForm, FileUpload, Submit, useToast } from './client'
import { Icon } from './icons'
import { pl } from '@/lib/format'

const plq = (n: number) => pl(n, 'вопрос', 'вопроса', 'вопросов')

/* ---------------------------- рамка урока: шапка, программа сбоку ---------------------------- */
export function LessonFrame({ top, side, children }: { top: ReactNode; side: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  return (
    <div className="lesson-shell">
      <div className="lesson-main">
        <header className="lesson-top">
          {top}
          <button type="button" className="btn btn-ghost btn-sm side-toggle" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="lesson-side">
            <Icon name="list" className="ico-sm" /> Программа
          </button>
        </header>
        {children}
      </div>
      {open && <div className="side-scrim" onClick={() => setOpen(false)} aria-hidden="true" />}
      <aside id="lesson-side" className={`lesson-side${open ? ' open' : ''}`} aria-label="Программа курса" onClick={(e) => (e.target as HTMLElement).closest('a') && setOpen(false)}>
        {side}
      </aside>
    </div>
  )
}

/* ---------------------------- видео с запоминанием позиции ---------------------------- */
export function VideoPlayer({ lessonId, src, startAt, canTrack, autoComplete }: { lessonId: number; src: string; startAt: number; canTrack: boolean; autoComplete: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  const maxPct = useRef(0)
  const lastSent = useRef(0)
  const doneRef = useRef(false)
  const router = useRouter()
  const push = useToast()
  // src фиксируем при первом рендере, чтобы обновление страницы не перезапускало видео
  const [initialSrc] = useState(() => (startAt > 3 ? src : `${src}#t=0.1`))

  const send = (force = false) => {
    const v = ref.current
    if (!v || !canTrack || !v.duration || !isFinite(v.duration)) return
    const now = Date.now()
    if (!force && now - lastSent.current < 10_000) return
    lastSent.current = now
    const body = JSON.stringify({ lesson: lessonId, pos: Math.floor(v.currentTime), pct: Math.round(maxPct.current) })
    if (force && document.visibilityState === 'hidden' && navigator.sendBeacon) {
      navigator.sendBeacon('/api/progress', new Blob([body], { type: 'application/json' }))
      return
    }
    fetch('/api/progress', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { completed?: boolean } | null) => {
        if (j?.completed && !doneRef.current) {
          doneRef.current = true
          push('Урок засчитан: видео просмотрено')
          router.refresh()
        }
      })
      .catch(() => {})
  }

  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && send(true)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      send(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <video
      ref={ref}
      // #t=0.1: браузер покажет первый кадр вместо чёрного прямоугольника
      src={initialSrc}
      controls
      playsInline
      preload="metadata"
      controlsList="nodownload"
      onContextMenu={(e) => e.preventDefault()}
      onLoadedMetadata={(e) => {
        const v = e.currentTarget
        if (startAt > 3 && startAt < v.duration - 5) v.currentTime = startAt
      }}
      onTimeUpdate={(e) => {
        const v = e.currentTarget
        if (!v.duration) return
        maxPct.current = Math.max(maxPct.current, (v.currentTime / v.duration) * 100)
        // засчитываем досмотренное видео сразу, не дожидаясь 10-секундного интервала
        if (autoComplete && maxPct.current >= 95 && !doneRef.current) send(true)
        else send()
      }}
      onPause={() => send(true)}
      onEnded={() => {
        maxPct.current = 100
        send(true)
      }}
    />
  )
}

/* ---------------------------- отметка «урок пройден» ---------------------------- */
export function CompleteButton({ lessonId, slug, nextId }: { lessonId: number; slug: string; nextId: number | null }) {
  const router = useRouter()
  return (
    <ActionForm
      action={completeAction}
      className="row wrap-row"
      toast
      onDone={(s) => {
        const cert = s?.data?.certificate as string | undefined
        if (!cert) confetti({ count: 90 })
        if (cert) router.push(`/learn/certificates?new=${cert}`)
        else if (nextId) router.push(`/learn/${slug}/${nextId}`)
        else router.refresh()
      }}
    >
      <input type="hidden" name="lesson" value={lessonId} />
      <Submit className="btn btn-accent btn-lg" pendingText="Сохраняем…">
        <Icon name="check" className="ico-sm" /> {nextId ? 'Урок пройден, дальше' : 'Отметить урок пройденным'}
      </Submit>
    </ActionForm>
  )
}

/* ---------------------------- тест ---------------------------- */
interface PubQuestion {
  id: string
  text: string
  kind: 'single' | 'multi'
  options: string[]
}
export interface QuizView {
  pass: number
  attempts: number
  questions: PubQuestion[]
}
export interface QuizLast {
  score: number
  passed: boolean
  answers: Record<string, number[]>
  perQuestion: Record<string, boolean>
}

export function QuizBox({ lessonId, quiz, last, passed, best, left, canTake, explains }: { lessonId: number; quiz: QuizView; last: QuizLast | null; passed: boolean; best: number; left: number | null; canTake: boolean; explains: Record<string, string> }) {
  const [state, action] = useActionState(quizAction, null)
  const [retake, setRetake] = useState(false)
  const router = useRouter()
  const push = useToast()
  useEffect(() => {
    if (!state?.at) return
    if (state.ok) {
      push(state.ok)
      confetti({ count: state.data?.score === 100 ? 160 : 90 })
    }
    setRetake(false)
    router.refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.at])

  const showResult = !!last && !retake
  const noTries = left === 0 && !passed

  if (showResult) {
    return (
      <div className="stack">
        <div className={`alert ${last.passed || passed ? 'alert-ok' : 'alert-warn'}`}>
          <Icon name={last.passed || passed ? 'checkCircle' : 'alert'} />
          <span>
            {passed ? (
              <>
                <b>Тест пройден.</b> Лучший результат {best}%.
              </>
            ) : (
              <>
                <b>Последняя попытка: {last.score}%.</b> Для зачёта нужно {quiz.pass}%. {left === null ? 'Попыток без ограничений.' : left ? `Осталось попыток: ${left}.` : 'Попытки закончились, напишите куратору.'}
              </>
            )}
          </span>
        </div>
        {quiz.questions.map((q, i) => {
          const ok = last.perQuestion[q.id]
          const mine = last.answers[q.id] ?? []
          return (
            <div key={q.id} className="quiz-q">
              <b>
                {i + 1}. {q.text}
              </b>
              <div className="stack-sm mt-8">
                {q.options.map((o, oi) => (
                  <div key={oi} className={`quiz-opt${mine.includes(oi) ? (ok ? ' right' : ' wrong') : ''}`}>
                    <Icon name={mine.includes(oi) ? (ok ? 'check' : 'x') : 'minus'} className="ico-sm" style={{ opacity: mine.includes(oi) ? 1 : 0.25 }} />
                    <span>{o}</span>
                  </div>
                ))}
              </div>
              {explains[q.id] && (passed || !ok) && (
                <div className="quiz-explain">
                  <Icon name="info" className="ico-sm" />
                  <span>{explains[q.id]}</span>
                </div>
              )}
            </div>
          )
        })}
        {!passed && canTake && !noTries && (
          <button type="button" className="btn btn-accent" style={{ alignSelf: 'flex-start' }} onClick={() => setRetake(true)}>
            <Icon name="refresh" className="ico-sm" /> Пройти ещё раз
          </button>
        )}
      </div>
    )
  }

  if (!canTake)
    return (
      <p className="muted">
        В тесте {plq(quiz.questions.length)}, порог {quiz.pass}%. Тест доступен после покупки курса.
      </p>
    )

  return (
    <form action={action} className="stack">
      <input type="hidden" name="lesson" value={lessonId} />
      <p className="muted small">
        {plq(quiz.questions.length)} · зачёт от {quiz.pass}% · {quiz.attempts ? `попыток: ${left ?? quiz.attempts}` : 'попыток без ограничений'}
      </p>
      {state?.error && (
        <div className="form-error" role="alert">
          {state.error}
        </div>
      )}
      {quiz.questions.map((q, i) => (
        <fieldset key={q.id} className="quiz-q" style={{ border: 0, margin: 0, minWidth: 0 }}>
          <legend style={{ padding: 0, fontWeight: 600 }}>
            {i + 1}. {q.text}
            {q.kind === 'multi' && <span className="muted small"> (несколько вариантов)</span>}
          </legend>
          <div className="stack-sm mt-8">
            {q.options.map((o, oi) => (
              <label key={oi} className="quiz-opt">
                <input type={q.kind === 'multi' ? 'checkbox' : 'radio'} name={`q_${q.id}`} value={oi} required={q.kind === 'single'} />
                <span>{o}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="row wrap-row">
        <Submit className="btn btn-accent btn-lg" pendingText="Проверяем…">
          Проверить ответы
        </Submit>
        {last && (
          <button type="button" className="btn btn-ghost btn-lg" onClick={() => setRetake(false)}>
            Отмена
          </button>
        )}
      </div>
    </form>
  )
}

/* ---------------------------- отправка домашнего задания ---------------------------- */
export function HomeworkForm({ lessonId, again }: { lessonId: number; again: boolean }) {
  const [key, setKey] = useState(0)
  return (
    <ActionForm action={homeworkAction} reset refresh toast onDone={() => setKey((k) => k + 1)}>
      <input type="hidden" name="lesson" value={lessonId} />
      <div className="field">
        <label htmlFor="hw-body">{again ? 'Что исправили' : 'Ваш ответ'}</label>
        <textarea className="textarea" id="hw-body" name="body" rows={5} maxLength={5000} placeholder={again ? 'Опишите, что изменили по замечаниям куратора' : 'Опишите, что сделали, и приложите файлы или ссылки'} />
      </div>
      <FileUpload key={key} name="files" max={5} hint="Фото, PDF, документы, архив, до 20 МБ, не больше 5 файлов" />
      <div>
        <Submit className="btn btn-accent btn-lg" pendingText="Отправляем…">
          <Icon name="send" className="ico-sm" /> {again ? 'Отправить исправления' : 'Отправить на проверку'}
        </Submit>
      </div>
    </ActionForm>
  )
}

/* ---------------------------- навигация клавишами ← → ---------------------------- */
export function KeyNav({ prev, next }: { prev: string | null; next: string | null }) {
  const router = useRouter()
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.altKey || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT|VIDEO/.test(t.tagName) || t.isContentEditable) return
      if (e.key === 'ArrowLeft' && prev) router.push(prev)
      if (e.key === 'ArrowRight' && next) router.push(next)
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [prev, next, router])
  return null
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="btn btn-icon btn-ghost btn-sm" aria-label={label} title={label}>
      <Icon name="arrowLeft" className="ico-sm" />
    </Link>
  )
}
