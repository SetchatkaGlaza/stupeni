import Link from 'next/link'
import { RevealObserver } from '@/components/home'
import { SiteFooter, SiteHeader } from '@/components/SiteChrome'
import { db, isDemo } from '@/lib/db'
import { legalInfo } from '@/lib/legal'
import { currentUser } from '@/lib/session'

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser()
  const l = legalInfo()
  // пункты меню ведут на блоки главной; пустые блоки (нет авторов или отзывов) из меню убираем
  const has = (sql: string) => !!db.prepare(sql).get()
  const hide = [...(has('SELECT 1 FROM authors LIMIT 1') ? [] : ['/#authors']), ...(has('SELECT 1 FROM reviews WHERE published = 1 LIMIT 1') ? [] : ['/#reviews'])]
  return (
    <>
      {isDemo() && (
        <div className="demo-bar">
          <b>Демо-версия.</b> Оплата тестовой картой 4242 4242 4242 4242, письма не отправляются.{' '}
          {!user && <Link href="/login">Войти в демо-аккаунт</Link>}
        </div>
      )}
      <SiteHeader user={user ? { name: user.name, role: user.role } : null} school={l.school} hide={hide} />
      <main id="main">{children}</main>
      <RevealObserver />
      <SiteFooter info={{ school: l.school, legal: l.name, inn: l.inn, email: l.email, phone: l.phone, tg: l.tg }} />
    </>
  )
}
