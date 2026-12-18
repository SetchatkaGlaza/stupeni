import type { Metadata } from 'next'
import { createPromoAction, deletePromoAction, togglePromoAction } from '@/app/actions/admin'
import { ActionForm, ConfirmButton, Submit } from '@/components/client'
import { Icon } from '@/components/icons'
import { Empty, PageHead } from '@/components/ui'
import { courseOptions, promoList } from '@/lib/admin'
import { dateRu, rub } from '@/lib/format'
import { requireAdmin } from '@/lib/session'

export const metadata: Metadata = { title: 'Промокоды' }

export default async function Promos() {
  await requireAdmin()
  const list = promoList()
  const courses = courseOptions()

  return (
    <div className="stack-lg">
      <PageHead title="Промокоды" sub="Скидки для рассылок, партнёров и акций. Ученик вводит код при оформлении заказа." />

      <section className="card stack">
        <h2 className="h3">Новый промокод</h2>
        <ActionForm action={createPromoAction} className="form-grid" reset toast refresh>
          <div className="field">
            <label htmlFor="p-code">Код</label>
            <input id="p-code" name="code" className="input mono" required pattern="[A-Za-z0-9_\-]{3,24}" placeholder="SPRING15" style={{ textTransform: 'uppercase' }} />
          </div>
          <div className="field">
            <label htmlFor="p-value">Скидка</label>
            <div className="row" style={{ gap: 8 }}>
              <input id="p-value" name="value" type="number" min={1} className="input" required placeholder="15" />
              <select name="kind" className="select" style={{ width: 110 }} aria-label="Тип скидки">
                <option value="percent">%</option>
                <option value="fixed">₽</option>
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="p-course">Курс</label>
            <select id="p-course" name="course" className="select" defaultValue="">
              <option value="">Любой курс</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="p-max">Лимит использований</label>
            <input id="p-max" name="max_uses" type="number" min={1} className="input" placeholder="без лимита" />
          </div>
          <div className="field">
            <label htmlFor="p-exp">Действует до</label>
            <input id="p-exp" name="expires" type="date" className="input" />
            <span className="hint">Включительно. Пусто: бессрочно.</span>
          </div>
          <div className="field" style={{ justifyContent: 'flex-end', alignItems: 'flex-start' }}>
            <Submit>
              <Icon name="plus" /> Создать
            </Submit>
          </div>
        </ActionForm>
      </section>

      {list.length ? (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap" style={{ border: 0 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Код</th>
                  <th>Скидка</th>
                  <th>Курс</th>
                  <th className="r">Применён</th>
                  <th>Срок</th>
                  <th>Статус</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((p) => {
                  const works = !!p.active && !p.state
                  return (
                    <tr key={p.id}>
                      <td>
                        <b className="mono">{p.code}</b>
                      </td>
                      <td className="num nowrap">{p.kind === 'percent' ? `${p.value}%` : rub(p.value)}</td>
                      <td className="small">{p.course ?? <span className="muted">любой</span>}</td>
                      <td className="r num">
                        {p.used}
                        {p.max_uses ? <span className="muted"> / {p.max_uses}</span> : null}
                      </td>
                      <td className="small nowrap">{p.expires_at ? `до ${dateRu(p.expires_at)}` : <span className="muted">бессрочно</span>}</td>
                      <td>
                        {works ? <span className="badge badge-ok badge-dot">действует</span> : <span className="badge badge-dot" title={p.state ?? ''}>{!p.active ? 'отключён' : p.state?.includes('истёк') ? 'истёк' : 'исчерпан'}</span>}
                      </td>
                      <td className="r nowrap">
                        <ConfirmButton action={togglePromoAction} fields={{ id: p.id }} className="btn btn-light btn-xs" toastText={p.active ? 'Промокод отключён' : 'Промокод включён'}>
                          {p.active ? 'Отключить' : 'Включить'}
                        </ConfirmButton>{' '}
                        {!p.used && (
                          <ConfirmButton action={deletePromoAction} fields={{ id: p.id }} confirm={`Удалить промокод ${p.code}?`} className="btn btn-ghost btn-xs btn-icon">
                            <span className="sr">Удалить</span>
                            <Icon name="trash" className="ico-sm" />
                          </ConfirmButton>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <Empty icon="tag" title="Промокодов пока нет" />
      )}
    </div>
  )
}
