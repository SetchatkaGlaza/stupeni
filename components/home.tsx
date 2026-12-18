'use client'
// Живые элементы публичного сайта: появление блоков при прокрутке, счётчики, макет продукта в hero, фильтр курсов.
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon, type IconName } from './icons'

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Блоки с классом .reveal плавно появляются, когда доходят до экрана. Без JS всё видно сразу. */
export function RevealObserver() {
  const path = usePathname()
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('.reveal:not(.in)'))
    if (reduced() || !('IntersectionObserver' in window)) {
      els.forEach((e) => e.classList.add('in'))
      return
    }
    document.documentElement.classList.add('rv')
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('in')
            io.unobserve(e.target)
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    )
    els.forEach((e) => io.observe(e))
    return () => io.disconnect()
  }, [path])
  return null
}

/** Число «набегает» от нуля, когда счётчик появляется на экране. На сервере рендерится итоговое значение. */
export function CountUp({ to, suffix = '', duration = 1400 }: { to: number; suffix?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [v, setV] = useState(to)
  useEffect(() => {
    const el = ref.current
    if (!el || reduced() || to <= 0) return
    const r = el.getBoundingClientRect()
    if (r.top < window.innerHeight && r.bottom > 0) return // уже на экране при загрузке: не дёргаем
    setV(0)
    let raf = 0
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return
      io.disconnect()
      const t0 = performance.now()
      const tick = (t: number) => {
        const k = Math.min(1, (t - t0) / duration)
        setV(Math.round(to * (1 - Math.pow(1 - k, 3))))
        if (k < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    })
    io.observe(el)
    return () => {
      io.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [to, duration])
  return (
    <span ref={ref} className="num">
      {v.toLocaleString('ru-RU')}
      {suffix}
    </span>
  )
}

const TOASTS: { i: IconName; t: string; d: string; tone: string }[] = [
  { i: 'checkCircle', t: 'Задание принято', d: 'Куратор: «Отличный свет и композиция!»', tone: 'ok' },
  { i: 'quiz', t: 'Тест пройден на 100%', d: '+30 баллов к ступени', tone: 'violet' },
  { i: 'unlock', t: 'Открыт новый урок', d: 'Уведомление пришло в Telegram', tone: 'info' },
  { i: 'flame', t: '7 дней подряд', d: 'Серия продолжается, так держать', tone: 'accent' },
  { i: 'award', t: 'Сертификат готов', d: 'PDF и QR-код для проверки', tone: 'accent' },
]

/** Макет продукта в hero: плеер с прогрессом, ступень ученика и сменяющиеся уведомления. */
export function HeroLive({ cover, course, lessons }: { cover: string | null; course: string; lessons: string[] }) {
  const [l1, l2, l3] = [lessons[0] ?? 'Вводный урок', lessons[1] ?? 'Первая практика', lessons[2] ?? 'Задание с проверкой']
  const [i, setI] = useState(0)
  useEffect(() => {
    if (reduced()) return
    const t = setInterval(() => setI((x) => (x + 1) % TOASTS.length), 2800)
    return () => clearInterval(t)
  }, [])
  const toast = TOASTS[i]!
  return (
    <div className="hl" aria-hidden="true">
      <svg className="hl-stairs" viewBox="0 0 400 300" preserveAspectRatio="xMaxYMax meet">
        <defs>
          <linearGradient id="hlg" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#ff5a1f" stopOpacity=".05" />
            <stop offset="1" stopColor="#ff5a1f" stopOpacity=".28" />
          </linearGradient>
        </defs>
        <path d="M0 300V250h80v-50h80v-50h80v-50h80V50h80v250z" fill="url(#hlg)" />
      </svg>
      <div className="hl-dots" />

      <div className="hl-player">
        <div className="hl-cover">
          {cover && <Image src={cover} alt="" fill sizes="(max-width: 960px) 80vw, 380px" priority />}
          <span className="hl-play">
            <Icon name="play" />
          </span>
          <span className="hl-time">07:42 / 18:00</span>
          <span className="hl-speed">1,5×</span>
        </div>
        <div className="hl-bar">
          <i />
        </div>
        <div className="hl-body">
          <span className="xs muted">{course}</span>
          <b>{l2}</b>
          <ul>
            <li className="done">
              <Icon name="check" /> {l1}
            </li>
            <li className="cur">
              <Icon name="play" /> {l2}
            </li>
            <li>
              <Icon name="lock" /> {l3}
            </li>
          </ul>
        </div>
      </div>

      <div className="hl-level">
        <span className="xs muted">Ваша ступень</span>
        <div className="hl-level-row">
          <b>4</b>
          <div className="hl-steps">
            {[1, 2, 3, 4, 5].map((n) => (
              <i key={n} className={n <= 4 ? 'on' : ''} style={{ height: 8 + n * 7 }} />
            ))}
          </div>
        </div>
        <span className="xs">1 240 баллов · до 5-й ещё 260</span>
      </div>

      <div className="hl-streak">
        <Icon name="flame" /> <b>7</b> дней подряд
      </div>

      <div className="hl-toast-slot">
        <div key={i} className={`hl-toast tone-${toast.tone}`}>
          <span className="hl-toast-ico">
            <Icon name={toast.i} />
          </span>
          <span>
            <b>{toast.t}</b>
            <span className="xs muted">{toast.d}</span>
          </span>
        </div>
      </div>
    </div>
  )
}

/** Фильтр карточек по категориям. Карточки рендерятся на сервере, здесь только скрываем лишние. */
export function CourseFilter({ cats, children }: { cats: { id: string; label: string; n: number }[]; children: ReactNode }) {
  const [cat, setCat] = useState('all')
  const grid = useRef<HTMLDivElement>(null)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    grid.current?.querySelectorAll<HTMLElement>('[data-cat]').forEach((el) => {
      const show = cat === 'all' || el.dataset.cat === cat
      el.hidden = !show
      if (show) {
        el.classList.remove('pop')
        void el.offsetWidth
        el.classList.add('pop')
      }
    })
  }, [cat])
  const total = cats.reduce((s, c) => s + c.n, 0)
  return (
    <>
      {cats.length > 1 && (
        <div className="chips" role="tablist" aria-label="Категории курсов">
          {[{ id: 'all', label: 'Все', n: total }, ...cats].map((c) => (
            <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} className={`chip${cat === c.id ? ' on' : ''}`} onClick={() => setCat(c.id)}>
              {c.label} <span>{c.n}</span>
            </button>
          ))}
        </div>
      )}
      <div ref={grid} className="course-grid">
        {children}
      </div>
    </>
  )
}
