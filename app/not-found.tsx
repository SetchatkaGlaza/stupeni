import type { Metadata } from 'next'
import Link from 'next/link'
import { Logo } from '@/components/ui'

export const metadata: Metadata = { title: 'Страница не найдена' }

export default function NotFound() {
  return (
    <div className="auth-page" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 24 }}>
      <Logo />
      <div className="auth-card stack center">
        <div className="num" style={{ fontSize: 72, fontWeight: 800, color: 'var(--accent)', lineHeight: 1 }}>
          404
        </div>
        <h1 style={{ fontSize: 24 }}>Страница не найдена</h1>
        <p className="muted">Возможно, ссылка устарела или курс сняли с публикации.</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <Link href="/" className="btn btn-accent">
            На главную
          </Link>
          <Link href="/courses" className="btn btn-ghost">
            Курсы
          </Link>
        </div>
      </div>
    </div>
  )
}
