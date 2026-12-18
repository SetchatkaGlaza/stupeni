import { AppShell } from '@/components/AppShell'
import { CelebrationGate } from '@/components/game'
import { db, setting } from '@/lib/db'
import { unreadCount } from '@/lib/notify'
import { requireUser } from '@/lib/session'
import { queueCount } from '@/lib/admin'
import { isStaff } from '@/lib/auth'

export default async function LearnLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser('/learn')
  const revision = (db.prepare("SELECT COUNT(*) n FROM homeworks WHERE user_id = ? AND status = 'revision'").get(u.id) as { n: number }).n
  return (
    <AppShell
      area="learn"
      school={setting('school_name', 'Ступени')}
      user={{ name: u.name, email: u.email, role: u.role }}
      counts={{ unread: unreadCount(u.id), revision, queue: isStaff(u) ? queueCount() : 0 }}
    >
      {children}
      <CelebrationGate userId={u.id} />
    </AppShell>
  )
}
