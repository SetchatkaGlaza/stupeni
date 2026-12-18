import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { LoginForm } from '@/components/AuthForms'
import { isDemo } from '@/lib/db'
import { currentUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Вход' }

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  if (await currentUser()) redirect(next && next.startsWith('/') && !next.startsWith('//') ? next : '/learn')
  return (
    <div className="auth-page">
      <div className="auth-card stack">
        <div>
          <h1>Вход в кабинет</h1>
          <p className="muted">
            Нет аккаунта?{' '}
            <Link href={`/register${next ? `?next=${encodeURIComponent(next)}` : ''}`} style={{ color: 'var(--accent-ink)', fontWeight: 600 }}>
              Зарегистрируйтесь
            </Link>
          </p>
        </div>
        <LoginForm next={next} demo={isDemo()} />
      </div>
    </div>
  )
}
