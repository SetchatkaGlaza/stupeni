import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Donut, RevenueChart } from '@/components/charts'
import { Icon } from '@/components/icons'
import { deltaPct, Kpi, PageHead, Progress } from '@/components/ui'
import { dashboard, homeworkQueue } from '@/lib/admin'
import { ago, num, pl, rub } from '@/lib/format'
import { requireStaff } from '@/lib/session'

export const metadata: Metadata = { title: 'Дашборд' }

const PERIODS = [7, 30, 90]
const PALETTE = ['#ff5a1f', '#7c5cff', '#1f9d6b', '#2f6bff', '#e3a008', '#9a9ca3']

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const u = await requireStaff()
  if (u.role !== 'admin') redirect('/admin/homework')
  const sp = await searchParams
  const days = PERIODS.includes(Number(sp.days)) ? Number(sp.days) : 30
  const d = dashboard(days)
  const queue = homeworkQueue({ status: 'submitted' }).slice(0, 5)
  const mixTotal = d.tariffMix.reduce((a, t) => a + t.s, 0) || 1
  const best = d.daily.reduce((a, x) => (x.sum > a.sum ? x : a), d.daily[0]!)

  return (
    <div className="stack-lg">
      <PageHead
        title="Дашборд"
        sub="Продажи, активность учеников и нагрузка кураторов"
        actions={
          <nav className="tabs" aria-label="Период" style={{ margin: 0 }}>
            {PERIODS.map((p) => (
              <Link key={p} href={p === 30 ? '/admin' : `/admin?days=${p}`} aria-current={p === days ? 'page' : undefined}>
                {p} дней
              </Link>
            ))}
          </nav>
        }
      />

      <div className="kpis">
        <Kpi label="Выручка" icon="wallet" value={rub(d.revenue)} delta={deltaPct(d.revenue, d.revenuePrev)} />
        <Kpi label="Оплаты" icon="cart" value={num(d.orders)} delta={deltaPct(d.orders, d.ordersPrev)} />
        <Kpi label="Средний чек" icon="tag" value={rub(d.avgCheck)} hint={`за ${days} дней`} />
        <Kpi label="Регистрации" icon="users" value={num(d.regs)} delta={deltaPct(d.regs, d.regsPrev)} />
      </div>

      <div className="split">
        <section className="card stack">
          <div className="between">
            <h2 className="h3">Выручка по дням</h2>
            <span className="chart-tip">лучший день: {best.sum ? `${rub(best.sum)}` : 'нет оплат'}</span>
          </div>
          <RevenueChart data={d.daily} />
        </section>
        <section className="card stack">
          <h2 className="h3">Здоровье школы</h2>
          <dl className="kv">
            <dt>Конверсия в покупку</dt>
            <dd>{d.conversion}% регистраций за период</dd>
            <dt>Активны за 7 дней</dt>
            <dd>{pl(d.active7, 'ученик', 'ученика', 'учеников')}</dd>
            <dt>Ждут проверки</dt>
            <dd>
              <Link href="/admin/homework" className={d.queue ? 'accent' : ''}>
                {pl(d.queue, 'задание', 'задания', 'заданий')}
              </Link>
            </dd>
            <dt>Среднее время проверки</dt>
            <dd>{d.reviewHours == null ? 'нет данных' : `${String(d.reviewHours).replace('.', ',')} ч`}</dd>
          </dl>
          {d.reviewHours != null && (
            <div className={`alert ${d.reviewHours <= 24 ? 'alert-ok' : 'alert-warn'}`}>
              <Icon name={d.reviewHours <= 24 ? 'checkCircle' : 'clock'} />
              <span>{d.reviewHours <= 24 ? 'Кураторы укладываются в обещанные 24 часа.' : 'Проверка дольше 24 часов: стоит подключить ещё одного куратора.'}</span>
            </div>
          )}
        </section>
      </div>

      <section className="card stack">
        <div className="between">
          <h2 className="h3">Курсы</h2>
          <Link href="/admin/courses" className="btn btn-light btn-sm">
            Управлять курсами
          </Link>
        </div>
        <div className="table-wrap adm-table">
          <table className="table">
            <thead>
              <tr>
                <th>Курс</th>
                <th className="r">Учеников</th>
                <th>Средний прогресс</th>
                <th className="r">Дошли до конца</th>
                <th className="r">Рейтинг</th>
                <th className="r">Выручка за период</th>
                <th className="r">Всего</th>
              </tr>
            </thead>
            <tbody>
              {d.courses.map((c) => (
                <tr key={c.id} className="rowlink-wrap">
                  <td className="cell-main">
                    <Link href={`/admin/courses/${c.id}`} className="rowlink row" style={{ gap: 10 }}>
                      <span className="color-dot" style={{ background: c.color }} /> {c.title}
                    </Link>
                  </td>
                  <td className="r num">{num(c.students)}</td>
                  <td style={{ minWidth: 160 }}>
                    <div className="row" style={{ gap: 10 }}>
                      <div className="grow">
                        <Progress value={c.avgProgress} small />
                      </div>
                      <span className="xs muted num">{c.avgProgress}%</span>
                    </div>
                  </td>
                  <td className="r num">{c.completionRate}%</td>
                  <td className="r num">{c.rating ? `★ ${String(c.rating).replace('.', ',')}` : '—'}</td>
                  <td className="r num">{rub(c.revenue_period)}</td>
                  <td className="r num muted">{rub(c.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="adm-cards stack-sm">
          {d.courses.map((c) => (
            <Link key={c.id} href={`/admin/courses/${c.id}`} className="card stack-sm" style={{ padding: 14 }}>
              <span className="row" style={{ gap: 8, fontWeight: 600 }}>
                <span className="color-dot" style={{ background: c.color }} /> {c.title}
              </span>
              <Progress value={c.avgProgress} small />
              <span className="xs muted">
                {pl(c.students, 'ученик', 'ученика', 'учеников')} · прогресс {c.avgProgress}% · {rub(c.revenue_period)}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid-2">
        <section className="card stack">
          <h2 className="h3">Выручка по тарифам</h2>
          {d.tariffMix.length ? (
            <div className="row" style={{ gap: 24, alignItems: 'center', flexWrap: 'wrap' }}>
              <Donut parts={d.tariffMix.slice(0, 6).map((t, i) => ({ label: t.title, value: t.s, color: PALETTE[i]! }))} />
              <div className="stack-sm grow" style={{ minWidth: 180 }}>
                {d.tariffMix.slice(0, 6).map((t, i) => (
                  <div key={t.title} className="between small">
                    <span className="row" style={{ gap: 8 }}>
                      <span className="color-dot" style={{ background: PALETTE[i] }} /> {t.title}
                    </span>
                    <span className="num muted">{Math.round((t.s / mixTotal) * 100)}%</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="muted">Оплат пока нет</p>
          )}
        </section>
        <section className="card stack">
          <div className="between">
            <h2 className="h3">Промокоды</h2>
            <Link href="/admin/promos" className="btn btn-light btn-sm">
              Все
            </Link>
          </div>
          {d.promos.length ? (
            <div className="stack">
              {d.promos.map((p) => (
                <div key={p.code} className="hbar">
                  <span className="mono">{p.code}</span>
                  <span className="muted small num">
                    {pl(p.n, 'заказ', 'заказа', 'заказов')} · скидки {rub(p.d)}
                  </span>
                  <span className="track">
                    <i style={{ width: `${(p.n / d.promos[0]!.n) * 100}%`, background: 'var(--violet)' }} />
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">Промокоды ещё не применялись</p>
          )}
        </section>
      </div>

      <section className="card stack">
        <div className="between">
          <h2 className="h3">Очередь проверки</h2>
          <Link href="/admin/homework" className="btn btn-light btn-sm">
            Открыть очередь
          </Link>
        </div>
        {queue.length ? (
          <div className="list">
            {queue.map((h) => (
              <Link key={h.id} href={`/admin/homework/${h.id}`} className="list-item">
                <span className="color-dot" style={{ background: h.color }} />
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="li-title ellipsis" style={{ display: 'block' }}>
                    {h.name}: {h.lesson}
                  </span>
                  <span className="xs muted">
                    {h.course}
                    {h.attempts > 1 ? ` · попытка ${h.attempts}` : ''}
                  </span>
                </span>
                <span className="xs muted nowrap">{ago(h.updated_at)}</span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="muted">Все задания проверены</p>
        )}
      </section>
    </div>
  )
}
