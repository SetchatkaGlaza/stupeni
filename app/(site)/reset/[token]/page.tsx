import type { Metadata } from 'next'
import Link from 'next/link'
import { ResetForm } from '@/components/AuthForms'
import { Icon } from '@/components/icons'
import { checkToken } from '@/lib/auth'

export const metadata: Metadata = { title: 'Новый пароль', robots: { index: false } }

export default async function Reset({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const valid = !!checkToken(token, 'reset')
  return (
    <div className="auth-page">
      <div className="auth-card stack">
        {valid ? (
          <>
            <div>
              <h1>Новый пароль</h1>
              <p className="muted">После сохранения вы войдёте автоматически, а другие сеансы будут завершены.</p>
            </div>
            <ResetForm token={token} />
          </>
        ) : (
          <div className="center stack">
            <div className="result-ico bad">
              <Icon name="clock" />
            </div>
            <h1 style={{ fontSize: 24 }}>Ссылка устарела</h1>
            <p className="muted">Ссылка действует 2 часа и только один раз. Запросите новую.</p>
            <Link href="/forgot" className="btn btn-accent btn-block">
              Получить новую ссылку
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
