'use client'
// Клиентские части админки: проверка задания, редактор урока с конструктором теста,
// формы, которые показывают одноразовый пароль, переименование модуля.
import { useActionState, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { ActionState } from '@/lib/action'
import type { Quiz, QuizQuestion } from '@/lib/quiz'
import { ActionForm, CopyButton, FileUpload, Submit, useToast, type UploadedFile } from './client'
import { Icon } from './icons'

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>

/* ============================== проверка задания ============================== */
const TEMPLATES: { label: string; text: string; ok: boolean }[] = [
  { ok: true, label: 'Отлично, принято', text: 'Отличная работа! Всё по заданию, принимаю.' },
  { ok: true, label: 'Совет на будущее', text: 'Хороший результат. Небольшой совет на будущее: ' },
  { ok: true, label: 'Разобрались в теме', text: 'Принято. Видно, что вы разобрались в теме урока.' },
  { ok: false, label: 'Почти получилось', text: 'Почти получилось! Поправьте, пожалуйста: ' },
  { ok: false, label: 'Не хватает части', text: 'Не хватает части задания: ' },
  { ok: false, label: 'Перечитать раздел', text: 'Посмотрите ещё раз раздел урока про ' },
]

export function ReviewBox({ action, hwId, hasNext, status }: { action: Action; hwId: number; hasNext: boolean; status: string }) {
  const [state, formAction] = useActionState(action, null)
  const [text, setText] = useState('')
  const [next, setNext] = useState(hasNext)
  const ta = useRef<HTMLTextAreaElement>(null)
  const push = useToast()
  const router = useRouter()
  useEffect(() => {
    if (state?.ok) {
      push(state.ok)
      setText('')
      router.refresh()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.at])

  const insert = (t: string) => {
    setText((v) => (v ? `${v.trimEnd()}\n${t}` : t))
    requestAnimationFrame(() => {
      const el = ta.current
      if (el) {
        el.focus()
        el.selectionStart = el.selectionEnd = el.value.length
      }
    })
  }

  return (
    <form action={formAction} className="stack">
      <input type="hidden" name="hw" value={hwId} />
      {state?.error && (
        <div className="form-error" role="alert">
          {state.error}
        </div>
      )}
      <div className="field">
        <label htmlFor="rv-comment">Комментарий ученику</label>
        <textarea
          id="rv-comment"
          ref={ta}
          name="comment"
          className="textarea"
          rows={6}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Что получилось хорошо и что стоит поправить. Для доработки комментарий обязателен."
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') e.currentTarget.form?.requestSubmit(document.getElementById('rv-accept') as HTMLButtonElement)
          }}
        />
        <span className="hint">Ctrl + Enter: принять. Ученик получит уведомление в кабинете, на почту и в Telegram, если подключил.</span>
      </div>
      <div className="stack-sm">
        <span className="xs muted">Быстрые фразы</span>
        <div className="row wrap-row" style={{ gap: 6 }}>
          {TEMPLATES.map((t) => (
            <button key={t.label} type="button" className="chip" title={t.text} onClick={() => insert(t.text)}>
              <Icon name={t.ok ? 'check' : 'edit'} className="ico-sm" /> {t.label}
            </button>
          ))}
        </div>
      </div>
      {hasNext && (
        <label className="check">
          <input type="checkbox" name="next" checked={next} onChange={(e) => setNext(e.target.checked)} />
          <span>После ответа открыть следующее задание из очереди</span>
        </label>
      )}
      <div className="row wrap-row" style={{ gap: 10 }}>
        <Submit className="btn btn-ok" name="verdict" value="accepted" pendingText="Отправляем…">
          <Icon name="checkCircle" /> {status === 'accepted' ? 'Добавить комментарий' : 'Принять'}
        </Submit>
        {status !== 'accepted' && (
          <Submit className="btn btn-light" name="verdict" value="revision" pendingText="Отправляем…">
            <Icon name="refresh" /> На доработку
          </Submit>
        )}
      </div>
      {/* для Ctrl+Enter: скрытая кнопка с вердиктом «принять» */}
      <button id="rv-accept" type="submit" name="verdict" value="accepted" hidden aria-hidden="true" tabIndex={-1} />
    </form>
  )
}

/* ============================== форма с одноразовым паролем ============================== */
export function SecretForm({ action, children, className = 'stack', reset = true }: { action: Action; children: React.ReactNode; className?: string; reset?: boolean }) {
  const [secret, setSecret] = useState<{ password: string; email?: string } | null>(null)
  return (
    <div className="stack">
      <ActionForm action={action} className={className} reset={reset} refresh onDone={(s) => setSecret(s?.data?.password ? (s.data as { password: string; email?: string }) : null)}>
        {children}
      </ActionForm>
      {secret && (
        <div className="alert alert-ok" role="status">
          <Icon name="shield" />
          <div className="stack-sm grow">
            <span>
              {secret.email ? (
                <>
                  Логин: <b>{secret.email}</b>,{' '}
                </>
              ) : null}
              пароль: <b className="mono">{secret.password}</b>
            </span>
            <span className="xs muted">Пароль показан один раз. Сотрудник сможет сменить его в профиле.</span>
            <div>
              <CopyButton text={secret.email ? `Логин: ${secret.email}\nПароль: ${secret.password}` : secret.password} label="Скопировать доступ" />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* ============================== переименование модуля ============================== */
export function InlineRename({ action, id, value }: { action: Action; id: number; value: string }) {
  const [edit, setEdit] = useState(false)
  if (!edit)
    return (
      <button type="button" className="mod-title" onClick={() => setEdit(true)} title="Переименовать">
        {value} <Icon name="edit" className="ico-sm faint" />
      </button>
    )
  return (
    <ActionForm action={action} className="row grow" toast onDone={() => setEdit(false)}>
      <input type="hidden" name="id" value={id} />
      <input name="title" className="input input-sm grow" defaultValue={value} autoFocus maxLength={120} required aria-label="Название модуля" onKeyDown={(e) => e.key === 'Escape' && setEdit(false)} />
      <Submit className="btn btn-accent btn-sm">Сохранить</Submit>
      <button type="button" className="btn btn-light btn-sm" onClick={() => setEdit(false)}>
        Отмена
      </button>
    </ActionForm>
  )
}

/* ============================== адрес курса из названия ============================== */
const TR: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' }
const slugify = (s: string) =>
  [...s.toLowerCase()]
    .map((c) => TR[c] ?? c)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)

export function TitleSlug({ title = '', slug = '', auto = true }: { title?: string; slug?: string; auto?: boolean }) {
  const [t, setT] = useState(title)
  const [s, setS] = useState(slug)
  const [touched, setTouched] = useState(!auto)
  return (
    <>
      <div className="field">
        <label htmlFor="c-title">Название курса</label>
        <input
          id="c-title"
          name="title"
          className="input"
          value={t}
          required
          minLength={3}
          maxLength={120}
          onChange={(e) => {
            setT(e.target.value)
            if (!touched) setS(slugify(e.target.value))
          }}
        />
      </div>
      <div className="field">
        <label htmlFor="c-slug">Адрес страницы</label>
        <div className="input-group">
          <span className="muted small" style={{ whiteSpace: 'nowrap' }}>
            /courses/
          </span>
          <input
            id="c-slug"
            name="slug"
            className="input"
            value={s}
            required
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            title="Латинские буквы, цифры и дефис"
            onChange={(e) => {
              setTouched(true)
              setS(e.target.value.toLowerCase())
            }}
          />
        </div>
      </div>
    </>
  )
}

/* ============================== редактор урока ============================== */
export interface LessonDraft {
  id: number
  course_id: number
  title: string
  module_id: number
  duration_min: number
  video_url: string | null
  video_name: string | null
  content: string
  attachments: { name: string; url: string; size?: number }[]
  is_free: number
  open_after_days: number
  is_stop: number
  hw_task: string | null
  quiz: Quiz | null
}

const uid = () => Math.random().toString(36).slice(2, 8)
const emptyQuestion = (): QuizQuestion => ({ id: uid(), text: '', kind: 'single', options: ['', ''], correct: [0], explain: '' })

export function LessonEditor({ lesson, modules, mode, action, previewHref }: { lesson: LessonDraft; modules: { id: number; title: string }[]; mode: string; action: Action; previewHref: string }) {
  const initialKind = !lesson.video_url ? 'none' : lesson.video_url.startsWith('upload:') || lesson.video_url.startsWith('/video/') ? 'file' : 'link'
  const [videoKind, setVideoKind] = useState<'none' | 'file' | 'link'>(initialKind)
  const [atts, setAtts] = useState(lesson.attachments.map((a) => ({ ...a, key: uid() })))
  const [hasHw, setHasHw] = useState(!!lesson.hw_task)
  const [isStop, setIsStop] = useState(!!lesson.is_stop)
  const [hasQuiz, setHasQuiz] = useState(!!lesson.quiz)
  const [quiz, setQuiz] = useState<Quiz>(lesson.quiz ?? { pass: 70, attempts: 3, questions: [emptyQuestion()] })
  const [content, setContent] = useState(lesson.content)
  const [dirty, setDirty] = useState(false)
  const contentRef = useRef<HTMLTextAreaElement>(null)

  // предупреждаем о несохранённых изменениях
  useEffect(() => {
    if (!dirty) return
    const h = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  const attJson = useMemo(() => JSON.stringify(atts.filter((a) => a.name.trim() || a.url.trim()).map(({ key: _k, ...a }) => a)), [atts])
  const quizJson = useMemo(() => JSON.stringify({ ...quiz, questions: quiz.questions.map((q) => ({ ...q, explain: q.explain?.trim() || undefined })) }), [quiz])

  const wrap = (before: string, after = '', placeholder = 'текст') => {
    const el = contentRef.current
    if (!el) return
    const { selectionStart: a, selectionEnd: b, value } = el
    const sel = value.slice(a, b) || placeholder
    const next = value.slice(0, a) + before + sel + after + value.slice(b)
    setContent(next)
    setDirty(true)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(a + before.length, a + before.length + sel.length)
    })
  }
  const line = (prefix: string) => {
    const el = contentRef.current
    if (!el) return
    const a = el.value.lastIndexOf('\n', el.selectionStart - 1) + 1
    const next = el.value.slice(0, a) + prefix + el.value.slice(a)
    setContent(next)
    setDirty(true)
    requestAnimationFrame(() => el.focus())
  }

  const setQ = (i: number, patch: Partial<QuizQuestion>) => setQuiz((q) => ({ ...q, questions: q.questions.map((x, k) => (k === i ? { ...x, ...patch } : x)) }))
  const moveQ = (i: number, d: -1 | 1) =>
    setQuiz((q) => {
      const list = [...q.questions]
      const j = i + d
      if (j < 0 || j >= list.length) return q
      ;[list[i], list[j]] = [list[j]!, list[i]!]
      return { ...q, questions: list }
    })

  return (
    <ActionForm action={action} className="stack-lg" toast refresh onDone={() => setDirty(false)}>
      <div onChange={() => setDirty(true)} className="stack-lg">
        <input type="hidden" name="id" value={lesson.id} />
        <input type="hidden" name="attachments" value={attJson} />
        <input type="hidden" name="quiz" value={quizJson} />
        <input type="hidden" name="video_kind" value={videoKind} />

        <section className="card stack">
          <h2 className="h3">Основное</h2>
          <div className="field">
            <label htmlFor="l-title">Название урока</label>
            <input id="l-title" name="title" className="input" defaultValue={lesson.title} required minLength={2} maxLength={160} />
          </div>
          <div className="grid-3">
            <div className="field">
              <label htmlFor="l-module">Модуль</label>
              <select id="l-module" name="module" className="select" defaultValue={lesson.module_id}>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="l-dur">Длительность, мин</label>
              <input id="l-dur" name="duration" type="number" min={1} max={600} className="input" defaultValue={lesson.duration_min} />
            </div>
            <div className="field">
              <label htmlFor="l-open">Открыть через, дней</label>
              <input id="l-open" name="open_after" type="number" min={0} max={365} className="input" defaultValue={lesson.open_after_days} disabled={mode !== 'drip'} />
              <span className="hint">{mode === 'drip' ? 'От даты покупки курса. 0: сразу.' : 'Работает в режиме курса «по расписанию».'}</span>
            </div>
          </div>
          <label className="check">
            <input type="checkbox" name="is_free" defaultChecked={!!lesson.is_free} />
            <span>
              Бесплатный урок<span className="muted check-hint">Доступен всем зарегистрированным, показывается в программе на сайте как пробный</span>
            </span>
          </label>
        </section>

        <section className="card stack">
          <h2 className="h3">Видео</h2>
          <div className="tabs" role="tablist" aria-label="Источник видео">
            {(
              [
                ['none', 'Без видео'],
                ['file', 'Свой файл'],
                ['link', 'Ссылка'],
              ] as const
            ).map(([k, t]) => (
              <button key={k} type="button" role="tab" aria-selected={videoKind === k} onClick={() => (setVideoKind(k), setDirty(true))}>
                {t}
              </button>
            ))}
          </div>
          {videoKind === 'file' && (
            <div className="stack-sm">
              {lesson.video_name && initialKind === 'file' && (
                <div className="file-pill" style={{ alignSelf: 'flex-start' }}>
                  <Icon name="video" className="ico-sm" /> Сейчас: {lesson.video_name}
                </div>
              )}
              <FileUpload name="video_upload" max={1} purpose="staff" accept="video/mp4,video/webm" hint="MP4 или WebM до 300 МБ. Видео отдаётся только ученикам с доступом, с перемоткой." />
              {initialKind === 'file' && <input type="hidden" name="video_url" value={lesson.video_url ?? ''} />}
            </div>
          )}
          {videoKind === 'link' && (
            <div className="field">
              <label htmlFor="l-video">Ссылка на видео</label>
              <input id="l-video" name="video_url" className="input" defaultValue={initialKind === 'link' ? (lesson.video_url ?? '') : ''} placeholder="https://rutube.ru/video/… или https://kinescope.io/…" />
              <span className="hint">YouTube, Rutube, VK Видео, Kinescope. Видео встраивается в плеер урока.</span>
            </div>
          )}
        </section>

        <section className="card stack">
          <div className="between">
            <h2 className="h3">Текст урока</h2>
            <a className="btn btn-light btn-sm" href={previewHref} target="_blank" rel="noopener">
              <Icon name="eye" className="ico-sm" /> Открыть урок
            </a>
          </div>
          <div className="md-toolbar row wrap-row" role="toolbar" aria-label="Оформление">
            <button type="button" className="btn btn-light btn-xs" onClick={() => line('## ')}>
              Заголовок
            </button>
            <button type="button" className="btn btn-light btn-xs" onClick={() => wrap('**', '**')}>
              <b>Ж</b>
            </button>
            <button type="button" className="btn btn-light btn-xs" onClick={() => wrap('*', '*')}>
              <i>К</i>
            </button>
            <button type="button" className="btn btn-light btn-xs" onClick={() => line('- ')}>
              Список
            </button>
            <button type="button" className="btn btn-light btn-xs" onClick={() => wrap('[', '](https://)', 'ссылка')}>
              Ссылка
            </button>
            <button type="button" className="btn btn-light btn-xs" onClick={() => line('> [!tip] ')}>
              Совет
            </button>
            <button type="button" className="btn btn-light btn-xs" onClick={() => line('> [!warn] ')}>
              Важно
            </button>
            <button type="button" className="btn btn-light btn-xs" onClick={() => line('> [!task] ')}>
              Задание
            </button>
          </div>
          <textarea ref={contentRef} name="content" className="textarea code" rows={18} value={content} onChange={(e) => setContent(e.target.value)} />
          <span className="hint">Markdown: ## заголовок, **жирный**, списки, ссылки. Плашки: «&gt; [!tip] текст», [!warn], [!note], [!task].</span>
        </section>

        <section className="card stack">
          <h2 className="h3">Материалы к уроку</h2>
          {atts.length > 0 && (
            <div className="stack-sm">
              {atts.map((a, i) => (
                <div key={a.key} className="row" style={{ gap: 8 }}>
                  <input
                    className="input input-sm"
                    style={{ flex: '1 1 40%' }}
                    value={a.name}
                    placeholder="Название, например «Чек-лист.pdf»"
                    aria-label="Название материала"
                    onChange={(e) => setAtts((l) => l.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))}
                  />
                  {a.url.startsWith('upload:') || a.url.startsWith('/files/') ? (
                    <span className="file-pill grow" style={{ flex: '1 1 40%' }}>
                      <Icon name="paperclip" className="ico-sm" /> файл загружен
                    </span>
                  ) : (
                    <input
                      className="input input-sm"
                      style={{ flex: '1 1 40%' }}
                      value={a.url}
                      placeholder="https://…"
                      aria-label="Ссылка"
                      onChange={(e) => setAtts((l) => l.map((x, k) => (k === i ? { ...x, url: e.target.value } : x)))}
                    />
                  )}
                  <button type="button" className="btn btn-light btn-sm btn-icon" aria-label="Удалить материал" onClick={() => (setAtts((l) => l.filter((_, k) => k !== i)), setDirty(true))}>
                    <Icon name="trash" className="ico-sm" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <AttachUploader
            onAdd={(f) => {
              setAtts((l) => [...l, { name: f.name, url: `upload:${f.id}`, size: f.size, key: uid() }])
              setDirty(true)
            }}
          />
          <button type="button" className="btn btn-light btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setAtts((l) => [...l, { name: '', url: '', key: uid() }])}>
            <Icon name="plus" className="ico-sm" /> Добавить ссылку
          </button>
        </section>

        <section className="card stack">
          <label className="check">
            <input type="checkbox" name="has_quiz" checked={hasQuiz} onChange={(e) => setHasQuiz(e.target.checked)} />
            <span>
              <b>Тест к уроку</b><span className="muted check-hint">Урок засчитывается после прохождения теста</span>
            </span>
          </label>
          {hasQuiz && (
            <div className="stack">
              <div className="grid-3">
                <div className="field">
                  <label htmlFor="q-pass">Порог прохождения, %</label>
                  <input id="q-pass" type="number" min={1} max={100} className="input" value={quiz.pass} onChange={(e) => setQuiz((q) => ({ ...q, pass: Number(e.target.value) }))} />
                </div>
                <div className="field">
                  <label htmlFor="q-att">Попыток</label>
                  <input id="q-att" type="number" min={0} max={20} className="input" value={quiz.attempts} onChange={(e) => setQuiz((q) => ({ ...q, attempts: Number(e.target.value) }))} />
                  <span className="hint">0: без ограничений</span>
                </div>
              </div>
              {quiz.questions.map((q, i) => (
                <div key={q.id} className="qb-question stack-sm">
                  <div className="qb-head">
                    <b className="nowrap">Вопрос {i + 1}</b>
                    <div className="qb-tools">
                      <select className="select input-sm" style={{ width: 'auto' }} value={q.kind} aria-label="Тип вопроса" onChange={(e) => setQ(i, { kind: e.target.value as QuizQuestion['kind'], correct: e.target.value === 'single' ? q.correct.slice(0, 1) : q.correct })}>
                        <option value="single">Один ответ</option>
                        <option value="multi">Несколько ответов</option>
                      </select>
                      <button type="button" className="btn btn-light btn-xs btn-icon" aria-label="Выше" disabled={i === 0} onClick={() => moveQ(i, -1)}>
                        <Icon name="arrowUp" className="ico-sm" />
                      </button>
                      <button type="button" className="btn btn-light btn-xs btn-icon" aria-label="Ниже" disabled={i === quiz.questions.length - 1} onClick={() => moveQ(i, 1)}>
                        <Icon name="arrowDown" className="ico-sm" />
                      </button>
                      <button type="button" className="btn btn-light btn-xs btn-icon" aria-label="Удалить вопрос" disabled={quiz.questions.length === 1} onClick={() => setQuiz((x) => ({ ...x, questions: x.questions.filter((_, k) => k !== i) }))}>
                        <Icon name="trash" className="ico-sm" />
                      </button>
                    </div>
                  </div>
                  <textarea className="textarea" rows={2} value={q.text} placeholder="Текст вопроса" aria-label={`Текст вопроса ${i + 1}`} onChange={(e) => setQ(i, { text: e.target.value })} />
                  <span className="xs muted">Отметьте {q.kind === 'single' ? 'правильный вариант' : 'все правильные варианты'}</span>
                  {q.options.map((o, k) => (
                    <div key={k} className="qb-opt">
                      <input
                        type={q.kind === 'single' ? 'radio' : 'checkbox'}
                        name={`qb-${q.id}`}
                        checked={q.correct.includes(k)}
                        aria-label={`Вариант ${k + 1} правильный`}
                        onChange={(e) => setQ(i, { correct: q.kind === 'single' ? [k] : e.target.checked ? [...q.correct, k].sort() : q.correct.filter((c) => c !== k) })}
                      />
                      <input className="input input-sm grow" value={o} placeholder={`Вариант ${k + 1}`} aria-label={`Вариант ${k + 1}`} onChange={(e) => setQ(i, { options: q.options.map((x, j) => (j === k ? e.target.value : x)) })} />
                      <button
                        type="button"
                        className="btn btn-light btn-xs btn-icon"
                        aria-label="Удалить вариант"
                        disabled={q.options.length <= 2}
                        onClick={() =>
                          setQ(i, {
                            options: q.options.filter((_, j) => j !== k),
                            correct: q.correct.filter((c) => c !== k).map((c) => (c > k ? c - 1 : c)),
                          })
                        }
                      >
                        <Icon name="x" className="ico-sm" />
                      </button>
                    </div>
                  ))}
                  {q.options.length < 8 && (
                    <button type="button" className="btn btn-link small" style={{ alignSelf: 'flex-start' }} onClick={() => setQ(i, { options: [...q.options, ''] })}>
                      + вариант
                    </button>
                  )}
                  <input className="input input-sm" value={q.explain ?? ''} placeholder="Пояснение после ответа (необязательно)" aria-label="Пояснение" onChange={(e) => setQ(i, { explain: e.target.value })} />
                </div>
              ))}
              <button type="button" className="btn btn-light btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => (setQuiz((q) => ({ ...q, questions: [...q.questions, emptyQuestion()] })), setDirty(true))}>
                <Icon name="plus" className="ico-sm" /> Добавить вопрос
              </button>
            </div>
          )}
        </section>

        <section className="card stack">
          <label className="check">
            <input type="checkbox" name="has_hw" checked={hasHw} onChange={(e) => (setHasHw(e.target.checked), !e.target.checked && setIsStop(false))} />
            <span>
              <b>Домашнее задание</b><span className="muted check-hint">На тарифах с куратором его проверяют вручную</span>
            </span>
          </label>
          {hasHw && (
            <>
              <textarea name="hw_task" className="textarea" rows={5} defaultValue={lesson.hw_task ?? ''} placeholder="Что сделать и в каком виде сдать" aria-label="Текст задания" />
              <label className="check">
                <input type="checkbox" name="is_stop" checked={isStop} onChange={(e) => setIsStop(e.target.checked)} />
                <span>
                  Стоп-урок<span className="muted check-hint">Следующие уроки откроются, только когда куратор примет задание</span>
                </span>
              </label>
            </>
          )}
        </section>
      </div>

      <div className="sticky-save">
        {dirty && <span className="small muted" style={{ alignSelf: 'center' }}>Есть несохранённые изменения</span>}
        <Submit pendingText="Сохраняем…">
          <Icon name="check" /> Сохранить урок
        </Submit>
      </div>
    </ActionForm>
  )
}

/** Загрузка файла-материала: после загрузки сразу добавляет строку в список и очищает поле. */
function AttachUploader({ onAdd }: { onAdd: (f: UploadedFile) => void }) {
  const [k, setK] = useState(0)
  return (
    <FileUpload
      key={k}
      name="_att"
      max={1}
      purpose="staff"
      hint="PDF, архивы, шаблоны до 300 МБ. Скачать смогут только ученики с доступом к уроку."
      onChange={(f) => {
        if (f[0]) {
          onAdd(f[0])
          setK((x) => x + 1)
        }
      }}
    />
  )
}
