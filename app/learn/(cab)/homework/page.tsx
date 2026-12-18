import type { Metadata } from 'next'
import Link from 'next/link'
import { Empty, HwBadge, PageHead } from '@/components/ui'
import { ago, HW_STATUS } from '@/lib/format'
import { myHomeworks } from '@/lib/school'
import { requireUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Задания' }

const TABS = [
  { k: '', t: 'Все' },
  { k: 'revision', t: HW_STATUS.revision },
  { k: 'submitted', t: HW_STATUS.submitted },
  { k: 'accepted', t: HW_STATUS.accepted },
]

export default async function MyHomework({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const u = await requireUser('/learn/homework')
  const { s = '' } = await searchParams
  const all = myHomeworks(u.id)
  const list = s ? all.filter((h) => h.status === s) : all
  return (
    <div className="stack-lg">
      <PageHead title="Домашние задания" sub="Переписка с куратором по каждому заданию. Задания на доработке показаны первыми." />
      <nav className="tabs" aria-label="Статус">
        {TABS.map((t) => (
          <Link key={t.k} href={t.k ? `/learn/homework?s=${t.k}` : '/learn/homework'} className={s === t.k ? 'on' : ''} aria-current={s === t.k ? 'page' : undefined}>
            {t.t} <span className="count">{t.k ? all.filter((h) => h.status === t.k).length : all.length}</span>
          </Link>
        ))}
      </nav>
      {list.length ? (
        <div className="card" style={{ padding: 0 }}>
          <div className="list">
            {list.map((h) => (
              <Link key={h.id} href={`/learn/${h.slug}/${h.lesson_id}#homework`} className="list-item hw-li" style={{ padding: '16px 20px' }}>
                <span className="li-ico" style={{ background: `color-mix(in srgb, ${h.color} 14%, transparent)`, color: h.color }}>
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 11l3 3L22 4" />
                    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                  </svg>
                </span>
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="li-title" style={{ display: 'block' }}>
                    {h.lesson}
                  </span>
                  <span className="xs muted">
                    {h.course} · {ago(h.updated_at)}
                    {h.attempts > 1 ? ` · попытка ${h.attempts}` : ''}
                  </span>
                  {h.last_body && (
                    <span className="small muted clamp-2" style={{ marginTop: 4 }}>
                      {h.last_role === 'student' ? 'Вы: ' : 'Куратор: '}
                      {h.last_body}
                    </span>
                  )}
                </span>
                <span className="hw-li-badge">
                  <HwBadge status={h.status} />
                </span>
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <Empty icon="homework" title={s ? 'Здесь пусто' : 'Заданий пока нет'} action={<Link href="/learn" className="btn btn-ghost">К курсам</Link>}>
          {s ? 'Заданий с таким статусом нет.' : 'Задания появляются в уроках с практикой. На тарифах с куратором их проверяют в течение 24 часов.'}
        </Empty>
      )}
    </div>
  )
}
