'use server'
// Серверные действия админки и кабинета куратора. Права проверяются в каждом действии,
// а не только в layout: действие можно вызвать напрямую POST-запросом.
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { bool, done, errMessage, fail, int, str, type ActionState } from '@/lib/action'
import * as A from '@/lib/admin'
import type { Role } from '@/lib/auth'
import { db, isDemo, json, setSetting, setting } from '@/lib/db'
import type { Quiz } from '@/lib/quiz'
import { lessonById, reviewHomework, SchoolError, type Attachment } from '@/lib/school'
import { deleteTelegramWebhook, setTelegramWebhook } from '@/lib/hooks'
import { requireAdmin, requireStaff, siteUrl } from '@/lib/session'
import { uploadById } from '@/lib/uploads'
import { validVideoUrl } from '@/lib/video'

type Act = (prev: ActionState, fd: FormData) => Promise<ActionState>

/** Обёртка: ошибки предметной области превращаем в сообщение формы, после успеха обновляем админку. */
function guard(fn: (fd: FormData) => ActionState | Promise<ActionState> | void | Promise<void>, ok = 'Сохранено'): Act {
  return async (_prev, fd) => {
    try {
      const r = await fn(fd)
      revalidatePath('/admin', 'layout')
      return r ?? done(ok)
    } catch (e) {
      return fail(errMessage(e))
    }
  }
}

const isDemoAccount = (userId: number) => {
  if (!isDemo()) return false
  const u = db.prepare('SELECT email FROM users WHERE id = ?').get(userId) as { email: string } | undefined
  return !!u?.email.endsWith('@stupeni.demo')
}
const optNum = (fd: FormData, k: string) => {
  const v = str(fd, k)
  return v === '' ? null : int(fd, k)
}

/* ============================== задания ============================== */
export async function reviewAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireStaff()
  const id = int(fd, 'hw')
  const verdict = str(fd, 'verdict') === 'accepted' ? 'accepted' : 'revision'
  let goTo: string | null = null
  try {
    reviewHomework(u.id, id, verdict, String(fd.get('comment') ?? ''))
    revalidatePath('/admin', 'layout')
    if (bool(fd, 'next')) {
      const n = A.nextInQueue(id)
      goTo = n ? `/admin/homework/${n}?done=${verdict}` : `/admin/homework?done=${verdict}`
    }
  } catch (e) {
    return fail(errMessage(e))
  }
  if (goTo) redirect(goTo)
  return done(verdict === 'accepted' ? 'Задание принято, ученик получил уведомление' : 'Отправлено на доработку, ученик получил уведомление')
}

/* ============================== ученики ============================== */
export const grantAction = guard(async (fd) => {
  await requireAdmin()
  A.grantAccess(int(fd, 'user'), int(fd, 'course'), optNum(fd, 'tariff'), optNum(fd, 'days'))
}, 'Доступ выдан, ученик получил уведомление')

export const revokeAction = guard(async (fd) => {
  await requireAdmin()
  A.revokeAccess(int(fd, 'user'), int(fd, 'course'))
}, 'Доступ закрыт')

export const extendAction = guard(async (fd) => {
  await requireAdmin()
  A.extendAccess(int(fd, 'user'), int(fd, 'course'), int(fd, 'days'))
}, 'Доступ продлён')

/* ============================== заказы ============================== */
export const refundAction = guard(async (fd) => {
  const u = await requireAdmin()
  await A.refundOrder(str(fd, 'order'), u.id)
}, 'Возврат оформлен, доступ по заказу закрыт')

/* ============================== курсы ============================== */
export async function createCourseAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin()
  let id: number
  try {
    id = A.createCourse({ title: str(fd, 'title'), slug: str(fd, 'slug').toLowerCase(), authorId: optNum(fd, 'author') })
  } catch (e) {
    return fail(errMessage(e))
  }
  revalidatePath('/admin', 'layout')
  redirect(`/admin/courses/${id}?created=1`)
}

export const saveCourseAction = guard(async (fd) => {
  await requireAdmin()
  const id = int(fd, 'id')
  let cover: string | null = null
  const up = str(fd, 'cover_upload')
  if (up) {
    const f = uploadById(up)
    if (!f || !/^image\//.test(f.mime)) throw new SchoolError('Обложка должна быть изображением (JPG, PNG, WebP)')
    cover = `/api/files/${f.id}`
  }
  A.updateCourse(id, {
    title: str(fd, 'title'),
    subtitle: str(fd, 'subtitle'),
    slug: str(fd, 'slug').toLowerCase(),
    category: str(fd, 'category'),
    level: str(fd, 'level'),
    color: str(fd, 'color'),
    author_id: optNum(fd, 'author'),
    duration_weeks: int(fd, 'weeks'),
    access_mode: str(fd, 'mode'),
    published: bool(fd, 'published'),
    cover,
    info: A.parseInfoLines({ outcomes: str(fd, 'outcomes'), forWhom: str(fd, 'forWhom'), faq: str(fd, 'faq'), tools: str(fd, 'tools'), result: str(fd, 'result') }),
  })
  revalidatePath('/', 'layout')
}, 'Курс сохранён')

export async function deleteCourseAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin()
  try {
    A.deleteCourse(int(fd, 'id'))
  } catch (e) {
    return fail(errMessage(e))
  }
  revalidatePath('/', 'layout')
  redirect('/admin/courses?deleted=1')
}

/* ---------- модули ---------- */
export const addModuleAction = guard(async (fd) => {
  await requireAdmin()
  A.addModule(int(fd, 'course'), str(fd, 'title'))
}, 'Модуль добавлен')
export const renameModuleAction = guard(async (fd) => {
  await requireAdmin()
  A.renameModule(int(fd, 'id'), str(fd, 'title'))
}, 'Модуль переименован')
export const deleteModuleAction = guard(async (fd) => {
  await requireAdmin()
  A.deleteModule(int(fd, 'id'))
}, 'Модуль удалён')
export const moveModuleAction = guard(async (fd) => {
  await requireAdmin()
  A.moveModule(int(fd, 'id'), str(fd, 'dir') === 'up' ? 'up' : 'down')
}, 'Порядок изменён')

/* ---------- уроки ---------- */
export async function addLessonAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin()
  let id: number
  try {
    id = A.addLesson(int(fd, 'module'), str(fd, 'title'))
  } catch (e) {
    return fail(errMessage(e))
  }
  revalidatePath('/admin', 'layout')
  redirect(`/admin/courses/${int(fd, 'course')}/lessons/${id}?created=1`)
}
export const moveLessonAction = guard(async (fd) => {
  await requireAdmin()
  A.moveLesson(int(fd, 'id'), str(fd, 'dir') === 'up' ? 'up' : 'down')
}, 'Порядок изменён')

export async function deleteLessonAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin()
  const l = lessonById(int(fd, 'id'))
  if (!l) return fail('Урок не найден')
  try {
    A.deleteLesson(l.id)
  } catch (e) {
    return fail(errMessage(e))
  }
  revalidatePath('/', 'layout')
  if (bool(fd, 'back')) redirect(`/admin/courses/${l.course_id}?lessonDeleted=1`)
  return done('Урок удалён')
}

export const saveLessonAction = guard(async (fd) => {
  await requireAdmin()
  const id = int(fd, 'id')
  // видео: загруженный файл важнее ссылки
  let video: string | null = str(fd, 'video_url') || null
  const vUp = str(fd, 'video_upload')
  if (vUp) {
    const f = uploadById(vUp)
    if (!f || !/^video\//.test(f.mime)) throw new SchoolError('Видео должно быть файлом MP4 или WebM')
    video = `upload:${f.id}`
  }
  if (str(fd, 'video_kind') === 'none') video = null
  if (video && !validVideoUrl(video)) throw new SchoolError('Ссылка на видео не распознана. Поддерживаются YouTube, Rutube, VK Видео и Kinescope.')

  const attachments = json<Attachment[]>(str(fd, 'attachments'), [])
  if (!Array.isArray(attachments)) throw new SchoolError('Некорректный список материалов')
  for (const a of attachments) {
    if (a.url.startsWith('upload:') && !uploadById(a.url.slice(7))) throw new SchoolError(`Файл «${a.name}» не найден, загрузите его ещё раз`)
    if (!a.url.startsWith('upload:') && !a.url.startsWith('/files/') && !/^https?:\/\//.test(a.url)) throw new SchoolError(`Материал «${a.name}»: нужна ссылка http(s) или файл`)
  }

  let quiz: Quiz | null = null
  if (bool(fd, 'has_quiz')) {
    quiz = json<Quiz | null>(str(fd, 'quiz'), null)
    if (!quiz) throw new SchoolError('Тест: некорректный формат')
  }
  A.updateLesson(id, {
    title: str(fd, 'title'),
    module_id: int(fd, 'module'),
    duration_min: int(fd, 'duration'),
    video_url: video,
    content: String(fd.get('content') ?? '').replace(/\r/g, ''),
    attachments: attachments.slice(0, 20).map((a) => ({ name: String(a.name).trim().slice(0, 120), url: String(a.url).trim(), ...(a.size ? { size: Number(a.size) } : {}) })),
    is_free: bool(fd, 'is_free'),
    open_after_days: int(fd, 'open_after'),
    is_stop: bool(fd, 'is_stop'),
    hw_task: bool(fd, 'has_hw') ? str(fd, 'hw_task') : null,
    quiz,
  })
  revalidatePath('/', 'layout')
}, 'Урок сохранён')

/* ---------- тарифы ---------- */
export const saveTariffAction = guard(async (fd) => {
  await requireAdmin()
  A.saveTariff({
    id: optNum(fd, 'id') ?? undefined,
    course_id: int(fd, 'course'),
    code: str(fd, 'code').toLowerCase(),
    title: str(fd, 'title'),
    price: int(fd, 'price'),
    old_price: optNum(fd, 'old_price'),
    features: A.parseLines(str(fd, 'features')),
    hw_review: bool(fd, 'hw_review'),
    access_days: optNum(fd, 'access_days'),
    active: bool(fd, 'active'),
  })
  revalidatePath('/', 'layout')
}, 'Тариф сохранён')

/* ============================== промокоды ============================== */
export const createPromoAction = guard(async (fd) => {
  await requireAdmin()
  A.createPromo({
    code: str(fd, 'code'),
    kind: str(fd, 'kind') === 'fixed' ? 'fixed' : 'percent',
    value: int(fd, 'value'),
    course_id: optNum(fd, 'course') || null,
    max_uses: optNum(fd, 'max_uses'),
    expires_at: str(fd, 'expires') || null,
  })
}, 'Промокод создан')
export const togglePromoAction = guard(async (fd) => {
  await requireAdmin()
  A.togglePromo(int(fd, 'id'))
}, 'Готово')
export const deletePromoAction = guard(async (fd) => {
  await requireAdmin()
  A.deletePromo(int(fd, 'id'))
}, 'Промокод удалён')

/* ============================== команда ============================== */
export const addStaffAction = guard(async (fd) => {
  await requireAdmin()
  const role = str(fd, 'role') === 'admin' ? 'admin' : 'curator'
  const r = A.addStaff({ email: str(fd, 'email'), name: str(fd, 'name'), role })
  return r.password
    ? done('Сотрудник добавлен. Передайте ему пароль: он показан один раз.', { password: r.password, email: str(fd, 'email').toLowerCase() })
    : done('Роль пользователя обновлена')
})
export const setRoleAction = guard(async (fd) => {
  const u = await requireAdmin()
  const target = int(fd, 'user')
  if (isDemoAccount(target)) throw new SchoolError('Роли демо-аккаунтов менять нельзя: ими пользуются все посетители')
  const role = str(fd, 'role') as Role
  if (!['student', 'curator', 'admin'].includes(role)) throw new SchoolError('Неизвестная роль')
  A.setRole(u.id, target, role)
}, 'Роль изменена')
export const resetStaffPasswordAction = guard(async (fd) => {
  await requireAdmin()
  const target = int(fd, 'user')
  if (isDemoAccount(target)) throw new SchoolError('Пароль демо-аккаунта менять нельзя')
  return done('Новый пароль создан, старые сессии завершены', { password: A.resetStaffPassword(target) })
})

/* ============================== настройки ============================== */
const SETTINGS = ['school_name', 'school_email', 'school_phone', 'support_tg', 'legal_name', 'legal_inn', 'legal_ogrn', 'legal_address', 'cert_signer', 'cert_signer_title'] as const
/** Telegram: установить или снять вебхук. Для сервера с https; локально бот работает через npm run bot. */
export const telegramWebhookAction = guard(async (fd) => {
  await requireAdmin()
  if (str(fd, 'op') === 'delete') {
    await deleteTelegramWebhook()
    return done('Вебхук снят. Для локальной работы запустите npm run bot')
  }
  await setTelegramWebhook(await siteUrl())
  return done('Вебхук подключён: бот отвечает ученикам')
})

export const saveSettingsAction = guard(async (fd) => {
  await requireAdmin()
  const v = Object.fromEntries(SETTINGS.map((k) => [k, str(fd, k).slice(0, 300)]))
  if (!v.school_name) throw new SchoolError('Введите название школы')
  if (v.school_email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.school_email)) throw new SchoolError('Проверьте email школы')
  if (v.legal_inn && !/^\d{10}(\d{2})?$/.test(v.legal_inn)) throw new SchoolError('ИНН: 10 или 12 цифр')
  if (v.legal_ogrn && !/^\d{13}(\d{2})?$/.test(v.legal_ogrn)) throw new SchoolError('ОГРН: 13 цифр, ОГРНИП: 15 цифр')
  const legalChanged = SETTINGS.some((k) => k.startsWith('legal_') && setting(k) !== v[k])
  for (const k of SETTINGS) setSetting(k, v[k]!)
  // дата редакции документов меняется, только когда поменялись реквизиты
  if (legalChanged) setSetting('legal_updated', new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: process.env.SCHOOL_TZ || 'Europe/Moscow' }).replace(' г.', ''))
  revalidatePath('/', 'layout')
}, 'Настройки сохранены')
