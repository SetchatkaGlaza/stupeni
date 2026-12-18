import type { Metadata } from 'next'
import Link from 'next/link'
import { ForgotForm } from '@/components/AuthForms'

export const metadata: Metadata = { title: 'Восстановление пароля' }

export default function Forgot() {
  return (
    <div className="auth-page">
      <div className="auth-card stack">
        <div>
          <h1>Забыли пароль?</h1>
          <p className="muted">Пришлём ссылку для смены пароля на почту.</p>
        </div>
        <ForgotForm />
        <Link href="/login" className="small center muted">
          ← Вернуться ко входу
        </Link>
      </div>
    </div>
  )
}
