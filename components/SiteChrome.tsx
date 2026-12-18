'use client'
// Шапка и подвал публичного сайта. Мобильное меню, подсветка текущего раздела, тень при прокрутке.
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ThemeToggle } from './theme'
import { Icon, LogoMark } from './icons'

export interface ChromeUser {
  name: string
  role: 'student' | 'curator' | 'admin'
}

const NAV = [
  { href: '/courses', label: 'Курсы' },
  { href: '/#how', label: 'Как учимся' },
  { href: '/#authors', label: 'Авторы' },
  { href: '/#reviews', label: 'Отзывы' },
  { href: '/#faq', label: 'Вопросы' },
]

export function SiteHeader({ user, school = 'Ступени', hide = [] }: { user: ChromeUser | null; school?: string; hide?: string[] }) {
  const path = usePathname()
  const nav = NAV.filter((n) => !hide.includes(n.href))
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  useEffect(() => setOpen(false), [path])
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])
  const cabinet = user ? (user.role === 'student' ? '/learn' : user.role === 'admin' ? '/admin' : '/admin/homework') : null

  return (
    <header className={`site-header${scrolled || open ? ' scrolled' : ''}`}>
      <div className="wrap">
        <Link href="/" className="logo" aria-label={`${school}: на главную`}>
          <LogoMark />
          <span>{school}</span>
        </Link>
        <nav className="site-nav" aria-label="Основное меню">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} aria-current={path === n.href || (n.href === '/courses' && path.startsWith('/courses')) ? 'page' : undefined}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="actions">
          <ThemeToggle />
          {user ? (
            <>
              {user.role !== 'student' && (
                <Link href="/learn" className="btn btn-ghost btn-sm hide-m">
                  Кабинет ученика
                </Link>
              )}
              <Link href={cabinet!} className="btn btn-sm">
                <Icon name="user" className="ico-sm" />
                <span className="hide-s">{user.role === 'student' ? 'Мой кабинет' : 'Админка'}</span>
              </Link>
            </>
          ) : (
            <>
              <Link href="/login" className="btn btn-ghost btn-sm hide-m">
                Войти
              </Link>
              <Link href="/courses" className="btn btn-accent btn-sm hide-m">
                Выбрать курс
              </Link>
            </>
          )}
          <button type="button" className="burger" aria-label={open ? 'Закрыть меню' : 'Открыть меню'} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <Icon name={open ? 'x' : 'menu'} />
          </button>
        </div>
      </div>
      {open && (
        <nav className="mmenu" aria-label="Мобильное меню">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="mlink" onClick={() => setOpen(false)}>
              {n.label}
            </Link>
          ))}
          <div className="mgroup">Аккаунт</div>
          {user ? (
            <>
              <Link href="/learn" className="mlink">
                <Icon name="book" /> Кабинет ученика
              </Link>
              {user.role !== 'student' && (
                <Link href={cabinet!} className="mlink">
                  <Icon name="settings" /> Админка
                </Link>
              )}
            </>
          ) : (
            <div className="stack-sm" style={{ padding: '8px 12px' }}>
              <Link href="/courses" className="btn btn-accent btn-lg btn-block">
                Выбрать курс
              </Link>
              <Link href="/login" className="btn btn-ghost btn-lg btn-block">
                Войти
              </Link>
            </div>
          )}
        </nav>
      )}
    </header>
  )
}

export function SiteFooter({ info }: { info: { school: string; legal: string; inn: string; email: string; phone: string; tg: string } }) {
  const year = new Date().getFullYear()
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-grid">
          <div className="stack-sm">
            <Link href="/" className="logo">
              <LogoMark />
              <span>{info.school}</span>
            </Link>
            <p style={{ maxWidth: 320 }}>Онлайн-школа практических навыков: короткие уроки, задания с проверкой куратором и сертификат по итогам.</p>
          </div>
          <div>
            <h4>Обучение</h4>
            <ul>
              <li>
                <Link href="/courses">Все курсы</Link>
              </li>
              <li>
                <Link href="/#how">Как проходит обучение</Link>
              </li>
              <li>
                <Link href="/#faq">Частые вопросы</Link>
              </li>
              <li>
                <Link href="/cert">Проверить сертификат</Link>
              </li>
            </ul>
          </div>
          <div>
            <h4>Ученикам</h4>
            <ul>
              <li>
                <Link href="/learn">Личный кабинет</Link>
              </li>
              <li>
                <Link href="/register">Регистрация</Link>
              </li>
              <li>
                <Link href="/offer">Договор оферты</Link>
              </li>
              <li>
                <Link href="/privacy">Политика конфиденциальности</Link>
              </li>
            </ul>
          </div>
          <div>
            <h4>Связь</h4>
            <ul>
              {info.email && (
                <li>
                  <a href={`mailto:${info.email}`}>{info.email}</a>
                </li>
              )}
              {info.phone && (
                <li>
                  <a href={`tel:${info.phone.replace(/[^\d+]/g, '')}`}>{info.phone}</a>
                </li>
              )}
              {info.tg && (
                <li>
                  <a href={`https://t.me/${info.tg.replace(/^@/, '')}`} target="_blank" rel="noopener noreferrer">
                    Telegram {info.tg}
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <span>
            © {year} {info.school}
            {info.legal ? `. ${info.legal}` : ''}
            {info.inn ? `, ИНН ${info.inn}` : ''}
          </span>
          <span>
            <Link href="/offer">Оферта</Link> · <Link href="/privacy">Конфиденциальность</Link>
          </span>
        </div>
      </div>
    </footer>
  )
}
