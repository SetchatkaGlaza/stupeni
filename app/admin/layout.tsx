import type { Metadata } from 'next'
import { AppShell } from '@/components/AppShell'
import { queueCount } from '@/lib/admin'
import { openQuestionsCount, reviewCounts } from '@/lib/community'
import { setting } from '@/lib/db'
import { requireStaff } from '@/lib/session'

export const metadata: Metadata = { title: { default: 'Админка', template: '%s · Админка' }, robots: { index: false } }

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireStaff()
  return (
    <AppShell area="admin" school={setting('school_name', 'Ступени')} user={{ name: u.name, email: u.email, role: u.role }} counts={{ unread: 0, revision: 0, queue: queueCount(), questions: openQuestionsCount(), reviews: u.role === 'admin' ? reviewCounts().pending : 0 }}>
      {children}
    </AppShell>
  )
}
