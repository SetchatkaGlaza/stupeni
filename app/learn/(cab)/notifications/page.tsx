import type { Metadata } from 'next'
import Link from 'next/link'
import { readAllAction } from '@/app/actions/learn'
import { Icon, type IconName } from '@/components/icons'
import { Empty, PageHead } from '@/components/ui'
import { dateRu } from '@/lib/format'
import { inbox } from '@/lib/notify'
import { requireUser } from '@/lib/session'

export const metadata: Metadata = { title: 'Уведомления' }

const KIND_ICON: Record<string, IconName> = { review: 'homework', homework: 'homework', certificate: 'award', lesson: 'playCircle', order: 'cart', reminder: 'clock', expiring: 'clock', welcome: 'sparkle', access: 'unlock' }

export default async function Notifications() {
  const u = await requireUser('/learn/notifications')
  const items = inbox(u.id, 100)
  const unread = items.filter((n) => !n.read_at).length
  return (
    <div className="stack-lg">
      <PageHead
        title="Уведомления"
        sub={unread ? `Непрочитанных: ${unread}` : 'Всё прочитано'}
        actions={
          unread ? (
            <form action={readAllAction}>
              <button className="btn btn-ghost">
                <Icon name="check" className="ico-sm" /> Прочитать все
              </button>
            </form>
          ) : (
            <Link href="/learn/profile#notify" className="btn btn-ghost">
              <Icon name="settings" className="ico-sm" /> Настроить
            </Link>
          )
        }
      />
      {items.length ? (
        <div className="card" style={{ padding: 0 }}>
          <div className="list">
            {items.map((n) => {
              const inner = (
                <>
                  <span className="li-ico">
                    <Icon name={KIND_ICON[n.kind] ?? 'bell'} className="ico-sm" />
                  </span>
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="li-title" style={{ display: 'block' }}>
                      {n.title}
                    </span>
                    {n.body && <span className="small muted clamp-2">{n.body}</span>}
                    <span className="xs faint">{dateRu(n.created_at, true)}</span>
                  </span>
                  {n.url && <Icon name="chevronRight" className="ico-sm faint" />}
                </>
              )
              return n.url ? (
                <Link key={n.id} href={n.url} className={`list-item${n.read_at ? '' : ' unread'}`} style={{ padding: '14px 20px' }}>
                  {inner}
                </Link>
              ) : (
                <div key={n.id} className={`list-item${n.read_at ? '' : ' unread'}`} style={{ padding: '14px 20px' }}>
                  {inner}
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <Empty icon="bell" title="Уведомлений нет">
          Здесь появятся ответы кураторов, открытие новых уроков и напоминания.
        </Empty>
      )}
    </div>
  )
}
