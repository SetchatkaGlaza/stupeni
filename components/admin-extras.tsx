'use client'
// Админка: ответы на вопросы, модерация отзывов, рассылка, командная палитра Ctrl+K.
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { answerQuestionAction, broadcastAction, moderateReviewAction, premodAction } from '@/app/actions/community'
import { ActionForm, ConfirmButton, Submit } from './client'
import { Icon, type IconName } from './icons'

/* ---------------------------- ответ на вопрос ---------------------------- */
export function AnswerForm({ id, initial = '' }: { id: number; initial?: string }) {
  const [text, setText] = useState(initial)
  const tpl = ['Хороший вопрос! ', 'Посмотрите ещё раз фрагмент урока с ', 'Пришлите, пожалуйста, скриншот: ']
  return (
    <ActionForm action={answerQuestionAction} className="stack-sm" refresh toast inlineOk={false} onDone={() => setText('')}>
      <input type="hidden" name="id" value={id} />
      <textarea className="textarea" name="answer" rows={3} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ответ увидят все ученики урока, автор вопроса получит уведомление" aria-label="Ответ" />
      <div className="row between wrap-row" style={{ gap: 8 }}>
        <div className="row wrap-row" style={{ gap: 6 }}>
          {tpl.map((t) => (
            <button key={t} type="button" className="chip-btn" onClick={() => setText((s) => (s ? `${s} ${t}` : t))}>
              {t.trim()}
            </button>
          ))}
        </div>
        <Submit className="btn btn-accent btn-sm" disabled={text.trim().length < 2} pendingText="Публикуем…">
          <Icon name="send" className="ico-sm" /> {initial ? 'Обновить ответ' : 'Ответить'}
        </Submit>
      </div>
    </ActionForm>
  )
}

/* ---------------------------- модерация отзыва ---------------------------- */
export function ReviewActions({ id, status, reply }: { id: number; status: 'pending' | 'published' | 'hidden'; reply: string | null }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(reply ?? '')
  return (
    <div className="stack-sm">
      <div className="row wrap-row" style={{ gap: 8 }}>
        {status !== 'published' && (
          <ConfirmButton action={moderateReviewAction} fields={{ id, do: 'publish' }} className="btn btn-ok btn-sm">
            <Icon name="check" className="ico-sm" /> Опубликовать
          </ConfirmButton>
        )}
        {status !== 'hidden' && (
          <ConfirmButton action={moderateReviewAction} fields={{ id, do: 'hide' }} className="btn btn-light btn-sm">
            <Icon name="eyeOff" className="ico-sm" /> Скрыть
          </ConfirmButton>
        )}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <Icon name="chat" className="ico-sm" /> {reply ? 'Изменить ответ' : 'Ответить публично'}
        </button>
      </div>
      {open && (
        <ActionForm action={moderateReviewAction} className="stack-sm" refresh toast inlineOk={false} onDone={() => setOpen(false)}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="do" value={status === 'pending' ? 'publish' : 'reply'} />
          <textarea className="textarea" name="reply" rows={3} maxLength={1500} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ответ школы покажется под отзывом на странице курса" />
          <div className="row" style={{ gap: 8 }}>
            <Submit className="btn btn-accent btn-sm" pendingText="Сохраняем…">
              {status === 'pending' ? 'Ответить и опубликовать' : 'Сохранить ответ'}
            </Submit>
            <button type="button" className="btn btn-light btn-sm" onClick={() => setOpen(false)}>
              Отмена
            </button>
          </div>
        </ActionForm>
      )}
    </div>
  )
}

export function PremodToggle({ on }: { on: boolean }) {
  const [v, setV] = useState(on)
  return (
    <ActionForm action={premodAction} className="" toast refresh inlineOk={false}>
      <label className="switch-row">
        <input
          type="checkbox"
          name="premod"
          checked={v}
          onChange={(e) => {
            setV(e.target.checked)
            const f = e.currentTarget.form
            setTimeout(() => f?.requestSubmit(), 0)
          }}
        />
        <span className="switch" aria-hidden="true" />
        <span>Премодерация новых отзывов</span>
      </label>
    </ActionForm>
  )
}

/* ---------------------------- рассылка ---------------------------- */
type Seg = { k: string; t: string }
export function BroadcastForm({ courses, segments, matrix, tg, mail }: { courses: { id: number; title: string; color: string }[]; segments: Seg[]; matrix: Record<string, number>; tg: boolean; mail: boolean }) {
  const [course, setCourse] = useState(0)
  const [seg, setSeg] = useState('active')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [url, setUrl] = useState('')
  const [ch, setCh] = useState<Record<string, boolean>>({ tg: tg, email: false })
  const [sure, setSure] = useState(false)
  const n = matrix[`${course}:${seg}`] ?? 0
  const ready = title.trim().length >= 3 && n > 0
  useEffect(() => setSure(false), [course, seg, title, body, url])
  const courseTitle = courses.find((c) => c.id === course)?.title
  const presets = [
    { t: 'Новый урок', title: 'Вышел новый урок', body: 'В курсе появился новый урок. Загляните, пока тема свежая!' },
    { t: 'Эфир', title: 'Прямой эфир с автором в четверг в 19:00', body: 'Разберём ваши вопросы и домашние задания. Ссылка придёт за час до начала.' },
    { t: 'Напоминание', title: 'Вы давно не заходили', body: 'Курс ждёт вас: продолжите с того места, где остановились. 15 минут в день достаточно.', seg: 'inactive', url: '/learn' },
    { t: 'Поздравление', title: 'Поздравляем с окончанием курса!', body: 'Сертификат уже в кабинете. Будем рады вашему отзыву: он помогает другим выбрать курс.', seg: 'completed', url: '/learn/certificates' },
  ] as { t: string; title: string; body: string; seg?: string; url?: string }[]
  return (
    <div className="bc-grid">
      <ActionForm
        action={broadcastAction}
        className="card stack"
        refresh
        toast
        onDone={() => {
          setTitle('')
          setBody('')
          setUrl('')
          setSure(false)
        }}
      >
        <div className="bc-row">
          <div className="field">
            <label htmlFor="bc-course">Кому</label>
            <select id="bc-course" name="course" className="select" value={course} onChange={(e) => setCourse(Number(e.target.value))}>
              <option value={0}>Все курсы школы</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="bc-seg">Сегмент</label>
            <select id="bc-seg" name="segment" className="select" value={seg} onChange={(e) => setSeg(e.target.value)}>
              {segments.map((s) => (
                <option key={s.k} value={s.k}>
                  {s.t} ({matrix[`${course}:${s.k}`] ?? 0})
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="bc-reach">
          <Icon name="users" />
          <span>
            Получат <b>{n}</b> {n % 10 === 1 && n % 100 !== 11 ? 'ученик' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'ученика' : 'учеников'}
          </span>
        </div>
        <div className="row wrap-row" style={{ gap: 6 }}>
          <span className="xs muted">Шаблоны:</span>
          {presets.map((p) => (
            <button key={p.t} type="button" className="chip-btn" onClick={() => {
                setTitle(p.title)
                setBody(p.body)
                if (p.seg) setSeg(p.seg)
                if (p.url) setUrl(p.url)
              }}
            >
              {p.t}
            </button>
          ))}
        </div>
        <div className="field">
          <label htmlFor="bc-title">Заголовок</label>
          <input id="bc-title" name="title" className="input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Коротко и по делу" />
        </div>
        <div className="field">
          <label htmlFor="bc-body">Текст</label>
          <textarea id="bc-body" name="body" className="textarea" rows={4} maxLength={1500} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Подробности: что, когда, что сделать" />
          <span className="xs muted">{body.length} / 1500</span>
        </div>
        <div className="field">
          <label htmlFor="bc-url">Ссылка (необязательно)</label>
          <input id="bc-url" name="url" className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="/learn или https://…" />
        </div>
        <fieldset className="bc-ch">
          <legend>Каналы</legend>
          <label className="bc-chk on">
            <input type="checkbox" checked disabled />
            <Icon name="bell" className="ico-sm" /> Кабинет
          </label>
          <label className={`bc-chk${ch.tg ? ' on' : ''}${tg ? '' : ' off'}`} title={tg ? '' : 'Бот не подключён: TELEGRAM_BOT_TOKEN'}>
            <input type="checkbox" name="channels" value="tg" checked={!!ch.tg} disabled={!tg} onChange={(e) => setCh({ ...ch, tg: e.target.checked })} />
            <Icon name="telegram" className="ico-sm" /> Telegram
          </label>
          <label className={`bc-chk${ch.email ? ' on' : ''}${mail ? '' : ' off'}`} title={mail ? '' : 'Почта не настроена: SMTP_URL'}>
            <input type="checkbox" name="channels" value="email" checked={!!ch.email} disabled={!mail} onChange={(e) => setCh({ ...ch, email: e.target.checked })} />
            <Icon name="mail" className="ico-sm" /> Почта
          </label>
        </fieldset>
        {(!tg || !mail) && <p className="xs muted">{!tg && !mail ? 'Telegram и почта' : !tg ? 'Telegram' : 'Почта'} не настроены на этом сервере: сообщение придёт в кабинет. Ученики, отключившие уведомления, получат его только в кабинете.</p>}
        <div className="row wrap-row" style={{ gap: 10 }}>
          {sure ? (
            <>
              <Submit className="btn btn-accent" pendingText="Отправляем…">
                <Icon name="send" className="ico-sm" /> Да, отправить {n}
              </Submit>
              <button type="button" className="btn btn-light" onClick={() => setSure(false)}>
                Отмена
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-accent" disabled={!ready} onClick={() => setSure(true)}>
              <Icon name="megaphone" className="ico-sm" /> Отправить рассылку
            </button>
          )}
        </div>
      </ActionForm>

      <aside className="bc-preview" aria-label="Предпросмотр">
        <span className="eyebrow">Так увидит ученик</span>
        <div className="bc-inapp">
          <span className="bc-ico">
            <Icon name="megaphone" />
          </span>
          <div className="grow" style={{ minWidth: 0 }}>
            <b>{title || 'Заголовок рассылки'}</b>
            <p>{body || 'Текст сообщения появится здесь.'}</p>
            <span className="xs muted">только что{courseTitle ? ` · ${courseTitle}` : ''}</span>
          </div>
        </div>
        <div className="bc-tg">
          <div className="bc-tg-head">
            <Icon name="telegram" className="ico-sm" /> Бот школы
          </div>
          <div className="bc-tg-msg">
            <b>{title || 'Заголовок рассылки'}</b>
            {body && <p>{body}</p>}
            {url && <span className="bc-tg-btn">Открыть</span>}
          </div>
        </div>
      </aside>
    </div>
  )
}

/* ---------------------------- командная палитра Ctrl+K ---------------------------- */
interface Hit {
  kind: string
  title: string
  sub: string
  href: string
}
const KIND: Record<string, { icon: IconName; label: string }> = {
  page: { icon: 'arrowRight', label: 'Раздел' },
  action: { icon: 'zap', label: 'Действие' },
  student: { icon: 'user', label: 'Ученик' },
  order: { icon: 'cart', label: 'Заказ' },
  course: { icon: 'layers', label: 'Курс' },
  lesson: { icon: 'playCircle', label: 'Урок' },
  cert: { icon: 'award', label: 'Сертификат' },
}

export function CommandPalette({ admin }: { admin: boolean }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[]>([])
  const [i, setI] = useState(0)
  const [loading, setLoading] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const router = useRouter()

  const pages: Hit[] = useMemo(
    () =>
      [
        admin && { kind: 'page', title: 'Дашборд', sub: 'Выручка, ученики, воронка', href: '/admin' },
        { kind: 'page', title: 'Проверка заданий', sub: 'Очередь домашних заданий', href: '/admin/homework' },
        { kind: 'page', title: 'Вопросы к урокам', sub: 'Ответы ученикам', href: '/admin/questions' },
        { kind: 'page', title: 'Ученики', sub: 'Список, прогресс, доступы', href: '/admin/students' },
        admin && { kind: 'page', title: 'Заказы', sub: 'Оплаты и возвраты', href: '/admin/orders' },
        admin && { kind: 'page', title: 'Отзывы', sub: 'Модерация и ответы', href: '/admin/reviews' },
        admin && { kind: 'page', title: 'Рассылка', sub: 'Сообщение ученикам курса', href: '/admin/broadcast' },
        admin && { kind: 'page', title: 'Курсы', sub: 'Программа, тарифы, уроки', href: '/admin/courses' },
        admin && { kind: 'page', title: 'Промокоды', sub: 'Скидки и лимиты', href: '/admin/promos' },
        admin && { kind: 'page', title: 'Команда', sub: 'Кураторы и администраторы', href: '/admin/team' },
        admin && { kind: 'page', title: 'Настройки', sub: 'Школа, оплата, Telegram', href: '/admin/settings' },
        admin && { kind: 'action', title: 'Выгрузить заказы в CSV', sub: 'Для бухгалтерии', href: '/admin/orders/export' },
        admin && { kind: 'action', title: 'Написать ученикам', sub: 'Новая рассылка', href: '/admin/broadcast' },
        { kind: 'action', title: 'Открыть сайт школы', sub: 'Главная страница', href: '/' },
        { kind: 'action', title: 'Кабинет ученика', sub: 'Как видит ученик', href: '/learn' },
      ].filter(Boolean) as Hit[],
    [admin],
  )

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
        e.preventDefault()
        setOpen((o) => !o)
      }
      if (e.key === 'Escape') setOpen(false)
    }
    const fromButton = () => setOpen(true)
    window.addEventListener('keydown', on)
    window.addEventListener('stupeni:palette', fromButton)
    return () => {
      window.removeEventListener('keydown', on)
      window.removeEventListener('stupeni:palette', fromButton)
    }
  }, [])

  useEffect(() => {
    if (open) {
      setQ('')
      setI(0)
      setTimeout(() => input.current?.focus(), 10)
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = ''
      }
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const term = q.trim()
    if (term.length < 2) {
      setHits([])
      setLoading(false)
      return
    }
    setLoading(true)
    const ctl = new AbortController()
    const t = setTimeout(() => {
      fetch(`/api/admin/search?q=${encodeURIComponent(term)}`, { signal: ctl.signal })
        .then((r) => (r.ok ? r.json() : { hits: [] }))
        .then((j: { hits: Hit[] }) => {
          setHits(j.hits)
          setLoading(false)
        })
        .catch(() => {})
    }, 160)
    return () => {
      clearTimeout(t)
      ctl.abort()
    }
  }, [q, open])

  const term = q.trim().toLowerCase()
  const pageHits = term ? pages.filter((p) => p.title.toLowerCase().includes(term) || p.sub.toLowerCase().includes(term)) : pages
  const all = [...pageHits, ...hits]
  useEffect(() => setI(0), [q, hits.length])
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [i])

  const go = (h: Hit | undefined) => {
    if (!h) return
    setOpen(false)
    if (h.href.startsWith('/admin/orders/export') || h.href.startsWith('/cert/')) window.open(h.href, h.href.startsWith('/cert/') ? '_blank' : '_self')
    else router.push(h.href)
  }

  if (!open) return null
  let lastKind = ''
  return (
    <div className="cmdk-scrim" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="cmdk" role="dialog" aria-modal="true" aria-label="Быстрый переход">
        <div className="cmdk-input">
          <Icon name="search" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Ученик, email, №заказа, курс, урок, ST-код…"
            aria-label="Поиск"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmdk-list"
            aria-activedescendant={all[i] ? `cmdk-${i}` : undefined}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') (e.preventDefault(), setI((x) => Math.min(all.length - 1, x + 1)))
              if (e.key === 'ArrowUp') (e.preventDefault(), setI((x) => Math.max(0, x - 1)))
              if (e.key === 'Enter') (e.preventDefault(), go(all[i]))
            }}
          />
          {loading && <span className="spin" aria-hidden="true" />}
          <kbd>Esc</kbd>
        </div>
        <ul className="cmdk-list" id="cmdk-list" role="listbox" ref={listRef}>
          {all.length === 0 && <li className="cmdk-empty">{term.length < 2 ? 'Начните вводить…' : loading ? 'Ищем…' : 'Ничего не нашлось'}</li>}
          {all.map((h, n) => {
            const group = h.kind === 'page' || h.kind === 'action' ? (h.kind === 'page' ? 'Разделы' : 'Действия') : 'Найдено'
            const head = group !== lastKind ? group : null
            lastKind = group
            const k = KIND[h.kind] ?? KIND.page!
            return (
              <li key={`${h.kind}-${h.href}-${n}`} role="presentation">
                {head && <div className="cmdk-group">{head}</div>}
                <Link
                  href={h.href}
                  id={`cmdk-${n}`}
                  role="option"
                  aria-selected={n === i}
                  className="cmdk-item"
                  onMouseMove={() => n !== i && setI(n)}
                  onClick={(e) => {
                    e.preventDefault()
                    go(h)
                  }}
                >
                  <span className={`cmdk-ico k-${h.kind}`}>
                    <Icon name={k.icon} className="ico-sm" />
                  </span>
                  <span className="grow" style={{ minWidth: 0 }}>
                    <b className="ellipsis">{h.title}</b>
                    <span className="xs muted ellipsis">{h.sub}</span>
                  </span>
                  <span className="cmdk-kind">{k.label}</span>
                </Link>
              </li>
            )
          })}
        </ul>
        <div className="cmdk-foot">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> выбор
          </span>
          <span>
            <kbd>Enter</kbd> открыть
          </span>
          <span>
            <kbd>Ctrl</kbd>
            <kbd>K</kbd> открыть или закрыть
          </span>
        </div>
      </div>
    </div>
  )
}

export function PaletteButton() {
  return (
    <button type="button" className="cmdk-btn" onClick={() => window.dispatchEvent(new Event('stupeni:palette'))} aria-label="Быстрый поиск (Ctrl+K)">
      <Icon name="search" className="ico-sm" />
      <span className="hide-s">Поиск</span>
      <kbd className="hide-s">Ctrl K</kbd>
    </button>
  )
}
