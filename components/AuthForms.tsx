'use client'
// Формы входа, регистрации и восстановления пароля.
import Link from 'next/link'
import { useActionState } from 'react'
import { demoLoginAction, forgotAction, loginAction, registerAction, resetAction } from '@/app/actions/auth'
import { ActionForm, CopyButton, PasswordInput, Submit } from './client'
import { Icon } from './icons'

const DEMO = [
  { email: 'student@stupeni.demo', name: 'Алексей Смирнов', role: 'Ученик: 3 курса, задание на доработке', icon: 'user' as const },
  { email: 'curator@stupeni.demo', name: 'Илья Кузнецов', role: 'Куратор: очередь проверки заданий', icon: 'homework' as const },
  { email: 'admin@stupeni.demo', name: 'Мария Лебедева', role: 'Администратор: аналитика, курсы, заказы', icon: 'chart' as const },
]

function DemoLogins({ next }: { next?: string }) {
  const [state, action] = useActionState(demoLoginAction, null)
  return (
    <div className="stack-sm">
      <div className="row" style={{ gap: 10 }}>
        <hr className="divider grow" style={{ margin: 0 }} />
        <span className="xs muted nowrap">или войдите в демо-аккаунт</span>
        <hr className="divider grow" style={{ margin: 0 }} />
      </div>
      {state?.error && <div className="form-error">{state.error}</div>}
      <div className="demo-logins">
        {DEMO.map((d) => (
          <form key={d.email} action={action}>
            <input type="hidden" name="email" value={d.email} />
            {next && <input type="hidden" name="next" value={next} />}
            <button type="submit">
              <span className="li-ico" style={{ width: 36, height: 36 }}>
                <Icon name={d.icon} className="ico-sm" />
              </span>
              <span className="grow">
                <b>{d.name}</b>
                <span className="muted xs">{d.role}</span>
              </span>
              <Icon name="arrowRight" className="ico-sm" />
            </button>
          </form>
        ))}
      </div>
      <p className="xs faint center">Пароль всех демо-аккаунтов: demo12345</p>
    </div>
  )
}

export function LoginForm({ next, demo }: { next?: string; demo: boolean }) {
  return (
    <div className="stack">
      <ActionForm action={loginAction}>
        {next && <input type="hidden" name="next" value={next} />}
        <div className="field">
          <label htmlFor="email">Email</label>
          <input className="input" id="email" name="email" type="email" autoComplete="email" required placeholder="you@example.ru" />
        </div>
        <div className="field">
          <div className="row between">
            <label htmlFor="password" className="label">
              Пароль
            </label>
            <Link href="/forgot" className="small" style={{ color: 'var(--accent-ink)', fontWeight: 600 }}>
              Забыли пароль?
            </Link>
          </div>
          <PasswordInput />
        </div>
        <Submit className="btn btn-accent btn-lg btn-block" pendingText="Входим…">
          Войти
        </Submit>
      </ActionForm>
      {demo && <DemoLogins next={next} />}
    </div>
  )
}

export function RegisterForm({ next }: { next?: string }) {
  return (
    <ActionForm action={registerAction}>
      {next && <input type="hidden" name="next" value={next} />}
      <div className="field">
        <label htmlFor="name">Имя и фамилия</label>
        <input className="input" id="name" name="name" autoComplete="name" required minLength={2} maxLength={80} placeholder="Анна Иванова" />
        <span className="hint">Так имя будет написано в сертификате</span>
      </div>
      <div className="field">
        <label htmlFor="email">Email</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required placeholder="you@example.ru" />
      </div>
      <div className="field">
        <label htmlFor="phone">
          Телефон <span className="faint">(необязательно)</span>
        </label>
        <input className="input" id="phone" name="phone" type="tel" autoComplete="tel" placeholder="+7 900 000-00-00" />
      </div>
      <div className="field">
        <label htmlFor="password">Пароль</label>
        <PasswordInput autoComplete="new-password" minLength={8} placeholder="Не короче 8 символов" />
      </div>
      <label className="check small">
        <input type="checkbox" name="agree" required />
        <span>
          Принимаю условия{' '}
          <Link href="/offer" target="_blank" style={{ textDecoration: 'underline' }}>
            оферты
          </Link>{' '}
          и{' '}
          <Link href="/privacy" target="_blank" style={{ textDecoration: 'underline' }}>
            политики конфиденциальности
          </Link>
        </span>
      </label>
      <Submit className="btn btn-accent btn-lg btn-block" pendingText="Создаём аккаунт…">
        Зарегистрироваться
      </Submit>
    </ActionForm>
  )
}

export function ForgotForm() {
  const [state, action] = useActionState(forgotAction, null)
  const link = state?.data?.link as string | undefined
  return (
    <form action={action} className="stack">
      {state?.error && <div className="form-error">{state.error}</div>}
      {state?.ok && <div className="form-ok">{state.ok}</div>}
      {link && (
        <div className="alert alert-accent" style={{ flexDirection: 'column' }}>
          <span>
            <b>Демо-режим:</b> почта не настроена, поэтому ссылка показана здесь.
          </span>
          <div className="row wrap-row">
            <Link href={link.replace(/^https?:\/\/[^/]+/, '')} className="btn btn-accent btn-sm">
              Задать новый пароль
            </Link>
            <CopyButton text={link} label="Копировать ссылку" />
          </div>
        </div>
      )}
      <div className="field">
        <label htmlFor="email">Email, указанный при регистрации</label>
        <input className="input" id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <Submit className="btn btn-accent btn-lg btn-block" pendingText="Отправляем…">
        Получить ссылку
      </Submit>
    </form>
  )
}

export function ResetForm({ token }: { token: string }) {
  return (
    <ActionForm action={resetAction}>
      <input type="hidden" name="token" value={token} />
      <div className="field">
        <label htmlFor="password">Новый пароль</label>
        <PasswordInput autoComplete="new-password" minLength={8} placeholder="Не короче 8 символов" />
      </div>
      <div className="field">
        <label htmlFor="password2">Повторите пароль</label>
        <PasswordInput name="password2" autoComplete="new-password" minLength={8} />
      </div>
      <Submit className="btn btn-accent btn-lg btn-block" pendingText="Сохраняем…">
        Сохранить и войти
      </Submit>
    </ActionForm>
  )
}
