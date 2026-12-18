'use client'
// Плеер: скорость, перемотка, горячие клавиши. Заметки к уроку с таймкодами. Вопросы к уроку.
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { addNoteAction, answerQuestionAction, askQuestionAction, deleteNoteAction, deleteQuestionAction, updateNoteAction } from '@/app/actions/community'
import { ActionForm, Submit } from './client'
import { Icon } from './icons'

const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2]
const RATE_KEY = 'stupeni:rate'
const NOTE_EVENT = 'stupeni:note'

const video = () => document.querySelector<HTMLVideoElement>('.video video')
export function tc(sec: number | null | undefined) {
  const s = Math.max(0, Math.floor(sec ?? 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}
const rateLabel = (r: number) => `${String(r).replace('.', ',')}×`

/** Перейти к моменту видео и запустить его, прокрутив к плееру. */
export function seekTo(sec: number) {
  const v = video()
  if (!v) return
  const go = () => {
    v.currentTime = Math.min(sec, Math.max(0, (v.duration || sec + 1) - 0.5))
    void v.play().catch(() => {})
  }
  if (v.readyState >= 1) go()
  else v.addEventListener('loadedmetadata', go, { once: true })
  v.closest('.video')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

/* ---------------------------- панель плеера ---------------------------- */
const KEYS: [string, string][] = [
  ['Пробел / K', 'Пауза и воспроизведение'],
  ['J / L', 'Назад и вперёд на 10 секунд'],
  ['< / >', 'Медленнее или быстрее'],
  ['F', 'Полноэкранный режим'],
  ['M', 'Без звука'],
  ['0–9', 'Перейти к 0–90% видео'],
  ['N', 'Заметка к текущему моменту'],
  ['← / →', 'Предыдущий и следующий урок'],
]

export function PlayerBar({ notes = true }: { notes?: boolean }) {
  const [rate, setRate] = useState(1)
  const [help, setHelp] = useState(false)
  const [osd, setOsd] = useState<{ text: string; key: number } | null>(null)
  const [host, setHost] = useState<HTMLElement | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const flash = (text: string) => {
    setOsd({ text, key: Date.now() })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setOsd(null), 900)
  }
  const applyRate = (r: number, show = true) => {
    const v = video()
    if (v) v.playbackRate = r
    setRate(r)
    try {
      localStorage.setItem(RATE_KEY, String(r))
    } catch {}
    if (show) flash(rateLabel(r))
  }
  const skip = (d: number) => {
    const v = video()
    if (!v) return
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + d))
    flash(d > 0 ? `+${d} с` : `−${-d} с`)
  }
  const noteHere = () => {
    const v = video()
    window.dispatchEvent(new CustomEvent(NOTE_EVENT, { detail: { pos: v ? Math.floor(v.currentTime) : null } }))
    if (v && !v.paused) v.pause()
  }

  // скорость сохраняется между уроками; браузер сбрасывает её при смене источника, поэтому ставим заново
  useEffect(() => {
    const v = video()
    setHost(v?.closest<HTMLElement>('.video') ?? null)
    let saved = 1
    try {
      saved = Number(localStorage.getItem(RATE_KEY)) || 1
    } catch {}
    if (!RATES.includes(saved)) saved = 1
    setRate(saved)
    if (!v) return
    const set = () => (v.playbackRate = saved)
    set()
    v.addEventListener('loadedmetadata', set)
    return () => v.removeEventListener('loadedmetadata', set)
  }, [])

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      const tag = t.tagName
      if (e.altKey || e.ctrlKey || e.metaKey || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable) return
      // на кнопке пробел нажимает её саму, на видео пробел обрабатывает сам плеер
      if ((tag === 'BUTTON' || tag === 'A' || tag === 'VIDEO') && (e.code === 'Space' || e.code === 'Enter')) return
      if (document.querySelector('[role="dialog"]')) return
      const v = video()
      // e.code не зависит от раскладки: J работает и на русской «О»
      switch (e.code) {
        case 'Space':
        case 'KeyK':
          if (!v) return
          e.preventDefault()
          if (v.paused) {
            void v.play().catch(() => {})
            flash('▶')
          } else {
            v.pause()
            flash('❚❚')
          }
          break
        case 'KeyJ':
          skip(-10)
          break
        case 'KeyL':
          skip(10)
          break
        case 'Comma':
        case 'Period': {
          const i = RATES.indexOf(rate)
          const next = RATES[Math.max(0, Math.min(RATES.length - 1, i + (e.code === 'Period' ? 1 : -1)))]!
          applyRate(next)
          break
        }
        case 'KeyF': {
          const box = v?.closest('.video') as HTMLElement | null
          if (!box) return
          if (document.fullscreenElement) void document.exitFullscreen()
          else void box.requestFullscreen?.().catch(() => {})
          break
        }
        case 'KeyM':
          if (!v) return
          v.muted = !v.muted
          flash(v.muted ? 'Без звука' : 'Звук включён')
          break
        case 'KeyN':
          if (!notes) return
          e.preventDefault()
          noteHere()
          break
        case 'Slash':
          if (e.shiftKey) setHelp((h) => !h)
          break
        default:
          if (/^Digit\d$/.test(e.code) && v?.duration) {
            const d = Number(e.code.slice(5))
            v.currentTime = (v.duration * d) / 10
            flash(`${d * 10}%`)
          }
      }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rate, notes])

  return (
    <div className="pbar">
      <div className="pbar-group" role="group" aria-label="Перемотка">
        <button type="button" className="pbar-btn" onClick={() => skip(-10)} title="Назад на 10 секунд (J)">
          <Icon name="refresh" className="ico-sm flip" /> 10 с
        </button>
        <button type="button" className="pbar-btn" onClick={() => skip(10)} title="Вперёд на 10 секунд (L)">
          10 с <Icon name="refresh" className="ico-sm" />
        </button>
      </div>
      <div className="pbar-group pbar-rates" role="radiogroup" aria-label="Скорость воспроизведения">
        <Icon name="speed" className="ico-sm muted" />
        {RATES.map((r) => (
          <button key={r} type="button" role="radio" aria-checked={rate === r} className={`pbar-rate${rate === r ? ' on' : ''}`} onClick={() => applyRate(r)}>
            {rateLabel(r)}
          </button>
        ))}
      </div>
      <div className="pbar-group pbar-end">
        {notes && (
          <button type="button" className="pbar-btn pbar-note" onClick={noteHere} title="Заметка к текущему моменту (N)">
            <Icon name="note" className="ico-sm" /> Заметка
          </button>
        )}
        <div className="pbar-help-wrap">
          <button type="button" className="pbar-btn" onClick={() => setHelp((h) => !h)} aria-expanded={help} title="Горячие клавиши (?)">
            <Icon name="keyboard" className="ico-sm" />
            <span className="hide-s">Клавиши</span>
          </button>
          {help && (
            <div className="pbar-help" role="tooltip">
              <div className="row between">
                <b>Горячие клавиши</b>
                <button type="button" className="btn btn-icon btn-light btn-sm" aria-label="Закрыть" onClick={() => setHelp(false)}>
                  <Icon name="x" className="ico-sm" />
                </button>
              </div>
              <dl>
                {KEYS.filter(([k]) => notes || k !== 'N').map(([k, d]) => (
                  <div key={k}>
                    <dt>
                      {k.split(' / ').map((x, i) => (
                        <kbd key={i}>{x}</kbd>
                      ))}
                    </dt>
                    <dd>{d}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </div>
      {host &&
        osd &&
        createPortal(
          <div key={osd.key} className="vp-osd" aria-live="polite">
            {osd.text}
          </div>,
          host,
        )}
    </div>
  )
}

/* ---------------------------- заметки к уроку ---------------------------- */
export interface NoteItem {
  id: number
  body: string
  video_pos: number | null
  created_at: string
  updated_at: string
}

function NoteCard({ n, hasVideo }: { n: NoteItem; hasVideo: boolean }) {
  const [edit, setEdit] = useState(false)
  const [text, setText] = useState(n.body)
  const [sure, setSure] = useState(false)
  useEffect(() => setText(n.body), [n.body])
  return (
    <li className="note">
      {n.video_pos != null && (
        <button type="button" className="tc" onClick={() => hasVideo && seekTo(n.video_pos!)} disabled={!hasVideo} title="Перейти к моменту в видео">
          <Icon name="play" className="ico-sm" /> {tc(n.video_pos)}
        </button>
      )}
      {edit ? (
        <ActionForm action={updateNoteAction} className="stack-sm grow" onDone={() => setEdit(false)} inlineOk={false}>
          <input type="hidden" name="id" value={n.id} />
          <textarea className="textarea" name="body" rows={3} maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
          <div className="row" style={{ gap: 8 }}>
            <Submit className="btn btn-accent btn-sm" pendingText="Сохраняем…">
              Сохранить
            </Submit>
            <button type="button" className="btn btn-light btn-sm" onClick={() => (setEdit(false), setText(n.body))}>
              Отмена
            </button>
          </div>
        </ActionForm>
      ) : (
        <p className="note-body grow">{n.body}</p>
      )}
      {!edit && (
        <div className="note-tools">
          <button type="button" className="btn btn-icon btn-light btn-sm" aria-label="Изменить заметку" title="Изменить" onClick={() => setEdit(true)}>
            <Icon name="edit" className="ico-sm" />
          </button>
          <ActionForm action={deleteNoteAction} className="" inlineOk={false} toast>
            <input type="hidden" name="id" value={n.id} />
            {sure ? (
              <Submit className="btn btn-sm btn-danger" pendingText="…">
                Удалить?
              </Submit>
            ) : (
              <button type="button" className="btn btn-icon btn-light btn-sm" aria-label="Удалить заметку" title="Удалить" onClick={() => (setSure(true), setTimeout(() => setSure(false), 3000))}>
                <Icon name="trash" className="ico-sm" />
              </button>
            )}
          </ActionForm>
        </div>
      )}
    </li>
  )
}

export function LessonNotes({ lessonId, notes, hasVideo }: { lessonId: number; notes: NoteItem[]; hasVideo: boolean }) {
  const [text, setText] = useState('')
  const [pos, setPos] = useState<number | null>(null)
  const [bind, setBind] = useState(true)
  const area = useRef<HTMLTextAreaElement>(null)
  const box = useRef<HTMLElement>(null)

  useEffect(() => {
    const on = (e: Event) => {
      const p = (e as CustomEvent<{ pos: number | null }>).detail?.pos
      setPos(p ?? null)
      setBind(p != null)
      box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      setTimeout(() => area.current?.focus({ preventScroll: true }), 250)
    }
    window.addEventListener(NOTE_EVENT, on)
    return () => window.removeEventListener(NOTE_EVENT, on)
  }, [])

  // при фокусе фиксируем момент видео, на котором ученик начал писать
  const capture = () => {
    if (!hasVideo || text) return
    const v = video()
    if (v && v.currentTime > 0) setPos(Math.floor(v.currentTime))
  }

  return (
    <section className="lesson-block notes-block" id="notes" ref={box}>
      <div className="row between wrap-row" style={{ gap: 8 }}>
        <h2>
          <Icon name="note" /> Мои заметки {notes.length > 0 && <span className="count-pill">{notes.length}</span>}
        </h2>
        <Link href="/learn/notes" className="btn btn-link small">
          Все заметки <Icon name="arrowRight" className="ico-sm" />
        </Link>
      </div>
      <p className="xs muted mt-8">Видны только вам. Заметка с таймкодом вернёт к нужному моменту видео одним кликом.</p>
      {notes.length > 0 && (
        <ul className="notes mt-16">
          {notes.map((n) => (
            <NoteCard key={n.id} n={n} hasVideo={hasVideo} />
          ))}
        </ul>
      )}
      <ActionForm action={addNoteAction} className="note-form mt-16" onDone={() => (setText(''), setPos(null))} inlineOk={false} toast>
        <input type="hidden" name="lesson" value={lessonId} />
        <input type="hidden" name="pos" value={bind && pos != null ? pos : ''} />
        <textarea
          ref={area}
          className="textarea"
          name="body"
          rows={2}
          maxLength={5000}
          value={text}
          onFocus={capture}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit()
          }}
          placeholder="Главная мысль, пример, вопрос себе на потом…"
          aria-label="Текст заметки"
        />
        <div className="row between wrap-row" style={{ gap: 10 }}>
          {hasVideo && pos != null ? (
            <label className="tc-bind">
              <input type="checkbox" checked={bind} onChange={(e) => setBind(e.target.checked)} />
              <span>
                <Icon name="clock" className="ico-sm" /> к моменту {tc(pos)}
              </span>
            </label>
          ) : (
            <span className="xs muted">{hasVideo ? 'Нажмите N во время видео, чтобы привязать к моменту' : 'Ctrl + Enter: сохранить'}</span>
          )}
          <Submit className="btn btn-accent btn-sm" disabled={!text.trim()} pendingText="Сохраняем…">
            <Icon name="plus" className="ico-sm" /> Добавить заметку
          </Submit>
        </div>
      </ActionForm>
    </section>
  )
}

/* ---------------------------- вопросы к уроку ---------------------------- */
export interface QuestionItem {
  id: number
  body: string
  answer: string | null
  answered_at: string | null
  created_at: string
  author: string
  answerer: string | null
  answerer_role: string | null
  mine: boolean
  when: string
  answeredWhen: string | null
}

function StaffAnswer({ id }: { id: number }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  if (!open)
    return (
      <button type="button" className="btn btn-soft btn-sm" onClick={() => setOpen(true)}>
        <Icon name="chat" className="ico-sm" /> Ответить
      </button>
    )
  return (
    <ActionForm action={answerQuestionAction} className="stack-sm" toast onDone={() => setOpen(false)} inlineOk={false}>
      <input type="hidden" name="id" value={id} />
      <textarea className="textarea" name="answer" rows={3} value={text} onChange={(e) => setText(e.target.value)} autoFocus placeholder="Ответ увидят все ученики урока" />
      <div className="row" style={{ gap: 8 }}>
        <Submit className="btn btn-accent btn-sm" disabled={text.trim().length < 2} pendingText="Отправляем…">
          Опубликовать ответ
        </Submit>
        <button type="button" className="btn btn-light btn-sm" onClick={() => setOpen(false)}>
          Отмена
        </button>
      </div>
    </ActionForm>
  )
}

export function LessonQuestions({ lessonId, questions, staff, canAsk }: { lessonId: number; questions: QuestionItem[]; staff: boolean; canAsk: boolean }) {
  const [text, setText] = useState('')
  const [all, setAll] = useState(false)
  const shown = all ? questions : questions.slice(0, 4)
  return (
    <section className="lesson-block qa-block" id="questions">
      <h2>
        <Icon name="question" /> Вопросы к уроку {questions.length > 0 && <span className="count-pill">{questions.length}</span>}
      </h2>
      <p className="xs muted mt-8">Что-то непонятно? Спросите: куратор ответит здесь, ответ пригодится и другим ученикам.</p>
      {canAsk && (
        <ActionForm action={askQuestionAction} className="qa-form mt-16" onDone={() => setText('')} inlineOk={false} toast>
          <input type="hidden" name="lesson" value={lessonId} />
          <textarea className="textarea" name="body" rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Например: почему в примере выбрана именно такая настройка?" aria-label="Ваш вопрос" />
          <div className="row between wrap-row" style={{ gap: 10 }}>
            <span className="xs muted">{text.trim().length > 0 && text.trim().length < 10 ? `Ещё ${10 - text.trim().length} симв.` : 'Вопрос увидят ученики этого курса'}</span>
            <Submit className="btn btn-accent btn-sm" disabled={text.trim().length < 10} pendingText="Отправляем…">
              <Icon name="send" className="ico-sm" /> Спросить
            </Submit>
          </div>
        </ActionForm>
      )}
      {questions.length === 0 ? (
        <div className="qa-empty mt-16">
          <Icon name="chat" />
          <span>Вопросов пока нет. Будьте первым!</span>
        </div>
      ) : (
        <ul className="qa-list mt-16">
          {shown.map((q) => (
            <li key={q.id} id={`q-${q.id}`} className={q.mine ? 'mine' : undefined}>
              <div className="qa-q">
                <span className="avatar avatar-sm">{q.author.slice(0, 1)}</span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="qa-meta">
                    <b>{q.mine ? 'Вы' : q.author}</b>
                    <span>{q.when}</span>
                    {!q.answer && <span className="badge badge-warn">Ждёт ответа</span>}
                  </div>
                  <p>{q.body}</p>
                </div>
                {q.mine && !q.answer && !staff && (
                  <ActionForm action={deleteQuestionAction} className="" toast inlineOk={false}>
                    <input type="hidden" name="id" value={q.id} />
                    <Submit className="btn btn-icon btn-light btn-sm" pendingText="…">
                      <Icon name="trash" className="ico-sm" />
                      <span className="sr">Удалить вопрос</span>
                    </Submit>
                  </ActionForm>
                )}
              </div>
              {q.answer ? (
                <div className="qa-a">
                  <span className="avatar avatar-sm qa-staff">{(q.answerer ?? 'К').slice(0, 1)}</span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="qa-meta">
                      <b>{q.answerer ?? 'Куратор'}</b>
                      <span className="badge badge-accent">{q.answerer_role === 'admin' ? 'Школа' : 'Куратор'}</span>
                      {q.answeredWhen && <span>{q.answeredWhen}</span>}
                    </div>
                    <p>{q.answer}</p>
                  </div>
                </div>
              ) : (
                staff && (
                  <div className="qa-a qa-a-empty">
                    <StaffAnswer id={q.id} />
                  </div>
                )
              )}
            </li>
          ))}
        </ul>
      )}
      {questions.length > 4 && (
        <button type="button" className="btn btn-light btn-sm mt-16" onClick={() => setAll((a) => !a)}>
          {all ? 'Свернуть' : `Показать все вопросы (${questions.length})`}
        </button>
      )}
    </section>
  )
}
