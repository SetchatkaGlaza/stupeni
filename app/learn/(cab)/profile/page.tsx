import type { Metadata } from 'next'
import { logoutAction } from '@/app/actions/auth'
import { unlinkTgAction } from '@/app/actions/learn'
import { Icon } from '@/components/icons'
import { NotifyForm, PasswordForm, ProfileForm } from '@/components/ProfileForms'
import { ThemePicker } from '@/components/theme'
import { Avatar, OrderBadge, PageHead } from '@/components/ui'
import { studentOrders } from '@/lib/admin'
import { ROLE_LABEL } from '@/lib/auth'
import { dateRu, rub } from '@/lib/format'
import { requireUser } from '@/lib/session'
import { tgEnabled, tgLinkUrl } from '@/lib/telegram'

export const metadata: Metadata = { title: 'Профиль' }

export default async function Profile() {
  const u = await requireUser('/learn/profile')
  const orders = studentOrders(u.id)
  const link = !u.tg_chat_id ? tgLinkUrl(u.id) : null
  return (
    <div className="stack-lg" style={{ maxWidth: 860 }}>
      <PageHead title="Профиль" />
      <section className="card row wrap-row" style={{ gap: 16 }}>
        <Avatar name={u.name} size="lg" />
        <div className="grow stack-sm" style={{ flex: '1 1 200px', minWidth: 0 }}>
          <b style={{ fontSize: 18 }}>{u.name}</b>
          <span className="small muted" style={{ overflowWrap: 'anywhere' }}>
            {u.email} · {ROLE_LABEL[u.role]} · с нами с {dateRu(u.created_at)}
          </span>
        </div>
        <form action={logoutAction}>
          <button className="btn btn-ghost">
            <Icon name="logout" className="ico-sm" /> Выйти
          </button>
        </form>
      </section>

      <section className="card stack">
        <h2 style={{ fontSize: 20 }}>Личные данные</h2>
        <ProfileForm name={u.name} email={u.email} phone={u.phone} />
      </section>

      <section className="card stack" id="notify">
        <h2 style={{ fontSize: 20 }}>Уведомления</h2>
        <p className="small muted">Уведомления в кабинете приходят всегда. Дополнительно можно получать их на почту и в Telegram.</p>
        <NotifyForm email={!!u.notify_email} tg={!!u.notify_tg} tgLinked={!!u.tg_chat_id} />
        <div className="divider" />
        <div className="row wrap-row between">
          <span className="row" style={{ gap: 12 }}>
            <span className="li-ico" style={{ background: 'color-mix(in srgb, #229ed9 14%, transparent)', color: '#229ed9' }}>
              <Icon name="telegram" className="ico-sm" />
            </span>
            <span>
              <b>Telegram</b>
              <span className="xs muted" style={{ display: 'block' }}>
                {u.tg_chat_id ? `Подключён${u.tg_username ? `: @${u.tg_username}` : ''}` : tgEnabled() ? 'Бот пришлёт ответы куратора и напомнит об уроках' : 'Бот школы не настроен администратором'}
              </span>
            </span>
          </span>
          {u.tg_chat_id ? (
            <form action={unlinkTgAction}>
              <button className="btn btn-ghost btn-sm">Отключить</button>
            </form>
          ) : link ? (
            <a href={link} target="_blank" rel="noopener" className="btn btn-sm" style={{ ['--b-bg' as string]: '#229ed9', ['--b-fg' as string]: '#fff', ['--b-bd' as string]: '#229ed9' }}>
              Подключить
            </a>
          ) : null}
        </div>
      </section>

      <section className="card stack" id="theme">
        <div>
          <h2 style={{ fontSize: 20 }}>Оформление</h2>
          <p className="small muted" style={{ margin: '4px 0 0' }}>
            Тёмная тема бережёт глаза вечером. Настройка сохраняется на этом устройстве.
          </p>
        </div>
        <ThemePicker />
      </section>

      <section className="card stack">
        <h2 style={{ fontSize: 20 }}>Пароль</h2>
        <PasswordForm />
      </section>

      <section className="card stack" id="orders">
        <h2 style={{ fontSize: 20 }}>Заказы</h2>
        {orders.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>№</th>
                  <th>Курс</th>
                  <th className="hide-s">Дата</th>
                  <th style={{ textAlign: 'right' }}>Сумма</th>
                  <th>Статус</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="num">{o.no}</td>
                    <td>
                      {o.course}
                      <span className="xs muted" style={{ display: 'block' }}>
                        {o.tariff}
                        {o.promo_code ? ` · ${o.promo_code}` : ''}
                      </span>
                    </td>
                    <td className="hide-s nowrap">{dateRu(o.paid_at ?? o.created_at)}</td>
                    <td className="num nowrap" style={{ textAlign: 'right' }}>
                      {rub(o.amount)}
                    </td>
                    <td>
                      {o.status === 'pending' ? (
                        <a href={`/pay/return/${o.id}`}>
                          <OrderBadge status={o.status} />
                        </a>
                      ) : (
                        <OrderBadge status={o.status} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="small muted">Заказов пока нет.</p>
        )}
        <p className="xs muted">Кассовые чеки приходят на email. По вопросам оплаты и возврата пишите в поддержку, указав номер заказа.</p>
      </section>
    </div>
  )
}
