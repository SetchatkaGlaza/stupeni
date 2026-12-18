// Серверные UI-примитивы: бейджи статусов, звёзды, аватар, прогресс, пустые состояния, карточка курса.
import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { CATEGORIES, HW_STATUS, LEVELS, ORDER_STATUS, initials, minutes, pl, rub } from '@/lib/format'
import type { CourseCard as TCourseCard } from '@/lib/school'
import { Icon, LogoMark, type IconName } from './icons'

export function Logo({ href = '/', name = 'Ступени' }: { href?: string; name?: string }) {
  return (
    <Link href={href} className="logo" aria-label={`${name}: на главную`}>
      <LogoMark />
      <span>{name}</span>
    </Link>
  )
}

export function Stars({ value, size }: { value: number; size?: number }) {
  return (
    <span className="stars" aria-label={`Оценка ${value} из 5`} role="img">
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} name="star" className={i <= Math.round(value) ? '' : 'off'} width={size} height={size} />
      ))}
    </span>
  )
}

export function Avatar({ name, src, size = '' }: { name: string; src?: string | null; size?: '' | 'sm' | 'lg' }) {
  const cls = `avatar${size ? ` avatar-${size}` : ''}`
  if (src) return <Image src={src} alt="" width={64} height={64} className={cls} />
  // мягкий цвет из имени, чтобы аватары различались
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360
  return (
    <span className={cls} style={{ background: `hsl(${hue} 70% 94%)`, color: `hsl(${hue} 45% 32%)` }} aria-hidden="true">
      {initials(name) || '?'}
    </span>
  )
}

export function Progress({ value, ok, small, label }: { value: number; ok?: boolean; small?: boolean; label?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)))
  return (
    <div className={`progress${ok || v >= 100 ? ' ok' : ''}${small ? ' progress-sm' : ''}`} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? 'Прогресс'}>
      <i style={{ width: `${v}%` }} />
    </div>
  )
}

export function Ring({ value, color }: { value: number; color?: string }) {
  const v = Math.round(value)
  return <span className="ring" data-label={`${v}%`} style={{ ['--p' as string]: v, ['--c' as string]: color ?? (v >= 100 ? 'var(--ok)' : 'var(--accent)') }} role="img" aria-label={`Пройдено ${v}%`} />
}

const HW_CLS: Record<string, string> = { submitted: 'badge-info', revision: 'badge-warn', accepted: 'badge-ok' }
export function HwBadge({ status }: { status: string }) {
  return <span className={`badge badge-dot ${HW_CLS[status] ?? ''}`}>{HW_STATUS[status] ?? status}</span>
}
const ORDER_CLS: Record<string, string> = { pending: 'badge-warn', paid: 'badge-ok', failed: 'badge-err', refunded: 'badge-info', canceled: '' }
export function OrderBadge({ status }: { status: string }) {
  return <span className={`badge badge-dot ${ORDER_CLS[status] ?? ''}`}>{ORDER_STATUS[status] ?? status}</span>
}

export function Empty({ icon = 'inbox', title, children, action }: { icon?: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-ico">
        <Icon name={icon} />
      </div>
      <h3>{title}</h3>
      {children && <p style={{ maxWidth: 420 }}>{children}</p>}
      {action && <div className="mt-8">{action}</div>}
    </div>
  )
}

export function PageHead({ title, sub, back, actions }: { title: ReactNode; sub?: ReactNode; back?: { href: string; label: string }; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div className="grow">
        {back && (
          <Link href={back.href} className="back">
            <Icon name="arrowLeft" className="ico-sm" /> {back.label}
          </Link>
        )}
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {actions && <div className="row wrap-row">{actions}</div>}
    </div>
  )
}

export function Price({ price, old }: { price: number; old?: number | null }) {
  return (
    <span className="price num">
      {rub(price)}
      {old && old > price ? <s>{rub(old)}</s> : null}
    </span>
  )
}

export function CourseCard({ c, priority = false, href }: { c: TCourseCard; priority?: boolean; href?: string }) {
  const link = href ?? `/courses/${c.slug}`
  return (
    <article className="course-card card-hover rowlink-wrap" style={{ ['--c' as string]: c.color }}>
      <div className="cover">
        {c.cover && <Image src={c.cover} alt="" fill sizes="(max-width: 640px) 100vw, (max-width: 1100px) 50vw, 380px" priority={priority} />}
        <div className="badges">
          <span className="badge">{CATEGORIES[c.category] ?? c.category}</span>
          {c.old_price && c.old_price > c.min_price && <span className="badge badge-accent">−{Math.round((1 - c.min_price / c.old_price) * 100)}%</span>}
        </div>
      </div>
      <div className="body">
        <div className="meta">
          <span>
            <span className="color-dot" style={{ background: c.color }} /> {LEVELS[c.level] ?? c.level}
          </span>
          <span>
            <Icon name="book" className="ico-sm" /> {pl(c.lessons, 'урок', 'урока', 'уроков')}
          </span>
          <span>
            <Icon name="clock" className="ico-sm" /> {minutes(c.minutes)}
          </span>
        </div>
        <h3>
          <Link href={link} className="rowlink">
            {c.title}
          </Link>
        </h3>
        <p className="muted small clamp-2">{c.subtitle}</p>
        <div className="foot">
          <span>
            <small className="muted xs">от </small>
            <Price price={c.min_price} old={c.old_price} />
          </span>
          {c.rating ? (
            <span className="row small" style={{ gap: 6 }}>
              <Icon name="star" className="ico-sm" style={{ color: '#f5a524' }} />
              <b>{String(c.rating).replace('.', ',')}</b>
              <span className="muted">({c.reviews})</span>
            </span>
          ) : (
            <span className="badge badge-info">Новый</span>
          )}
        </div>
      </div>
    </article>
  )
}

export function Kpi({ label, value, delta, icon, hint }: { label: string; value: ReactNode; delta?: number | null; icon?: IconName; hint?: ReactNode }) {
  return (
    <div className="kpi">
      <div className="k-label">
        {icon && <Icon name={icon} className="ico-sm" />} {label}
      </div>
      <div className="k-value num">{value}</div>
      {delta !== undefined && delta !== null ? (
        <span className={`delta ${delta >= 0 ? 'up' : 'down'}`}>
          {delta >= 0 ? '↑' : '↓'} {Math.abs(delta)}% <span className="muted" style={{ fontWeight: 400 }}>к прошлому периоду</span>
        </span>
      ) : (
        hint && <span className="xs muted">{hint}</span>
      )}
    </div>
  )
}

/** Изменение в процентах для KPI. */
export const deltaPct = (cur: number, prev: number) => (prev ? Math.round(((cur - prev) / prev) * 100) : cur ? 100 : null)
