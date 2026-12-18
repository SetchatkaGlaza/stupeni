import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { RegisterForm } from '@/components/AuthForms'
import { Icon } from '@/components/icons'
import { currentUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Регистрация' }

export default async function Register({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  if (await currentUser()) redirect('/learn')
  return (
    <div className="auth-page">
      <div className="auth-card stack">
        <div>
          <h1>Создайте аккаунт</h1>
          <p className="muted">
            Уже учитесь?{' '}
            <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} style={{ color: 'var(--accent-ink)', fontWeight: 600 }}>
              Войдите
            </Link>
          </p>
        </div>
        <div className="alert alert-ok small">
          <Icon name="gift" className="ico-sm" />
          <span>После регистрации сразу откроются бесплатные уроки всех курсов.</span>
        </div>
        <RegisterForm next={next} />
      </div>
    </div>
  )
}
