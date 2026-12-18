'use client'
// Оболочка кабинета ученика и админки: боковое меню (десктоп), верхняя панель, нижний таб-бар и меню «Ещё» (мобильный).
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { logoutAction } from '@/app/actions/auth'
import { CommandPalette, PaletteButton } from './admin-extras'
import { ThemeToggle } from './theme'
import { Icon, LogoMark, type IconName } from './icons'

export interface ShellUser {
  name: string
  email: string
  role: 'student' | 'curator' | 'admin'
}
interface Item {
  href: string
  label: string
  icon: IconName
  count?: number
  /** показывать во вкладках нижнего таб-бара на мобильном */
  tab?: boolean
  group?: string
  exact?: boolean
}

const ROLE: Record<ShellUser['role'], string> = { student: 'Ученик', curator: 'Куратор', admin: 'Администратор' }

type Counts = { unread: number; revision: number; queue: number; questions?: number; reviews?: number }
function items(area: 'learn' | 'admin', role: ShellUser['role'], c: Counts): Item[] {
  if (area === 'learn')
    return [
      { href: '/learn', label: 'Обучение', icon: 'home', tab: true, exact: true },
      { href: '/learn/homework', label: 'Задания', icon: 'homework', count: c.revision, tab: true },
      { href: '/learn/certificates', label: 'Сертификаты', icon: 'award', tab: true },
      { href: '/learn/achievements', label: 'Достижения', icon: 'trophy' },
      { href: '/learn/notes', label: 'Заметки', icon: 'note' },
      { href: '/learn/notifications', label: 'Уведомления', icon: 'bell', count: c.unread },
      { href: '/learn/profile', label: 'Профиль', icon: 'user', tab: true },
      { href: '/courses', label: 'Каталог курсов', icon: 'grid', group: 'Школа' },
      ...(role !== 'student' ? [{ href: role === 'admin' ? '/admin' : '/admin/homework', label: 'Админка', icon: 'settings' as IconName, group: 'Школа' }] : []),
    ]
  const admin = role === 'admin'
  return [
    ...(admin ? [{ href: '/admin', label: 'Дашборд', icon: 'chart' as IconName, tab: true, exact: true }] : []),
    { href: '/admin/homework', label: 'Проверка заданий', icon: 'homework', count: c.queue, tab: true },
    { href: '/admin/questions', label: 'Вопросы', icon: 'question', count: c.questions },
    { href: '/admin/students', label: 'Ученики', icon: 'users', tab: true },
    ...(admin
      ? [
          { href: '/admin/orders', label: 'Заказы', icon: 'cart' as IconName, tab: true },
          { href: '/admin/reviews', label: 'Отзывы', icon: 'star' as IconName, count: c.reviews },
          { href: '/admin/broadcast', label: 'Рассылка', icon: 'megaphone' as IconName },
          { href: '/admin/courses', label: 'Курсы', icon: 'layers' as IconName, group: 'Контент' },
          { href: '/admin/promos', label: 'Промокоды', icon: 'tag' as IconName, group: 'Контент' },
          { href: '/admin/team', label: 'Команда', icon: 'shield' as IconName, group: 'Школа' },
          { href: '/admin/settings', label: 'Настройки', icon: 'settings' as IconName, group: 'Школа' },
        ]
      : []),
    { href: '/learn', label: 'Кабинет ученика', icon: 'book', group: 'Перейти' },
    { href: '/', label: 'Сайт школы', icon: 'globe', group: 'Перейти' },
  ]
}

export function AppShell({ area, user, counts, children, school = 'Ступени' }: { area: 'learn' | 'admin'; user: ShellUser; counts: Counts; children: ReactNode; school?: string }) {
  const path = usePathname()
  const [more, setMore] = useState(false)
  useEffect(() => setMore(false), [path])
  const list = items(area, user.role, counts)
  const active = (i: Item) => (i.exact ? path === i.href : path === i.href || path.startsWith(i.href + '/'))
  const tabs = list.filter((i) => i.tab)
  const home = area === 'learn' ? '/learn' : user.role === 'admin' ? '/admin' : '/admin/homework'
  let lastGroup: string | undefined

  return (
    <div className="shell">
      <aside className="side" aria-label="Меню раздела">
        <Link href={home} className="logo">
          <LogoMark />
          <span>{area === 'admin' ? `${school} · админка` : school}</span>
        </Link>
        {list.map((i) => {
          const g = i.group !== lastGroup ? i.group : undefined
          lastGroup = i.group
          return (
            <div key={i.href} style={{ display: 'contents' }}>
              {g && <div className="side-group">{g}</div>}
              <Link href={i.href} className="nav" aria-current={active(i) ? 'page' : undefined}>
                <Icon name={i.icon} />
                <span>{i.label}</span>
                {!!i.count && <span className="count">{i.count}</span>}
              </Link>
            </div>
          )
        })}
        <div className="me">
          <span className="avatar avatar-sm">{user.name.slice(0, 1)}</span>
          <div className="grow">
            <b className="ellipsis">{user.name}</b>
            <span className="muted xs">{ROLE[user.role]}</span>
          </div>
          <form action={logoutAction}>
            <button type="submit" className="btn btn-light btn-icon btn-sm" aria-label="Выйти" title="Выйти">
              <Icon name="logout" className="ico-sm" />
            </button>
          </form>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <Link href={home} className="logo">
            <LogoMark />
          </Link>
          <span className="hide-s muted small">{area === 'admin' ? 'Управление школой' : `Добро пожаловать, ${user.name.split(' ')[0]}`}</span>
          <div className="t-actions">
            {area === 'admin' && <PaletteButton />}
            <ThemeToggle />
            {area === 'learn' && (
              <Link href="/learn/notifications" className="btn btn-light btn-icon bell" aria-label={`Уведомления${counts.unread ? `: ${counts.unread} новых` : ''}`}>
                <Icon name="bell" />
                {!!counts.unread && <span className="dot">{counts.unread > 9 ? '9+' : counts.unread}</span>}
              </Link>
            )}
            {area === 'admin' && !!counts.queue && (
              <Link href="/admin/homework" className="btn btn-soft btn-sm">
                <Icon name="homework" className="ico-sm" /> {counts.queue} на проверке
              </Link>
            )}
            <Link href="/courses" className="btn btn-light btn-sm hide-s">
              Каталог
            </Link>
          </div>
        </header>
        <main id="main" className="content">
          {children}
        </main>
      </div>

      {area === 'admin' && <CommandPalette admin={user.role === 'admin'} />}

      <nav className="tabbar" aria-label="Нижнее меню">
        {tabs.map((i) => (
          <Link key={i.href} href={i.href} aria-current={active(i) ? 'page' : undefined}>
            <Icon name={i.icon} />
            <span className="ellipsis" style={{ maxWidth: '100%' }}>
              {i.label.split(' ')[0]}
            </span>
            {!!i.count && <span className="count">{i.count}</span>}
          </Link>
        ))}
        <button type="button" onClick={() => setMore(true)} aria-expanded={more}>
          <Icon name="menu" />
          <span>Ещё</span>
        </button>
      </nav>

      {more && (
        <nav className="mmenu" style={{ inset: 0, zIndex: 70, paddingTop: 20 }} aria-label="Все разделы">
          <div className="row between" style={{ padding: '0 12px 8px' }}>
            <b style={{ fontSize: 18 }}>Меню</b>
            <button type="button" className="btn btn-light btn-icon" aria-label="Закрыть меню" onClick={() => setMore(false)}>
              <Icon name="x" />
            </button>
          </div>
          {list.map((i) => (
            <Link key={i.href} href={i.href} className="mlink" aria-current={active(i) ? 'page' : undefined}>
              <Icon name={i.icon} />
              {i.label}
              {!!i.count && <span className="badge badge-accent" style={{ marginLeft: 'auto' }}>{i.count}</span>}
            </Link>
          ))}
          <div className="mgroup">{user.name}</div>
          <form action={logoutAction} style={{ padding: '0 12px' }}>
            <button type="submit" className="btn btn-ghost btn-block btn-lg">
              <Icon name="logout" /> Выйти
            </button>
          </form>
        </nav>
      )}
    </div>
  )
}
