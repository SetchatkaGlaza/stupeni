'use server'
import { revalidatePath } from 'next/cache'
import { done, errMessage, fail, int, str, type ActionState } from '@/lib/action'
import { AuthError, normEmail, setPassword, userByEmail, validEmail, verifyPassword } from '@/lib/auth'
import { db, isDemo } from '@/lib/db'
import { markAchievementsSeen } from '@/lib/game'
import { markAllRead } from '@/lib/notify'
import type { Answers } from '@/lib/quiz'
import { completeLesson, leaveReview, lessonById, submitHomework, submitQuiz } from '@/lib/school'
import { requireUser, startSession } from '@/lib/session'
import { unlinkTg } from '@/lib/telegram'

/** Общие демо-аккаунты нельзя «угнать»: email и пароль у них неизменны. */
const demoLocked = (email: string) => isDemo() && email.endsWith('@stupeni.demo')

export async function completeAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser()
  try {
    const r = completeLesson(u.id, int(fd, 'lesson'))
    revalidatePath('/learn', 'layout')
    if (r.certificate) return done('Курс пройден! Сертификат готов.', { certificate: r.certificate })
    return done('Урок пройден', { next: r.next?.id ?? null })
  } catch (e) {
    return fail(errMessage(e))
  }
}

export async function quizAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser()
  const lessonId = int(fd, 'lesson')
  const lesson = lessonById(lessonId)
  if (!lesson?.quiz) return fail('Тест не найден')
  const answers: Answers = {}
  for (const q of lesson.quiz.questions) {
    answers[q.id] = fd
      .getAll(`q_${q.id}`)
      .map(Number)
      .filter((n) => Number.isInteger(n))
  }
  const missing = lesson.quiz.questions.findIndex((q) => !answers[q.id]!.length)
  if (missing >= 0) return fail(`Ответьте на вопрос ${missing + 1}`)
  try {
    const r = submitQuiz(u.id, lessonId, answers)
    revalidatePath('/learn', 'layout')
    return r.passed ? done(`Тест пройден: ${r.score}%`, { ...r }) : { error: `Результат ${r.score}%, нужно ${lesson.quiz.pass}%. Разберите ошибки и попробуйте ещё раз.`, data: { ...r }, at: Date.now() }
  } catch (e) {
    return fail(errMessage(e))
  }
}

export async function homeworkAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser()
  try {
    submitHomework(u.id, int(fd, 'lesson'), str(fd, 'body'), fd.getAll('files').map(String).filter(Boolean))
    revalidatePath('/learn', 'layout')
    return done('Задание отправлено. Куратор ответит в течение 24 часов.')
  } catch (e) {
    return fail(errMessage(e))
  }
}

export async function reviewAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser()
  try {
    const r = leaveReview(u.id, int(fd, 'course'), int(fd, 'rating'), str(fd, 'text'))
    revalidatePath('/learn', 'layout')
    return done(r.premod ? 'Спасибо! Отзыв появится на сайте после проверки.' : 'Спасибо за отзыв!')
  } catch (e) {
    return fail(errMessage(e))
  }
}

export async function readAllAction(): Promise<void> {
  const u = await requireUser()
  markAllRead(u.id)
  revalidatePath('/learn', 'layout')
}

export async function profileAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser()
  const name = str(fd, 'name').replace(/\s+/g, ' ')
  const email = normEmail(str(fd, 'email'))
  const phone = str(fd, 'phone').replace(/[^\d+()\- ]/g, '').slice(0, 20) || null
  if (name.length < 2) return fail('Укажите имя')
  if (name.length > 80) return fail('Слишком длинное имя')
  if (!validEmail(email)) return fail('Проверьте email')
  if (demoLocked(u.email) && (email !== u.email || name !== u.name))
    return fail('В демо-аккаунте имя и email менять нельзя: им пользуются все посетители. Телефон и уведомления можно.')
  if (email !== u.email) {
    const other = userByEmail(email)
    if (other && other.id !== u.id) return fail('Этот email уже занят')
  }
  db.prepare('UPDATE users SET name = ?, email = ?, phone = ? WHERE id = ?').run(name, email, phone, u.id)
  revalidatePath('/learn', 'layout')
  return done('Профиль сохранён')
}

export async function passwordAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser()
  if (demoLocked(u.email)) return fail('В демо-аккаунте пароль менять нельзя. Зарегистрируйтесь, чтобы проверить смену пароля.')
  const cur = String(fd.get('current') ?? '')
  const pw = String(fd.get('password') ?? '')
  if (pw !== String(fd.get('password2') ?? '')) return fail('Пароли не совпадают')
  const row = userByEmail(u.email)
  if (!row || !verifyPassword(cur, row.password_hash)) return fail('Текущий пароль указан неверно')
  try {
    setPassword(u.id, pw)
    // все остальные сеансы завершены, текущий открываем заново
    await startSession(u.id)
  } catch (e) {
    return fail(e instanceof AuthError ? e.message : errMessage(e))
  }
  return done('Пароль изменён. На других устройствах нужно войти заново.')
}

export async function notifyPrefsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser()
  db.prepare('UPDATE users SET notify_email = ?, notify_tg = ? WHERE id = ?').run(fd.get('email') === 'on' ? 1 : 0, fd.get('tg') === 'on' ? 1 : 0, u.id)
  revalidatePath('/learn/profile')
  return done('Настройки уведомлений сохранены')
}

export async function unlinkTgAction(): Promise<void> {
  const u = await requireUser()
  unlinkTg(u.id)
  revalidatePath('/learn/profile')
}

/** Всплывашка о достижениях показана: больше её не повторяем. */
export async function celebrationSeenAction(codes: string[]): Promise<void> {
  const u = await requireUser()
  if (!Array.isArray(codes)) return
  markAchievementsSeen(u.id, codes.filter((c) => typeof c === 'string'))
}
