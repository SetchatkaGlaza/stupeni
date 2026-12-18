// Правила открытия уроков. Чистые функции без БД: легко тестировать.
//  open        все уроки сразу;
//  sequential  следующий урок открывается после прохождения предыдущего;
//  drip        урок открывается на N-й день после покупки (open_after_days).
// Стоп-урок в любом режиме не пускает дальше, пока задание не принято куратором.

export type AccessMode = 'open' | 'sequential' | 'drip'
export interface LessonLite {
  id: number
  is_free: number
  open_after_days: number
  is_stop: number
  hw_task: string | null
}
export type LockReason = 'buy' | 'previous' | 'drip' | 'stop' | 'expired'
export interface LessonState {
  open: boolean
  done: boolean
  reason: LockReason | null
  opensAt: Date | null
  /** id стоп-урока, который держит этот урок закрытым */
  blockedBy: number | null
}

export interface AccessInput {
  mode: AccessMode
  lessons: LessonLite[]
  completed: Set<number>
  /** уроки со стоп-заданием, которое принято (для стоп-уроков задание обязано быть принято) */
  accepted: Set<number>
  enrolled: boolean
  startedAt: Date | null
  expiresAt: Date | null
  staff?: boolean
  now?: Date
}

export function lessonStates(a: AccessInput): Map<number, LessonState> {
  const now = a.now ?? new Date()
  const res = new Map<number, LessonState>()
  const expired = !!(a.enrolled && a.expiresAt && a.expiresAt <= now)
  let prevDone = true
  let stopper: number | null = null
  for (const l of a.lessons) {
    const done = a.completed.has(l.id)
    const st: LessonState = { open: true, done, reason: null, opensAt: null, blockedBy: null }
    if (a.staff) {
      res.set(l.id, st)
      continue
    }
    if (!a.enrolled || expired) {
      if (!l.is_free) Object.assign(st, { open: false, reason: expired ? 'expired' : 'buy' })
    } else if (stopper !== null) {
      Object.assign(st, { open: false, reason: 'stop', blockedBy: stopper })
    } else if (a.mode === 'sequential' && !prevDone && !l.is_free) {
      Object.assign(st, { open: false, reason: 'previous' })
    } else if (a.mode === 'drip' && l.open_after_days > 0 && a.startedAt) {
      const at = new Date(a.startedAt.getTime() + l.open_after_days * 864e5)
      if (at > now && !l.is_free) Object.assign(st, { open: false, reason: 'drip', opensAt: at })
    }
    if (st.done) st.open = st.open || a.enrolled
    res.set(l.id, st)
    prevDone = done
    if (a.enrolled && !expired && l.is_stop && l.hw_task && !a.accepted.has(l.id) && st.open) stopper = l.id
  }
  return res
}

export const LOCK_TEXT: Record<LockReason, string> = {
  buy: 'Урок доступен после покупки курса',
  previous: 'Откроется, когда пройдёте предыдущий урок',
  drip: 'Откроется по расписанию',
  stop: 'Откроется, когда куратор примет задание стоп-урока',
  expired: 'Срок доступа к курсу закончился',
}
