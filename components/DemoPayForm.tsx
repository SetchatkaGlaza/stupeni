'use client'
import { useActionState, useState } from 'react'
import { demoPayAction } from '@/app/actions/checkout'
import { Submit } from './client'
import { Icon } from './icons'
import { rub } from '@/lib/format'

const fmtCard = (v: string) =>
  v
    .replace(/\D/g, '')
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, '$1 ')
const fmtExp = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 4)
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d
}

export function DemoPayForm({ orderId, amount, email, prevError }: { orderId: string; amount: number; email: string; prevError?: string | null }) {
  const [state, action] = useActionState(demoPayAction, null)
  const [card, setCard] = useState('')
  const [exp, setExp] = useState('')
  const [cvc, setCvc] = useState('')
  const yy = String((new Date().getFullYear() + 3) % 100).padStart(2, '0')
  const fill = (n: string) => {
    setCard(fmtCard(n))
    setExp(`12/${yy}`)
    setCvc('123')
  }
  const error = state?.error ?? prevError
  return (
    <div className="stack">
      <div className="card-visual" aria-hidden="true">
        <div className="between">
          <span style={{ fontFamily: 'var(--font)', fontWeight: 700, letterSpacing: 0 }}>Тестовая карта</span>
          <Icon name="card" />
        </div>
        <div className="cn">{card || '•••• •••• •••• ••••'}</div>
        <div className="between xs" style={{ opacity: 0.8 }}>
          <span>{email}</span>
          <span>{exp || 'ММ/ГГ'}</span>
        </div>
      </div>
      <form action={action} className="stack">
        <input type="hidden" name="order" value={orderId} />
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <div className="field">
          <label htmlFor="card">Номер карты</label>
          <input className="input num" id="card" name="card" inputMode="numeric" autoComplete="cc-number" placeholder="0000 0000 0000 0000" value={card} onChange={(e) => setCard(fmtCard(e.target.value))} required />
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="exp">Срок действия</label>
            <input className="input num" id="exp" name="exp" inputMode="numeric" autoComplete="cc-exp" placeholder="ММ/ГГ" value={exp} onChange={(e) => setExp(fmtExp(e.target.value))} required />
          </div>
          <div className="field">
            <label htmlFor="cvc">CVC</label>
            <input className="input num" id="cvc" name="cvc" inputMode="numeric" autoComplete="cc-csc" placeholder="123" maxLength={3} value={cvc} onChange={(e) => setCvc(e.target.value.replace(/\D/g, '').slice(0, 3))} required />
          </div>
        </div>
        <Submit className="btn btn-accent btn-lg btn-block" pendingText="Проводим платёж…">
          Оплатить {rub(amount)}
        </Submit>
      </form>
      <div className="test-cards">
        <span className="muted xs">Демо-режим: деньги не списываются. Подставить тестовую карту:</span>
        <button type="button" onClick={() => fill('4242424242424242')}>
          <span className="num">4242 4242 4242 4242</span>
          <span className="badge badge-ok">успешно</span>
        </button>
        <button type="button" onClick={() => fill('4000000000000002')}>
          <span className="num">4000 0000 0000 0002</span>
          <span className="badge badge-err">отказ банка</span>
        </button>
      </div>
    </div>
  )
}
