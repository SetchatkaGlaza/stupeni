'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Icon } from './icons'

/** Липкая навигация по разделам страницы курса с подсветкой текущего раздела. */
export function CourseNav({ items }: { items: { id: string; label: string }[] }) {
  const [active, setActive] = useState(items[0]?.id ?? '')
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter(Boolean) as HTMLElement[]
    if (!('IntersectionObserver' in window) || !els.length) return
    const seen = new Map<string, boolean>()
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting)
        const first = items.find((i) => seen.get(i.id))
        if (first) setActive(first.id)
      },
      { rootMargin: '-130px 0px -55% 0px' },
    )
    els.forEach((e) => io.observe(e))
    return () => io.disconnect()
  }, [items])
  return (
    <nav className="cnav" aria-label="Разделы курса">
      <div className="wrap cnav-in">
        {items.map((i) => (
          <a key={i.id} href={`#${i.id}`} className={active === i.id ? 'on' : undefined} aria-current={active === i.id ? 'true' : undefined}>
            {i.label}
          </a>
        ))}
      </div>
    </nav>
  )
}

/**
 * Нижняя панель покупки: появляется, когда карточка цены в шапке ушла из вида,
 * и прячется, пока на экране блок тарифов (там свои кнопки).
 */
export function StickyBuy({ title, price, old, href, cta, note }: { title: string; price: string; old?: string | null; href: string; cta: string; note: string }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const hero = document.querySelector('.ch2')
    if (!hero || !('IntersectionObserver' in window)) return
    // Панель не нужна, пока видна шапка с ценой, блок тарифов, финальный CTA или подвал.
    const blockers = ['#tariffs', '.cta-course', '.site-footer'].map((q) => document.querySelector(q)).filter(Boolean) as Element[]
    const visible = new Map<Element, boolean>([[hero, true]])
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) visible.set(e.target, e.isIntersecting)
      setShow(![...visible.values()].some(Boolean))
    })
    ;[hero, ...blockers].forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])
  return (
    <div className={`sbuy${show ? ' on' : ''}`} aria-hidden={!show}>
      <div className="wrap sbuy-in">
        <div className="sbuy-t">
          <b>{title}</b>
          <span className="xs muted">{note}</span>
        </div>
        <div className="sbuy-p">
          <span className="xs muted">от</span> <b>{price}</b>
          {old && <s className="xs muted">{old}</s>}
        </div>
        <Link href={href} className="btn btn-accent" tabIndex={show ? 0 : -1}>
          {cta} <Icon name="arrowRight" className="ico-sm" />
        </Link>
      </div>
    </div>
  )
}
