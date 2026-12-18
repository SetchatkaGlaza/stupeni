import type { Metadata } from 'next'
import { addStaffAction, resetStaffPasswordAction, setRoleAction } from '@/app/actions/admin'
import { SecretForm } from '@/components/admin-client'
import { Submit } from '@/components/client'
import { Avatar, PageHead } from '@/components/ui'
import { staff } from '@/lib/admin'
import { isDemo } from '@/lib/db'
import { ago } from '@/lib/format'
import { requireAdmin } from '@/lib/session'

export const metadata: Metadata = { title: 'Команда' }

export default async function Team() {
  const me = await requireAdmin()
  const list = staff()
  const demoLocked = (email: string) => isDemo() && email.endsWith('@stupeni.demo')

  return (
    <div className="stack-lg">
      <PageHead title="Команда" sub="Кураторы проверяют задания и видят учеников. Администраторы управляют курсами, заказами и настройками." />

      <div className="grid-2" style={{ alignItems: 'start' }}>
        {list.map((s) => (
          <section key={s.id} className="card stack">
            <div className="row">
              <Avatar name={s.name} />
              <div className="grow" style={{ minWidth: 0 }}>
                <b style={{ display: 'block' }}>
                  {s.name} {s.id === me.id && <span className="muted small">(вы)</span>}
                </b>
                <span className="xs muted ellipsis" style={{ display: 'block' }}>
                  {s.email}
                </span>
              </div>
              <span className={`badge ${s.role === 'admin' ? 'badge-accent' : 'badge-info'}`}>{s.role === 'admin' ? 'администратор' : 'куратор'}</span>
            </div>
            <dl className="kv">
              <dt>Проверено заданий</dt>
              <dd>
                {s.reviewed} <span className="muted">· {s.reviewed7} за неделю</span>
              </dd>
              <dt>Telegram</dt>
              <dd>{s.tg_chat_id ? 'подключён: уведомления о новых заданиях приходят' : 'не подключён'}</dd>
              <dt>Был(а) в сети</dt>
              <dd>{s.last_seen_at ? ago(s.last_seen_at) : 'не заходил(а)'}</dd>
            </dl>
            {s.id !== me.id &&
              (demoLocked(s.email) ? (
                <p className="xs muted">Общий демо-аккаунт: роль и пароль менять нельзя.</p>
              ) : (
                <div className="row wrap-row" style={{ gap: 8 }}>
                  <SecretForm action={setRoleAction} className="row" reset={false}>
                    <input type="hidden" name="user" value={s.id} />
                    <select name="role" className="select input-sm" defaultValue={s.role} aria-label="Роль" style={{ width: 'auto' }}>
                      <option value="curator">Куратор</option>
                      <option value="admin">Администратор</option>
                      <option value="student">Убрать из команды</option>
                    </select>
                    <Submit className="btn btn-light btn-sm">Применить</Submit>
                  </SecretForm>
                  <SecretForm action={resetStaffPasswordAction} className="row" reset={false}>
                    <input type="hidden" name="user" value={s.id} />
                    <Submit className="btn btn-ghost btn-sm">Новый пароль</Submit>
                  </SecretForm>
                </div>
              ))}
          </section>
        ))}
      </div>

      <section className="card stack" style={{ maxWidth: 720 }}>
        <h2 className="h3">Добавить сотрудника</h2>
        <p className="small muted">Если человек уже учится в школе, ему просто выдадим роль. Если нет, создадим аккаунт и покажем пароль.</p>
        <SecretForm action={addStaffAction} className="form-grid">
          <div className="field">
            <label htmlFor="s-email">Email</label>
            <input id="s-email" name="email" type="email" className="input" required />
          </div>
          <div className="field">
            <label htmlFor="s-name">Имя</label>
            <input id="s-name" name="name" className="input" placeholder="Анна Петрова" />
          </div>
          <div className="field">
            <label htmlFor="s-role">Роль</label>
            <select id="s-role" name="role" className="select">
              <option value="curator">Куратор</option>
              <option value="admin">Администратор</option>
            </select>
          </div>
          <div className="field" style={{ justifyContent: 'flex-end', alignItems: 'flex-start' }}>
            <Submit>Добавить</Submit>
          </div>
        </SecretForm>
      </section>
    </div>
  )
}
