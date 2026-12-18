'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { celebrationSeenAction } from '@/app/actions/learn'
import { Icon } from './icons'

const COLORS = ['#ff5a1f', '#ffb547', '#7c5cff', '#22c55e', '#2f6bff', '#ff8fb1']

/** Лёгкое конфетти на canvas без зависимостей. Уважает prefers-reduced-motion. */
export function confetti({ count = 140, spread = 1, y = 0.35 }: { count?: number; spread?: number; y?: number } = {}) {
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const cv = document.createElement('canvas')
  cv.className = 'confetti-canvas'
  cv.setAttribute('aria-hidden', 'true')
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const W = window.innerWidth
  const H = window.innerHeight
  cv.width = W * dpr
  cv.height = H * dpr
  document.body.appendChild(cv)
  const ctx = cv.getContext('2d')
  if (!ctx) return cv.remove()
  ctx.scale(dpr, dpr)
  const parts = Array.from({ length: count }, (_, i) => {
    const side = i % 2 ? 1 : -1
    const a = (-Math.PI / 2) + side * (0.25 + Math.random() * 0.75) * spread
    const v = 9 + Math.random() * 9
    return {
      x: W / 2 + side * Math.random() * 40,
      y: H * y + 40,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 4,
      w: 6 + Math.random() * 6,
      h: 8 + Math.random() * 8,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      c: COLORS[i % COLORS.length]!,
      round: Math.random() < 0.3,
    }
  })
  const t0 = performance.now()
  const tick = (t: number) => {
    const k = (t - t0) / 1000
    ctx.clearRect(0, 0, W, H)
    for (const p of parts) {
      p.vy += 0.32
      p.vx *= 0.985
      p.vy *= 0.985
      p.x += p.vx
      p.y += p.vy
      p.r += p.vr
      ctx.save()
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, k - 1.8) / 0.9)
      ctx.translate(p.x, p.y)
      ctx.rotate(p.r)
      ctx.fillStyle = p.c
      if (p.round) {
        ctx.beginPath()
        ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2)
        ctx.fill()
      } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 2)
      ctx.restore()
    }
    if (k < 2.8) requestAnimationFrame(tick)
    else cv.remove()
  }
  requestAnimationFrame(tick)
}

/** Конфетти один раз при открытии страницы (например, после получения сертификата). */
export function ConfettiOnMount({ big = false }: { big?: boolean }) {
  useEffect(() => {
    const t = setTimeout(() => confetti({ count: big ? 220 : 120 }), 250)
    return () => clearTimeout(t)
  }, [big])
  return null
}

interface Ach {
  code: string
  title: string
  text: string
  icon: string
}

/** Всплывающая карточка нового достижения или уровня. Показывается один раз. */
export function CelebrationPopup({ achievements, level }: { achievements: Ach[]; level: { n: number; name: string; code: string } | null }) {
  const [open, setOpen] = useState(achievements.length > 0 || !!level)
  const sent = useRef(false)
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open || sent.current) return
    sent.current = true
    const codes = [...achievements.map((a) => a.code), ...(level ? [level.code] : [])]
    celebrationSeenAction(codes).catch(() => {})
    const t = setTimeout(() => confetti(), 200)
    btn.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, achievements, level])
  if (!open) return null
  const top = achievements[0]
  const more = achievements.length - 1
  return (
    <div className="celebrate" role="dialog" aria-modal="true" aria-labelledby="celebrate-title" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="celebrate-card">
        <div className="celebrate-medal">
          <span className="celebrate-rays" aria-hidden />
          {top ? <Icon name={top.icon} /> : <b>{level!.n}</b>}
        </div>
        <span className="eyebrow" style={{ marginBottom: 0 }}>
          {top ? 'Новое достижение' : 'Новая ступень'}
        </span>
        <h2 id="celebrate-title">{top ? top.title : `Ступень ${level!.n}: ${level!.name}`}</h2>
        <p className="muted">{top ? top.text : 'Вы поднялись на новый уровень. Так держать!'}</p>
        {top && (level || more > 0) && (
          <div className="celebrate-extra">
            {level && (
              <span className="badge badge-accent">
                <Icon name="stairs" className="ico-sm" /> Ступень {level.n}: {level.name}
              </span>
            )}
            {more > 0 && <span className="badge">и ещё {more === 1 ? '1 достижение' : `${more} ${more < 5 ? 'достижения' : 'достижений'}`}</span>}
          </div>
        )}
        <div className="row wrap-row" style={{ justifyContent: 'center' }}>
          <button ref={btn} type="button" className="btn btn-accent" onClick={() => setOpen(false)}>
            Отлично!
          </button>
          <Link href="/learn/achievements" className="btn btn-ghost" onClick={() => setOpen(false)}>
            Все достижения
          </Link>
        </div>
      </div>
    </div>
  )
}
