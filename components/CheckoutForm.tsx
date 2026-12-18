'use client'
import Link from 'next/link'
import { useActionState, useEffect, useState } from 'react'
import { checkoutAction, promoAction } from '@/app/actions/checkout'
import { Submit } from './client'
import { Icon } from './icons'
import { rub } from '@/lib/format'

export function CheckoutForm({ tariffId, price, initialCode, blocker }: { tariffId: number; price: number; initialCode?: string; blocker?: string | null }) {
  const [promo, promoForm] = useActionState(promoAction, null)
  const [pay, payForm] = useActionState(checkoutAction, null)
  const [applied, setApplied] = useState<{ code: string; discount: number; total: number } | null>(null)
  const [open, setOpen] = useState(!!initialCode)
  // поле промокода управляемое: после ошибки код остаётся, его можно поправить
  const [code, setCode] = useState(initialCode ?? '')

  useEffect(() => {
    if (promo?.ok && promo.data) setApplied(promo.data as { code: string; discount: number; total: number })
    if (promo?.error) setApplied(null)
  }, [promo?.at]) // eslint-disable-line react-hooks/exhaustive-deps

  const total = applied?.total ?? price
  return (
    <div className="stack">
      <div className="stack-sm">
        <div className="summary-line">
          <span className="muted">Стоимость тарифа</span>
          <span className="num">{rub(price)}</span>
        </div>
        {applied && (
          <div className="summary-line" style={{ color: 'var(--ok)' }}>
            <span>
              Промокод <b>{applied.code}</b>{' '}
              <button type="button" className="btn btn-link xs" onClick={() => setApplied(null)}>
                убрать
              </button>
            </span>
            <span className="num">−{rub(applied.discount)}</span>
          </div>
        )}
        <div className="summary-line total">
          <span>К оплате</span>
          <span className="num">{rub(total)}</span>
        </div>
      </div>

      {!applied &&
        (open ? (
          <form action={promoForm} className="stack-sm">
            <input type="hidden" name="tariff" value={tariffId} />
            <div className="input-group">
              <input className="input" name="code" placeholder="Промокод" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" spellCheck={false} aria-label="Промокод" style={{ textTransform: 'uppercase' }} />
              <Submit className="btn btn-ghost" pendingText="…">
                Применить
              </Submit>
            </div>
            {promo?.error && (
              <div className="err small" role="alert">
                {promo.error}
              </div>
            )}
          </form>
        ) : (
          <button type="button" className="btn btn-link small" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(true)}>
            <Icon name="tag" className="ico-sm" /> У меня есть промокод
          </button>
        ))}

      <form action={payForm} className="stack">
        <input type="hidden" name="tariff" value={tariffId} />
        <input type="hidden" name="code" value={applied?.code ?? ''} />
        {pay?.error && (
          <div className="form-error" role="alert">
            {pay.error}
          </div>
        )}
        <label className="check small">
          <input type="checkbox" name="agree" required defaultChecked={false} />
          <span>
            Принимаю условия{' '}
            <Link href="/offer" target="_blank">
              оферты
            </Link>{' '}
            и{' '}
            <Link href="/privacy" target="_blank">
              политики обработки данных
            </Link>
          </span>
        </label>
        <Submit className="btn btn-accent btn-lg btn-block" pendingText="Создаём платёж…" disabled={!!blocker}>
          <Icon name="lock" className="ico-sm" /> Оплатить {rub(total)}
        </Submit>
        <p className="xs muted center">Безопасная оплата картой, через СБП или SberPay. Чек придёт на почту.</p>
      </form>
    </div>
  )
}
