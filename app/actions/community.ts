'use server'
import { revalidatePath } from 'next/cache'
import { bool, done, errMessage, fail, int, str, type ActionState } from '@/lib/action'
import { setSetting } from '@/lib/db'
import {
  addNote,
  answerQuestion,
  askQuestion,
  deleteNote,
  deleteQuestion,
  moderateReview,
  replyReview,
  sendBroadcast,
  updateNote,
  SEGMENTS,
  type Segment,
} from '@/lib/community'
import type { Channel } from '@/lib/notify'
import { requireAdmin, requireStaff, requireUser } from '@/lib/session'

/* ---------- заметки ---------- */
export async function addNoteAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser()
  try {
    const raw = str(fd, 'pos')
    const id = addNote(u, int(fd, 'lesson'), str(fd, 'body'), raw === '' ? null : Number(raw))
    revalidatePath('/learn', 'layout')
    return done('Заметка сохранена', { id })
  } catch (e) {
    return fail(errMessage(e))
  }
}

export async function updateNoteAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser()
  try {
    updateNote(u.id, int(fd, 'id'), str(fd, 'body'))
    revalidatePath('/learn', 'layout')
    return done('Заметка обновлена')
  } catch (e) {
    return fail(errMessage(e))
  }
}

export async function deleteNoteAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser()
  try {
    deleteNote(u.id, int(fd, 'id'))
    revalidatePath('/learn', 'layout')
    return done('Заметка удалена')
  } catch (e) {
    return fail(errMessage(e))
  }
}

/* ---------- вопросы к уроку ---------- */
export async function askQuestionAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser()
  try {
    await askQuestion(u, int(fd, 'lesson'), str(fd, 'body'))
    revalidatePath('/learn', 'layout')
    revalidatePath('/admin', 'layout')
    return done('Вопрос отправлен. Куратор ответит здесь же, уведомление придёт в кабинет')
  } catch (e) {
    return fail(errMessage(e))
  }
}

export async function deleteQuestionAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser()
  try {
    deleteQuestion(u, int(fd, 'id'))
    revalidatePath('/learn', 'layout')
    revalidatePath('/admin', 'layout')
    return done('Вопрос удалён')
  } catch (e) {
    return fail(errMessage(e))
  }
}

export async function answerQuestionAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireStaff()
  try {
    await answerQuestion(u, int(fd, 'id'), str(fd, 'answer'))
    revalidatePath('/admin', 'layout')
    revalidatePath('/learn', 'layout')
    return done('Ответ опубликован, ученик получил уведомление')
  } catch (e) {
    return fail(errMessage(e))
  }
}

/* ---------- модерация отзывов ---------- */
export async function moderateReviewAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin()
  try {
    const action = str(fd, 'do')
    const id = int(fd, 'id')
    if (action === 'reply') {
      replyReview(id, str(fd, 'reply'))
    } else if (action === 'publish' || action === 'hide') {
      await moderateReview(id, action, fd.has('reply') ? str(fd, 'reply') : undefined)
    } else return fail('Неизвестное действие')
    revalidatePath('/admin', 'layout')
    revalidatePath('/', 'layout')
    return done(action === 'publish' ? 'Отзыв опубликован' : action === 'hide' ? 'Отзыв скрыт' : 'Ответ сохранён')
  } catch (e) {
    return fail(errMessage(e))
  }
}

export async function premodAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin()
  setSetting('reviews_premod', bool(fd, 'premod') ? '1' : '0')
  revalidatePath('/admin', 'layout')
  return done(bool(fd, 'premod') ? 'Премодерация включена' : 'Отзывы публикуются сразу')
}

/* ---------- рассылка ---------- */
export async function broadcastAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireAdmin()
  try {
    const seg = str(fd, 'segment') as Segment
    if (!(seg in SEGMENTS)) return fail('Выберите сегмент')
    const n = await sendBroadcast(u, {
      title: str(fd, 'title'),
      body: str(fd, 'body'),
      url: str(fd, 'url'),
      courseId: int(fd, 'course') || null,
      segment: seg,
      channels: fd.getAll('channels').map(String) as Channel[],
    })
    revalidatePath('/admin', 'layout')
    revalidatePath('/learn', 'layout')
    return done(`Рассылка отправлена: ${n} ${n % 10 === 1 && n % 100 !== 11 ? 'ученику' : 'ученикам'}`, { sent: n })
  } catch (e) {
    return fail(errMessage(e))
  }
}
