'use server'
// Вход, регистрация, восстановление пароля, выход.
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { fail, errMessage, str, done, type ActionState } from '@/lib/action'
import { clearAttempts, createToken, createUser, failAttempt, login, normEmail, setPassword, throttle, useToken, userByEmail, validEmail, checkToken, isStaff, userById } from '@/lib/auth'
import { isDemo, setting } from '@/lib/db'
import { notifyStaff, sendMail } from '@/lib/notify'
import { endSession, siteUrl, startSession } from '@/lib/session'

/** Безопасный адрес возврата: только относительные пути внутри сайта. */
function safeNext(v: string, fallback: string) {
  return v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/\\') ? v : fallback
}
async function ip() {
  const h = await headers()
  return (h.get('x-forwarded-for') || h.get('x-real-ip') || 'local').split(',')[0]!.trim()
}

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = normEmail(str(fd, 'email'))
  const password = String(fd.get('password') ?? '')
  if (!email || !password) return fail('Введите email и пароль')
  const key = `${email}|${await ip()}`
  const t = throttle(key)
  if (t) return fail(t)
  const u = login(email, password)
  if (!u) {
    failAttempt(key)
    return fail('Неверный email или пароль')
  }
  clearAttempts(key)
  await startSession(u.id)
  redirect(safeNext(str(fd, 'next'), isStaff(u) ? (u.role === 'admin' ? '/admin' : '/admin/homework') : '/learn'))
}

/** Быстрый вход в демо-аккаунт (только при DEMO_MODE=1). */
export async function demoLoginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  if (!isDemo()) return fail('Демо-вход отключён')
  const email = str(fd, 'email')
  if (!/@stupeni\.demo$/.test(email)) return fail('Неизвестный демо-аккаунт')
  const u = login(email, 'demo12345')
  if (!u) return fail('Демо-аккаунт недоступен: пароль был изменён')
  await startSession(u.id)
  redirect(safeNext(str(fd, 'next'), isStaff(u) ? (u.role === 'admin' ? '/admin' : '/admin/homework') : '/learn'))
}

export async function registerAction(_: ActionState, fd: FormData): Promise<ActionState> {
  if (!fd.get('agree')) return fail('Нужно согласие с офертой и политикой конфиденциальности')
  const key = `reg|${await ip()}`
  const t = throttle(key)
  if (t) return fail(t)
  let id: number
  try {
    const u = createUser({ email: str(fd, 'email'), name: str(fd, 'name'), password: String(fd.get('password') ?? ''), phone: str(fd, 'phone') || null })
    id = u.id
    failAttempt(key) // не больше 8 регистраций с одного IP за 15 минут
    void notifyStaff({ kind: 'user', title: `Новый ученик: ${u.name}`, body: u.email, url: `/admin/students/${u.id}` }, ['admin'])
    void sendMail(u.email, `Добро пожаловать в «${setting('school_name', 'Ступени')}»`, `${u.name.split(' ')[0]}, спасибо за регистрацию! В личном кабинете доступны бесплатные уроки всех курсов.`, '/learn')
  } catch (e) {
    return fail(errMessage(e))
  }
  await startSession(id)
  redirect(safeNext(str(fd, 'next'), '/learn'))
}

export async function forgotAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = normEmail(str(fd, 'email'))
  if (!validEmail(email)) return fail('Проверьте email')
  const key = `forgot|${await ip()}`
  const t = throttle(key)
  if (t) return fail(t)
  failAttempt(key)
  const u = userByEmail(email)
  const msg = 'Если такой email зарегистрирован, мы отправили на него ссылку для смены пароля. Она действует 2 часа.'
  if (!u) return done(msg)
  // общие демо-аккаунты защищены: их пароль одинаковый для всех посетителей
  if (isDemo() && u.email.endsWith('@stupeni.demo')) return fail('Это общий демо-аккаунт, пароль у него всегда demo12345. Сброс пароля можно проверить на своём аккаунте после регистрации.')
  const token = createToken(u.id, 'reset', 2)
  const path = `/reset/${token}`
  const sent = await sendMail(u.email, 'Смена пароля', 'Чтобы задать новый пароль, перейдите по ссылке. Если вы не запрашивали смену пароля, просто проигнорируйте это письмо.', path)
  // в демо без почты показываем ссылку прямо на странице, чтобы сценарий можно было пройти
  // (только для учеников: аккаунты сотрудников так не сбросить)
  if (!sent && isDemo() && u.role === 'student') return done(msg, { link: (await siteUrl()) + path })
  return done(msg)
}

export async function resetAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const token = str(fd, 'token')
  const pw = String(fd.get('password') ?? '')
  if (pw !== String(fd.get('password2') ?? '')) return fail('Пароли не совпадают')
  if (pw.length < 8) return fail('Пароль должен быть не короче 8 символов')
  if (!checkToken(token, 'reset')) return fail('Ссылка устарела или уже использована. Запросите новую.')
  const id = useToken(token, 'reset')!
  const target = userById(id)
  if (isDemo() && target?.email.endsWith('@stupeni.demo')) return fail('Пароль общего демо-аккаунта менять нельзя')
  try {
    setPassword(id, pw)
  } catch (e) {
    return fail(errMessage(e))
  }
  await startSession(id)
  redirect('/learn?welcome=reset')
}

export async function logoutAction() {
  await endSession()
  redirect('/')
}
