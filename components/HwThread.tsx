// Переписка по домашнему заданию: одна разметка для ученика и для куратора.
import { dateRu } from '@/lib/format'
import type { HwMessage } from '@/lib/school'
import { humanSize, isImage } from '@/lib/uploads'
import { Icon } from './icons'
import { Avatar, HwBadge } from './ui'

export function HwThread({ thread, viewer, className = 'thread' }: { thread: HwMessage[]; viewer: 'student' | 'staff'; className?: string }) {
  return (
    <div className={className}>
      {thread.map((m) => {
        const isStaffMsg = m.role !== 'student'
        // «свои» сообщения справа: для ученика это его ответы, для куратора ответы школы
        const mine = viewer === 'student' ? !isStaffMsg : isStaffMsg
        const who = viewer === 'student' && !isStaffMsg ? 'Вы' : m.name
        return (
          <div key={m.id} className={`msg${isStaffMsg ? ' staff' : ''}${m.verdict ? ` v-${m.verdict}` : ''}`} data-mine={mine ? '1' : undefined}>
            <Avatar name={m.name} size="sm" />
            <div className="bubble">
              <div className="m-head">
                <b>{who}</b>
                {isStaffMsg && <span className="badge badge-line">{m.role === 'admin' ? 'администратор' : 'куратор'}</span>}
                {m.verdict && <HwBadge status={m.verdict} />}
                <span>{dateRu(m.created_at, true)}</span>
              </div>
              {m.body && <div className="m-body">{m.body}</div>}
              {m.files.length > 0 && (
                <div className="thumbs">
                  {m.files.map((f) =>
                    isImage(f.name) ? (
                      <a key={f.id} className="thumb" href={`/api/files/${f.id}`} target="_blank" rel="noopener" title={f.name}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/api/files/${f.id}`} alt={f.name} loading="lazy" />
                      </a>
                    ) : (
                      <a key={f.id} className="file-pill" href={`/api/files/${f.id}?download=1`}>
                        <Icon name="file" className="ico-sm" /> {f.name} <span className="muted xs">{humanSize(f.size)}</span>
                      </a>
                    ),
                  )}
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
