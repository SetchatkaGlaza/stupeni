import type { Metadata } from 'next'
import { saveSettingsAction, telegramWebhookAction } from '@/app/actions/admin'
import { ActionForm, ConfirmButton, Submit } from '@/components/client'
import { Icon } from '@/components/icons'
import { PageHead } from '@/components/ui'
import { notificationLog } from '@/lib/admin'
import { isDemo, setting } from '@/lib/db'
import { ago } from '@/lib/format'
import { requireAdmin, siteUrl } from '@/lib/session'
import { telegramWebhookInfo } from '@/lib/hooks'
import { botUsername, tgEnabled } from '@/lib/telegram'

export const metadata: Metadata = { title: 'Настройки' }

const KIND: Record<string, string> = { homework: 'Задание', review: 'Проверка', access: 'Доступ', payment: 'Оплата', drip: 'Новый урок', reminder: 'Напоминание', expiring: 'Срок доступа', certificate: 'Сертификат', system: 'Система' }
const CH: Record<string, string> = { inapp: 'кабинет', tg: 'Telegram', email: 'почта' }

export default async function Settings() {
  await requireAdmin()
  const url = await siteUrl()
  const log = notificationLog(30)
  const hook = await telegramWebhookInfo()
  const hookOn = !!hook?.url
  const integrations = [
    { name: 'ЮKassa', ok: !!(process.env.YOOKASSA_SHOP_ID && process.env.YOOKASSA_SECRET_KEY), on: 'Платежи принимаются, чеки по 54-ФЗ формируются автоматически', demo: isDemo(), off: isDemo() ? 'Оплата тестовой картой 4242 4242 4242 4242, деньги не списываются' : 'Укажите YOOKASSA_SHOP_ID и YOOKASSA_SECRET_KEY', hint: `HTTP-уведомления: ${url}/api/yookassa` },
    { name: 'Telegram-бот', demo: false, ok: tgEnabled(), on: botUsername() ? `@${botUsername()}: уведомления ученикам и кураторам` : 'Бот подключён', off: 'Укажите TELEGRAM_BOT_TOKEN и TELEGRAM_BOT_USERNAME', hint: `Вебхук: ${url}/api/telegram/webhook` },
    { name: 'Почта (SMTP)', demo: false, ok: !!process.env.SMTP_URL, on: `Письма уходят от ${process.env.SMTP_FROM || 'адреса по умолчанию'}`, off: 'Укажите SMTP_URL, например smtps://user:pass@smtp.yandex.ru:465', hint: 'Восстановление пароля, уведомления, чеки' },
    { name: 'Планировщик', demo: false, ok: true, on: 'Открывает уроки по расписанию, напоминает о брошенном обучении и об окончании доступа', off: '', hint: process.env.CRON_KEY ? `Внешний вызов: ${url}/api/cron?key=…` : 'Работает внутри приложения каждые 10 минут' },
  ]
  const f = (k: string, d = '') => setting(k, d)

  return (
    <div className="stack-lg">
      <PageHead title="Настройки" sub="Данные школы, реквизиты для оферты и чеков, подключения" />

      <section className="card stack">
        <h2 className="h3">Подключения</h2>
        <div className="grid-2">
          {integrations.map((i) => (
            <div key={i.name} className="tariff-edit stack-sm">
              <div className="between">
                <b>{i.name}</b>
                <span className={`badge badge-dot ${i.ok ? 'badge-ok' : i.demo ? 'badge-info' : 'badge-warn'}`}>{i.ok ? 'работает' : i.demo ? 'демо-режим' : 'не настроено'}</span>
              </div>
              <span className="small">{i.ok ? i.on : i.off}</span>
              <span className="xs muted mono" style={{ overflowWrap: 'anywhere' }}>
                {i.hint}
              </span>
              {i.name === 'Telegram-бот' && i.ok && (
                <div className="stack-sm" style={{ marginTop: 4 }}>
                  <span className="xs">
                    {hookOn ? (
                      <>
                        Вебхук активен{hook!.pending_update_count ? `, в очереди ${hook!.pending_update_count}` : ''}.
                        {hook!.last_error_message ? <span style={{ color: 'var(--danger)' }}> Последняя ошибка: {hook!.last_error_message}</span> : null}
                      </>
                    ) : (
                      'Вебхук не установлен: бот отвечает, только если запущен npm run bot (polling).'
                    )}
                  </span>
                  <div className="row wrap-row" style={{ gap: 6 }}>
                    <ConfirmButton action={telegramWebhookAction} fields={{ op: 'set' }} className="btn btn-light btn-xs">
                      {hookOn ? 'Переустановить вебхук' : 'Подключить вебхук'}
                    </ConfirmButton>
                    {hookOn && (
                      <ConfirmButton action={telegramWebhookAction} fields={{ op: 'delete' }} confirm="Снять вебхук? Бот перестанет отвечать, пока не запущен npm run bot." className="btn btn-ghost btn-xs">
                        Снять
                      </ConfirmButton>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
        <p className="xs muted">Ключи задаются переменными окружения на сервере и не хранятся в базе. Список переменных: в README и .env.example.</p>
      </section>

      <ActionForm action={saveSettingsAction} className="stack-lg" toast refresh>
        <section className="card stack">
          <h2 className="h3">Школа</h2>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="st-name">Название</label>
              <input id="st-name" name="school_name" className="input" defaultValue={f('school_name', 'Ступени')} required />
            </div>
            <div className="field">
              <label htmlFor="st-email">Email поддержки</label>
              <input id="st-email" name="school_email" type="email" className="input" defaultValue={f('school_email')} />
            </div>
            <div className="field">
              <label htmlFor="st-phone">Телефон</label>
              <input id="st-phone" name="school_phone" className="input" defaultValue={f('school_phone')} />
            </div>
            <div className="field">
              <label htmlFor="st-tg">Telegram поддержки</label>
              <input id="st-tg" name="support_tg" className="input" defaultValue={f('support_tg')} placeholder="@school_support" />
            </div>
          </div>
        </section>
        <section className="card stack">
          <h2 className="h3">Реквизиты</h2>
          <p className="small muted">Подставляются в оферту, политику конфиденциальности и подвал сайта.</p>
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="st-legal">Продавец</label>
              <input id="st-legal" name="legal_name" className="input" defaultValue={f('legal_name')} placeholder="ИП Иванова Анна Сергеевна" />
            </div>
            <div className="field">
              <label htmlFor="st-inn">ИНН</label>
              <input id="st-inn" name="legal_inn" className="input" inputMode="numeric" defaultValue={f('legal_inn')} />
            </div>
            <div className="field">
              <label htmlFor="st-ogrn">ОГРН / ОГРНИП</label>
              <input id="st-ogrn" name="legal_ogrn" className="input" inputMode="numeric" defaultValue={f('legal_ogrn')} />
            </div>
            <div className="field full">
              <label htmlFor="st-addr">Адрес</label>
              <input id="st-addr" name="legal_address" className="input" defaultValue={f('legal_address')} />
            </div>
          </div>
        </section>
        <section className="card stack">
          <h2 className="h3">Сертификаты</h2>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="st-signer">Подпись</label>
              <input id="st-signer" name="cert_signer" className="input" defaultValue={f('cert_signer', 'Мария Лебедева')} />
            </div>
            <div className="field">
              <label htmlFor="st-signer-t">Должность</label>
              <input id="st-signer-t" name="cert_signer_title" className="input" defaultValue={f('cert_signer_title', 'Директор онлайн-школы')} />
            </div>
          </div>
        </section>
        <div className="sticky-save">
          <Submit pendingText="Сохраняем…">
            <Icon name="check" /> Сохранить настройки
          </Submit>
        </div>
      </ActionForm>

      <section className="card stack">
        <h2 className="h3">Журнал уведомлений</h2>
        <p className="small muted">Последние 30 уведомлений: кому, о чём и по каким каналам ушло.</p>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Когда</th>
                <th>Кому</th>
                <th>Событие</th>
                <th>Каналы</th>
              </tr>
            </thead>
            <tbody>
              {log.map((n) => (
                <tr key={n.id}>
                  <td className="nowrap small muted">{ago(n.created_at)}</td>
                  <td className="small">{n.name}</td>
                  <td>
                    <span className="badge badge-line">{KIND[n.kind] ?? n.kind}</span> <span className="small">{n.title}</span>
                  </td>
                  <td className="xs muted nowrap">{n.channels.map((c) => CH[c] ?? c).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
