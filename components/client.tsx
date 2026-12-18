'use client'
// Клиентские хелперы: формы на серверных действиях, кнопки с ожиданием, подтверждение, загрузка файлов, тосты.
import { useRouter } from 'next/navigation'
import { createContext, useActionState, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import type { ActionState } from '@/lib/action'
import { Icon } from './icons'

/* ------------------------------ тосты ------------------------------ */
const ToastCtx = createContext<(msg: string) => void>(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastHost({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string }[]>([])
  const push = useCallback((msg: string) => {
    const id = Date.now() + Math.random()
    setItems((a) => [...a, { id, msg }])
    setTimeout(() => setItems((a) => a.filter((x) => x.id !== id)), 3200)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toast-host" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="toast">
            {t.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

/* ------------------------------ формы ------------------------------ */
export function Submit({ children, className = 'btn btn-accent', pendingText, disabled, name, value }: { children: ReactNode; className?: string; pendingText?: string; disabled?: boolean; name?: string; value?: string }) {
  const { pending } = useFormStatus()
  return (
    <button type="submit" className={className} disabled={pending || disabled} aria-busy={pending} name={name} value={value}>
      {pending && <span className="spin" aria-hidden="true" />}
      {pending && pendingText ? pendingText : children}
    </button>
  )
}

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>

/**
 * Форма на серверном действии: показывает ошибку/успех, по желанию сбрасывается,
 * показывает тост и обновляет данные страницы.
 */
export function ActionForm({
  action,
  children,
  className = 'stack',
  reset = false,
  toast = false,
  refresh = false,
  onDone,
  id,
  inlineOk = true,
}: {
  action: Action
  children: ReactNode
  className?: string
  reset?: boolean
  toast?: boolean
  refresh?: boolean
  onDone?: (s: ActionState) => void
  id?: string
  inlineOk?: boolean
}) {
  const [state, formAction] = useActionState(action, null)
  const ref = useRef<HTMLFormElement>(null)
  const push = useToast()
  const router = useRouter()
  useEffect(() => {
    if (!state?.at) return
    if (state.error) {
      // в длинной форме сообщение об ошибке может быть за экраном: прокручиваем к нему
      const el = ref.current?.querySelector('.form-error')
      const r = el?.getBoundingClientRect()
      if (el && r && (r.top < 70 || r.bottom > window.innerHeight)) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        if (toast) push(state.error)
      }
    }
    if (state.ok) {
      if (reset) ref.current?.reset()
      if (toast) push(state.ok)
      if (refresh) router.refresh()
      onDone?.(state)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.at])
  return (
    <form ref={ref} action={formAction} className={className} id={id} noValidate={false}>
      {state?.error && (
        <div className="form-error" role="alert">
          {state.error}
        </div>
      )}
      {state?.ok && inlineOk && !toast && (
        <div className="form-ok" role="status">
          {state.ok}
        </div>
      )}
      {children}
    </form>
  )
}

/** Кнопка-действие с подтверждением (удаление, возврат и т.п.). */
export function ConfirmButton({
  action,
  fields,
  confirm,
  children,
  className = 'btn btn-danger btn-sm',
  toastText,
}: {
  action: Action
  fields: Record<string, string | number>
  confirm?: string
  children: ReactNode
  className?: string
  toastText?: string
}) {
  const [busy, setBusy] = useState(false)
  const push = useToast()
  const router = useRouter()
  return (
    <button
      type="button"
      className={className}
      disabled={busy}
      onClick={async () => {
        if (confirm && !window.confirm(confirm)) return
        setBusy(true)
        const fd = new FormData()
        for (const [k, v] of Object.entries(fields)) fd.set(k, String(v))
        try {
          const r = await action(null, fd)
          if (r?.error) push(r.error)
          else {
            push(toastText ?? r?.ok ?? 'Готово')
            router.refresh()
          }
        } finally {
          setBusy(false)
        }
      }}
    >
      {busy && <span className="spin" aria-hidden="true" />}
      {children}
    </button>
  )
}

export function PasswordInput({ name = 'password', autoComplete = 'current-password', placeholder, id, minLength, required = true }: { name?: string; autoComplete?: string; placeholder?: string; id?: string; minLength?: number; required?: boolean }) {
  const [show, setShow] = useState(false)
  return (
    <div className="pw-wrap">
      <input className="input" type={show ? 'text' : 'password'} name={name} id={id ?? name} autoComplete={autoComplete} placeholder={placeholder} required={required} minLength={minLength} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Скрыть пароль' : 'Показать пароль'}>
        <Icon name={show ? 'eyeOff' : 'eye'} className="ico-sm" />
      </button>
    </div>
  )
}

export function CopyButton({ text, label = 'Копировать', className = 'btn btn-light btn-sm' }: { text: string; label?: string; className?: string }) {
  const push = useToast()
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          push('Скопировано')
        } catch {
          window.prompt('Скопируйте вручную:', text)
        }
      }}
    >
      <Icon name="copy" className="ico-sm" /> {label}
    </button>
  )
}

/* ------------------------------ загрузка файлов ------------------------------ */
export interface UploadedFile {
  id: string
  name: string
  size: number
}
const human = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} КБ` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} МБ`)

/**
 * Поле загрузки: файлы сразу уходят на /api/upload, в форму попадают их id (скрытые поля `name`).
 * Поддерживает перетаскивание и прогресс.
 */
export function FileUpload({ name = 'files', max = 5, accept, hint, purpose = 'hw', onChange, initial = [] }: { name?: string; max?: number; accept?: string; hint?: string; purpose?: 'hw' | 'staff'; onChange?: (f: UploadedFile[]) => void; initial?: UploadedFile[] }) {
  const [files, setFiles] = useState<UploadedFile[]>(initial)
  const [busy, setBusy] = useState<{ name: string; pct: number } | null>(null)
  const [err, setErr] = useState('')
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => onChange?.(files), [files, onChange])

  const send = (f: File) =>
    new Promise<UploadedFile>((resolve, reject) => {
      const x = new XMLHttpRequest()
      x.open('POST', `/api/upload?purpose=${purpose}`)
      x.upload.onprogress = (e) => e.lengthComputable && setBusy({ name: f.name, pct: Math.round((e.loaded / e.total) * 100) })
      x.onload = () => {
        try {
          const j = JSON.parse(x.responseText)
          if (x.status >= 200 && x.status < 300 && j.id) resolve(j)
          else reject(new Error(j.error || 'Не удалось загрузить файл'))
        } catch {
          reject(new Error('Не удалось загрузить файл'))
        }
      }
      x.onerror = () => reject(new Error('Нет связи с сервером'))
      const fd = new FormData()
      fd.set('file', f)
      x.send(fd)
    })

  async function add(list: FileList | null) {
    if (!list?.length) return
    setErr('')
    for (const f of Array.from(list)) {
      if (files.length >= max) {
        setErr(`Можно прикрепить не больше ${max} файлов`)
        break
      }
      try {
        setBusy({ name: f.name, pct: 0 })
        const up = await send(f)
        setFiles((a) => [...a, up])
      } catch (e) {
        setErr((e as Error).message)
      }
    }
    setBusy(null)
    if (input.current) input.current.value = ''
  }

  return (
    <div className="stack-sm">
      {files.map((f) => (
        <input key={f.id} type="hidden" name={name} value={f.id} />
      ))}
      <label
        className={`dropzone${drag ? ' drag' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          void add(e.dataTransfer.files)
        }}
      >
        <Icon name="upload" />
        <span>
          <b style={{ color: 'var(--ink)' }}>Выберите файлы</b> или перетащите сюда
        </span>
        {hint && <span className="xs">{hint}</span>}
        <input ref={input} type="file" className="sr" multiple={max > 1} accept={accept} onChange={(e) => void add(e.target.files)} aria-label="Прикрепить файлы" />
      </label>
      {busy && (
        <div className="stack-sm small">
          <span className="ellipsis muted">
            Загрузка «{busy.name}»: {busy.pct}%
          </span>
          <div className="progress progress-sm">
            <i style={{ width: `${busy.pct}%` }} />
          </div>
        </div>
      )}
      {err && <div className="form-error">{err}</div>}
      {files.length > 0 && (
        <div className="files">
          {files.map((f) => (
            <span key={f.id} className="file-pill">
              <Icon name="paperclip" className="ico-sm" />
              <span className="ellipsis" style={{ maxWidth: 220 }}>
                {f.name}
              </span>
              <span className="faint xs">{human(f.size)}</span>
              <button type="button" aria-label={`Убрать ${f.name}`} onClick={() => setFiles((a) => a.filter((x) => x.id !== f.id))}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

/* ------------------------------ прочее ------------------------------ */
/** Автоотправка формы фильтров при изменении select. */
export function AutoSubmitSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />
}

/** Показать время пользователя в его часовом поясе (для «сегодня в 14:30»). */
export function LocalTime({ iso }: { iso: string }) {
  const [txt, setTxt] = useState('')
  useEffect(() => {
    const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z')
    setTxt(d.toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }))
  }, [iso])
  return <time dateTime={iso}>{txt || '…'}</time>
}
