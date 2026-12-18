import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Icon } from '@/components/icons'

export const metadata: Metadata = { title: 'Проверка сертификата' }

async function find(fd: FormData) {
  'use server'
  const code = String(fd.get('code') ?? '').trim().toUpperCase().replace(/\s+/g, '')
  redirect(`/cert/${encodeURIComponent(code || '-')}`)
}

export default function CertSearch() {
  return (
    <div className="auth-page">
      <div className="auth-card stack">
        <div className="result-ico" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
          <Icon name="shield" />
        </div>
        <div className="center">
          <h1>Проверка сертификата</h1>
          <p className="muted">Введите номер с сертификата или отсканируйте QR-код на нём.</p>
        </div>
        <form action={find} className="stack">
          <div className="field">
            <label htmlFor="code">Номер сертификата</label>
            <input className="input" id="code" name="code" placeholder="ST-XXXX-XXXX" required autoComplete="off" style={{ fontFamily: 'var(--mono)', textTransform: 'uppercase' }} />
          </div>
          <button className="btn btn-accent btn-lg btn-block">Проверить</button>
        </form>
      </div>
    </div>
  )
}
