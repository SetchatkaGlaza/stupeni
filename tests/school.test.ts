// Сквозные сценарии на временной базе: покупка, прохождение курса, задания и стоп-урок, сертификат,
// возврат, привязка Telegram, админка. База наполняется теми же демо-данными, что и на сайте.
import { beforeAll, describe, expect, it } from 'vitest'
import type * as AuthT from '@/lib/auth'
import type * as SchoolT from '@/lib/school'
import type * as OrdersT from '@/lib/orders'
import type * as AdminT from '@/lib/admin'
import type * as NotifyT from '@/lib/notify'
import type * as TgT from '@/lib/telegram'
import type * as GuardT from '@/lib/guard'
import type * as DbT from '@/lib/db'

let auth: typeof AuthT, school: typeof SchoolT, orders: typeof OrdersT, admin: typeof AdminT, notify: typeof NotifyT, tg: typeof TgT, guard: typeof GuardT, dbm: typeof DbT

const CARD_OK = '4242 4242 4242 4242'
const CARD_DECLINE = '4000 0000 0000 0002'
const tick = () => new Promise((r) => setTimeout(r, 30))

beforeAll(async () => {
  // модули с базой импортируем после tests/setup.ts, который задаёт DATA_DIR
  dbm = await import('@/lib/db')
  auth = await import('@/lib/auth')
  school = await import('@/lib/school')
  orders = await import('@/lib/orders')
  admin = await import('@/lib/admin')
  notify = await import('@/lib/notify')
  tg = await import('@/lib/telegram')
  guard = await import('@/lib/guard')
})

let n = 0
const newStudent = () => auth.createUser({ email: `test${++n}@example.ru`, name: `Тест Ученик${n}`, password: 'password123' })
const course = (slug: string) => school.courseBySlug(slug)!
const tariff = (slug: string, code: string) => school.tariffs(course(slug).id).find((t) => t.code === code)!
const buy = (userId: number, slug: string, code: string, promo?: string) => {
  const o = orders.createOrder(userId, tariff(slug, code).id, promo)
  const r = orders.demoPay(o.id, userId, CARD_OK, '12/30', '123')
  expect(r.ok).toBe(true)
  return orders.orderById(o.id)!
}
/** Проходит урок так, как это сделал бы ученик: тест, задание или кнопка «Урок пройден». */
const pass = (userId: number, lessonId: number) => {
  const l = school.lessonById(lessonId)!
  if (l.quiz) {
    const answers = Object.fromEntries(l.quiz.questions.map((q) => [q.id, q.correct]))
    expect(school.submitQuiz(userId, l.id, answers).passed).toBe(true)
  }
  if (l.hw_task) {
    const pr = school.progressFor(userId, course(school.courseById(l.course_id)!.slug))
    if (pr.review) school.submitHomework(userId, l.id, 'Готово, вот мой результат: всё по заданию.', [])
    else school.completeLesson(userId, l.id)
  } else if (!l.quiz) school.completeLesson(userId, l.id)
}

describe('демо-данные', () => {
  it('база наполнена', () => {
    const one = (sql: string) => (dbm.db.prepare(sql).get() as { n: number }).n
    expect(one('SELECT COUNT(*) n FROM courses WHERE published = 1')).toBe(5)
    expect(one('SELECT COUNT(*) n FROM lessons')).toBeGreaterThan(40)
    expect(one("SELECT COUNT(*) n FROM orders WHERE status = 'paid'")).toBeGreaterThan(100)
    expect(auth.login('admin@stupeni.demo', 'demo12345')?.role).toBe('admin')
    expect(auth.login('student@stupeni.demo', 'wrong')).toBeNull()
  })
  it('номера заказов идут по порядку создания', () => {
    const rows = dbm.db.prepare('SELECT no FROM orders ORDER BY created_at, rowid').all() as { no: number }[]
    expect(rows.every((r, i) => i === 0 || r.no > rows[i - 1]!.no)).toBe(true)
  })
})

describe('покупка курса', () => {
  it('промокод, отказ банка, повторная оплата, доступ и уведомление', async () => {
    const u = newStudent()
    const t = tariff('mobile-photo', 'curator')
    const promoBefore = orders.promoByCode('START10')!.used
    const o = orders.createOrder(u.id, t.id, 'start10')
    expect(o).toMatchObject({ base_price: 7900, discount: 790, amount: 7110, promo_code: 'START10', status: 'pending', provider: 'demo' })

    const declined = orders.demoPay(o.id, u.id, CARD_DECLINE, '12/30', '123')
    expect(declined).toMatchObject({ ok: false, declined: true })
    expect(orders.orderById(o.id)!.status).toBe('failed')
    expect(school.enrollment(u.id, t.course_id)).toBeNull()

    expect(orders.demoPay(o.id, u.id, '4242 4242 4242 4241', '12/30', '123')).toMatchObject({ ok: false, error: 'Проверьте номер карты' })
    expect(orders.demoPay(o.id, u.id, CARD_OK, '01/20', '123')).toMatchObject({ ok: false, error: 'Срок действия карты истёк' })
    expect(orders.demoPay(o.id, u.id + 1, CARD_OK, '12/30', '123')).toMatchObject({ ok: false, error: 'Заказ не найден' })

    expect(orders.demoPay(o.id, u.id, CARD_OK, '12/30', '123').ok).toBe(true)
    const paid = orders.orderById(o.id)!
    expect(paid.status).toBe('paid')
    expect(paid.error).toBeNull()
    expect(school.enrollment(u.id, t.course_id)).toMatchObject({ status: 'active', tariff_id: t.id, expires_at: null })
    expect(orders.promoByCode('START10')!.used).toBe(promoBefore + 1)
    // повторное подтверждение оплаты ничего не меняет
    expect(orders.markPaid(o.id)).toBe(false)
    expect(orders.promoByCode('START10')!.used).toBe(promoBefore + 1)

    await tick()
    expect(notify.inbox(u.id)[0]!.title).toContain('Оплата прошла')
  })

  it('нельзя купить повторно, промокод другого курса не принимается', () => {
    const u = newStudent()
    buy(u.id, 'excel-pro', 'curator')
    expect(() => orders.createOrder(u.id, tariff('excel-pro', 'curator').id)).toThrow('уже есть доступ')
    expect(() => orders.createOrder(u.id, tariff('figma-start', 'self').id, 'PHOTO20')).toThrow('не действует для этого курса')
    expect(() => orders.createOrder(u.id, tariff('figma-start', 'self').id, 'BLACKFRIDAY')).toThrow('истёк')
  })

  it('новый заказ получает следующий номер', () => {
    const u = newStudent()
    const max = (dbm.db.prepare('SELECT MAX(no) n FROM orders').get() as { n: number }).n
    expect(orders.createOrder(u.id, tariff('ai-for-work', 'self').id).no).toBe(max + 1)
  })
})

describe('прохождение курса «по порядку» со стоп-уроком', () => {
  it('уроки, тесты, доработка задания, принятие, сертификат', async () => {
    const u = newStudent()
    const curator = auth.userByEmail('curator@stupeni.demo')!
    const c = course('mobile-photo')
    const lessons = school.flatLessons(c.id)
    const stopIdx = lessons.findIndex((l) => l.is_stop)
    expect(stopIdx).toBeGreaterThan(0)

    // до покупки: бесплатные открыты, платные нет
    let pr = school.progressFor(u.id, c)
    const paidLesson = lessons.find((l) => !l.is_free)!
    expect(pr.states.get(paidLesson.id)).toMatchObject({ open: false, reason: 'buy' })
    expect(guard.lessonGuard(null, paidLesson.id)).toMatchObject({ ok: false, status: 401 })
    expect(guard.lessonGuard(u, paidLesson.id)).toMatchObject({ ok: false, status: 403 })

    buy(u.id, 'mobile-photo', 'curator')
    pr = school.progressFor(u.id, c)
    // по порядку: первый урок открыт, первый платный после него ждёт прохождения предыдущего
    expect(pr.states.get(lessons[0]!.id)!.open).toBe(true)
    const firstPaid = lessons.findIndex((l, i) => i > 0 && !l.is_free)
    expect(pr.states.get(lessons[firstPaid]!.id)).toMatchObject({ open: false, reason: 'previous' })

    // проходим всё до стоп-урока
    for (const l of lessons.slice(0, stopIdx)) pass(u.id, l.id)
    const stop = lessons[stopIdx]!
    const after = lessons[stopIdx + 1]!
    pr = school.progressFor(u.id, c)
    expect(pr.states.get(stop.id)!.open).toBe(true)
    expect(() => school.completeLesson(u.id, stop.id)).toThrow('Отправьте домашнее задание')

    // сдаём стоп-задание: следующий урок закрыт до проверки
    const hw = school.submitHomework(u.id, stop.id, 'Первая попытка', [])
    expect(hw.status).toBe('submitted')
    expect(() => school.submitHomework(u.id, stop.id, 'ещё раз', [])).toThrow('уже на проверке')
    expect(school.progressFor(u.id, c).states.get(after.id)).toMatchObject({ open: false, reason: 'stop' })
    expect(admin.homeworkQueue().some((q) => q.id === hw.id)).toBe(true)

    // на доработку: комментарий обязателен, урок не засчитан
    expect(() => school.reviewHomework(curator.id, hw.id, 'revision', '')).toThrow('Напишите, что нужно исправить')
    school.reviewHomework(curator.id, hw.id, 'revision', 'Фокус ушёл на волосы, переснимите.')
    await tick()
    expect(notify.inbox(u.id)[0]!.title).toContain('на доработку')
    expect(school.progressFor(u.id, c).states.get(after.id)!.open).toBe(false)

    // исправили и сдали снова: та же переписка, попытка 2
    const again = school.submitHomework(u.id, stop.id, 'Переснял с фокусом на глаз', [])
    expect(again.id).toBe(hw.id)
    expect(again.attempts).toBe(2)
    expect(school.homeworkThread(hw.id).map((m) => m.verdict ?? 'student')).toEqual(['student', 'revision', 'student'])

    school.reviewHomework(curator.id, hw.id, 'accepted', 'Отлично!')
    pr = school.progressFor(u.id, c)
    expect(pr.states.get(stop.id)!.done).toBe(true)
    expect(pr.states.get(after.id)!.open).toBe(true)

    // проходим остальное: на последнем уроке выдаётся сертификат
    for (const l of lessons.slice(stopIdx + 1)) pass(u.id, l.id)
    pr = school.progressFor(u.id, c)
    expect(pr.done).toBe(true)
    const certs = school.myCertificates(u.id)
    expect(certs).toHaveLength(1)
    const cert = school.certificateByCode(certs[0]!.code)!
    expect(cert).toMatchObject({ name: u.name, course_id: c.id })
    expect(cert.code).toMatch(/^ST-/)
    await tick()
    expect(notify.inbox(u.id).some((x) => x.kind === 'certificate')).toBe(true)
  })

  it('тест с лимитом попыток', () => {
    const u = newStudent()
    const c = course('mobile-photo')
    buy(u.id, 'mobile-photo', 'self')
    const lessons = school.flatLessons(c.id)
    const qi = lessons.findIndex((l) => l.quiz)
    for (const l of lessons.slice(0, qi)) pass(u.id, l.id)
    const ql = lessons[qi]!
    const wrong = Object.fromEntries(ql.quiz!.questions.map((q) => [q.id, [q.options.length - 1 === q.correct[0] ? 0 : q.options.length - 1]]))
    const r1 = school.submitQuiz(u.id, ql.id, wrong)
    expect(r1.passed).toBe(false)
    expect(() => school.completeLesson(u.id, ql.id)).toThrow('Сначала пройдите тест')
    const right = Object.fromEntries(ql.quiz!.questions.map((q) => [q.id, q.correct]))
    expect(school.submitQuiz(u.id, ql.id, right)).toMatchObject({ passed: true, score: 100, completed: true })
    expect(() => school.submitQuiz(u.id, ql.id, right)).toThrow('уже пройден')
  })

  it('тариф без куратора: задание для самопроверки', () => {
    const u = newStudent()
    const c = course('excel-pro') // режим «открыт», все уроки сразу
    buy(u.id, 'excel-pro', 'self')
    const hwLesson = school.flatLessons(c.id).find((l) => l.hw_task && !l.quiz)!
    expect(() => school.submitHomework(u.id, hwLesson.id, 'ответ', [])).toThrow('самопроверки')
    expect(() => school.completeLesson(u.id, hwLesson.id)).not.toThrow()
  })
})

describe('расписание (drip)', () => {
  it('урок на N-й день закрыт сразу после покупки', () => {
    const u = newStudent()
    const c = course('figma-start')
    buy(u.id, 'figma-start', 'self')
    const later = school.flatLessons(c.id).find((l) => l.open_after_days > 0)!
    const st = school.progressFor(u.id, c).states.get(later.id)!
    expect(st).toMatchObject({ open: false, reason: 'drip' })
    expect(st.opensAt!.getTime()).toBeGreaterThan(Date.now())
  })
})

describe('администрирование', () => {
  it('возврат закрывает доступ, выданный этим заказом', async () => {
    const u = newStudent()
    const adminUser = auth.userByEmail('admin@stupeni.demo')!
    const o = buy(u.id, 'english-travel', 'curator')
    await admin.refundOrder(o.id, adminUser.id)
    expect(orders.orderById(o.id)!.status).toBe('refunded')
    expect(school.enrollment(u.id, o.course_id)!.status).toBe('revoked')
    await expect(admin.refundOrder(o.id, adminUser.id)).rejects.toThrow('только оплаченный')
  })

  it('после возврата ручная выдача даёт ровно выбранный тариф, а не возвращённый', async () => {
    const u = newStudent()
    const adminUser = auth.userByEmail('admin@stupeni.demo')!
    const o = buy(u.id, 'mobile-photo', 'curator')
    await admin.refundOrder(o.id, adminUser.id)
    const self = tariff('mobile-photo', 'self')
    admin.grantAccess(u.id, o.course_id, self.id, null)
    const e = school.enrollment(u.id, o.course_id)!
    expect(e).toMatchObject({ status: 'active', tariff_id: self.id, order_id: null })
  })

  it('активный доступ ручной выдачей не ухудшается', () => {
    const u = newStudent()
    const cur = tariff('excel-pro', 'curator')
    buy(u.id, 'excel-pro', 'curator')
    admin.grantAccess(u.id, cur.course_id, tariff('excel-pro', 'self').id, null)
    expect(school.enrollment(u.id, cur.course_id)!.tariff_id).toBe(cur.id)
  })

  it('ручная выдача, продление и отзыв доступа', () => {
    const u = newStudent()
    const c = course('ai-for-work')
    admin.grantAccess(u.id, c.id, tariff('ai-for-work', 'self').id, 30)
    const e1 = school.enrollment(u.id, c.id)!
    expect(e1.status).toBe('active')
    expect(e1.expires_at).not.toBeNull()
    admin.extendAccess(u.id, c.id, 10)
    const e2 = school.enrollment(u.id, c.id)!
    const diff = (new Date(e2.expires_at! + 'Z').getTime() - new Date(e1.expires_at! + 'Z').getTime()) / 864e5
    expect(Math.round(diff)).toBe(10)
    admin.revokeAccess(u.id, c.id)
    expect(school.enrollment(u.id, c.id)!.status).toBe('revoked')
    expect(() => admin.extendAccess(u.id, c.id, 0)).toThrow('от 1 до 3650')
  })

  it('промокоды: проверка кода и скидки', () => {
    expect(() => admin.createPromo({ code: 'ой', kind: 'percent', value: 10, course_id: null, max_uses: null, expires_at: null })).toThrow('латиница')
    expect(() => admin.createPromo({ code: 'HALFPRICE', kind: 'percent', value: 95, course_id: null, max_uses: null, expires_at: null })).toThrow('от 1 до 90')
    admin.createPromo({ code: 'newyear', kind: 'fixed', value: 1000, course_id: null, max_uses: 10, expires_at: null })
    expect(orders.promoByCode('NEWYEAR')).toMatchObject({ kind: 'fixed', value: 1000, max_uses: 10 })
  })

  it('дашборд, воронка и выгрузка заказов', () => {
    const d = admin.dashboard(30)
    expect(d.revenue).toBeGreaterThan(0)
    expect(d.courses.length).toBe(5)
    const f = admin.courseFunnel(course('mobile-photo').id)
    expect(f.enrolled).toBeGreaterThanOrEqual(f.started)
    expect(f.started).toBeGreaterThanOrEqual(f.done)
    const csv = admin.ordersCsv({ status: 'paid' })
    expect(csv.startsWith('\uFEFFНомер;Дата')).toBe(true)
    expect(csv.split('\r\n').length).toBe(admin.ordersSummary().paid + 1)
  })

  it('курс в конструкторе: модуль, урок, перестановка, удаление', () => {
    const id = admin.createCourse({ title: 'Тестовый курс', slug: 'test-course', authorId: null })
    expect(() => admin.createCourse({ title: 'Дубль', slug: 'test-course', authorId: null })).toThrow()
    admin.addModule(id, 'Модуль 1')
    const mod = school.program(id)[0]!
    const a = admin.addLesson(mod.id, 'Урок А')
    const b = admin.addLesson(mod.id, 'Урок Б')
    expect(school.flatLessons(id).map((l) => l.id)).toEqual([a, b])
    admin.moveLesson(b, 'up')
    expect(school.flatLessons(id).map((l) => l.id)).toEqual([b, a])
    admin.deleteLesson(a)
    expect(school.flatLessons(id).map((l) => l.id)).toEqual([b])
    admin.deleteCourse(id)
    expect(school.courseById(id)).toBeNull()
  })
})

describe('Telegram-бот', () => {
  it('привязка по одноразовой ссылке и команды', async () => {
    const u = newStudent()
    const msg = (text: string, chat = 555001) => ({ message: { chat: { id: chat, type: 'private' }, from: { username: 'tester' }, text } })
    expect(await tg.handleUpdate(msg('/progress'))).toContain('не подключён')
    const token = auth.createToken(u.id, 'tg_link', 24)
    expect(await tg.handleUpdate(msg(`/start ${token}`))).toContain('Аккаунт подключён')
    expect(auth.userById(u.id)).toMatchObject({ tg_chat_id: '555001', tg_username: 'tester' })
    // ссылка одноразовая
    expect(await tg.handleUpdate(msg(`/start ${token}`, 555002))).toContain('устарела')
    buy(u.id, 'excel-pro', 'self')
    expect(await tg.handleUpdate(msg('/progress'))).toMatch(/Ваш прогресс[\s\S]*Excel для работы: 0 из \d+/)
    expect(await tg.handleUpdate(msg('/stop'))).toContain('отключены')
    expect(auth.userById(u.id)!.notify_tg).toBe(0)
    // группы бот игнорирует
    expect(await tg.handleUpdate({ message: { chat: { id: -100, type: 'group' }, text: '/progress' } })).toBeNull()
  })
})

describe('уведомления', () => {
  it('счётчик непрочитанных и «прочитать все»', async () => {
    const u = newStudent()
    await notify.notify(u.id, { kind: 'access', title: 'Привет', body: 'Текст' })
    await notify.notify(u.id, { kind: 'access', title: 'Ещё', body: 'Текст' })
    expect(notify.unreadCount(u.id)).toBe(2)
    notify.markAllRead(u.id)
    expect(notify.unreadCount(u.id)).toBe(0)
  })
})
