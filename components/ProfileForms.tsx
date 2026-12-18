'use client'
import { notifyPrefsAction, passwordAction, profileAction } from '@/app/actions/learn'
import { ActionForm, PasswordInput, Submit } from './client'

export function ProfileForm({ name, email, phone }: { name: string; email: string; phone: string | null }) {
  return (
    <ActionForm action={profileAction} refresh toast>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="p-name">Имя и фамилия</label>
          <input className="input" id="p-name" name="name" defaultValue={name} required minLength={2} maxLength={80} autoComplete="name" />
          <span className="xs muted">Так имя будет написано в сертификате</span>
        </div>
        <div className="field">
          <label htmlFor="p-phone">Телефон</label>
          <input className="input" id="p-phone" name="phone" type="tel" defaultValue={phone ?? ''} placeholder="+7 900 000-00-00" autoComplete="tel" />
        </div>
      </div>
      <div className="field">
        <label htmlFor="p-email">Email</label>
        <input className="input" id="p-email" name="email" type="email" defaultValue={email} required autoComplete="email" />
      </div>
      <div>
        <Submit pendingText="Сохраняем…">Сохранить</Submit>
      </div>
    </ActionForm>
  )
}

export function PasswordForm() {
  return (
    <ActionForm action={passwordAction} reset toast>
      <div className="field">
        <label htmlFor="pw-cur">Текущий пароль</label>
        <PasswordInput id="pw-cur" name="current" autoComplete="current-password" />
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="pw-new">Новый пароль</label>
          <PasswordInput id="pw-new" name="password" autoComplete="new-password" minLength={8} placeholder="Не короче 8 символов" />
        </div>
        <div className="field">
          <label htmlFor="pw-new2">Повторите</label>
          <PasswordInput id="pw-new2" name="password2" autoComplete="new-password" minLength={8} />
        </div>
      </div>
      <div>
        <Submit className="btn btn-ghost" pendingText="Меняем…">
          Сменить пароль
        </Submit>
      </div>
    </ActionForm>
  )
}

export function NotifyForm({ email, tg, tgLinked }: { email: boolean; tg: boolean; tgLinked: boolean }) {
  return (
    <ActionForm action={notifyPrefsAction} toast refresh>
      <label className="check">
        <input type="checkbox" name="email" defaultChecked={email} />
        <span>
          <b>Письма на почту</b>
          <span className="xs muted" style={{ display: 'block' }}>
            Ответы куратора, новые уроки, окончание доступа
          </span>
        </span>
      </label>
      <label className="check">
        <input type="checkbox" name="tg" defaultChecked={tg} disabled={!tgLinked} />
        <span>
          <b>Сообщения в Telegram</b>
          <span className="xs muted" style={{ display: 'block' }}>
            {tgLinked ? 'Мгновенно, с кнопкой перехода к уроку' : 'Сначала подключите Telegram ниже'}
          </span>
        </span>
      </label>
      <div>
        <Submit className="btn btn-ghost" pendingText="Сохраняем…">
          Сохранить
        </Submit>
      </div>
    </ActionForm>
  )
}
