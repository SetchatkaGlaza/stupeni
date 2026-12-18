// Наполнение пустой базы демо-данными: курсы, ученики, заказы, прогресс, задания, отзывы, сертификаты.
// Генерация детерминированная (seed 42), чтобы скриншоты и тесты были воспроизводимы.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import type Database from 'better-sqlite3'
import { hashPassword } from './auth'
import { AUTHORS, COURSES, CURATOR_FIX, CURATOR_OK, FIRST_F, FIRST_M, HW_ANSWERS, LAST, MAIL_DOMAINS, PROMOS, REVIEWS, TRANSLIT } from './seed-data'

function rng(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const sql = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ')

export function seed(db: Database.Database, now = new Date()) {
  const r = rng(42)
  const pick = <T>(a: T[]) => a[Math.floor(r() * a.length)]!
  const ago = (days: number, jitterH = 0) => new Date(now.getTime() - days * 864e5 - Math.floor(r() * jitterH * 36e5))
  const demoHash = hashPassword('demo12345')

  const run = db.transaction(() => {
    /* ---------- настройки ---------- */
    const settings: Record<string, string> = {
      school_name: 'Ступени',
      school_email: 'hello@stupeni.ru',
      school_phone: '+7 900 000-00-00',
      support_tg: '@stupeni_support',
      legal_name: 'ИП Лебедева Мария Андреевна',
      legal_inn: '352500000000',
      legal_ogrn: '320352500000000',
      legal_address: '160000, г. Вологда, ул. Мира, д. 1, офис 1',
      legal_updated: '1 декабря 2026',
      cert_signer: 'Мария Лебедева',
      cert_signer_title: 'Директор онлайн-школы «Ступени»',
      hw_sla_hours: '24',
    }
    const setS = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
    for (const [k, v] of Object.entries(settings)) setS.run(k, v)

    /* ---------- команда и демо-ученик ---------- */
    const insUser = db.prepare('INSERT INTO users (email, name, password_hash, role, created_at, last_seen_at, phone) VALUES (?, ?, ?, ?, ?, ?, ?)')
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@stupeni.demo'
    const adminHash = process.env.ADMIN_PASSWORD ? hashPassword(process.env.ADMIN_PASSWORD) : demoHash
    const adminId = Number(insUser.run(adminEmail, 'Мария Лебедева', adminHash, 'admin', sql(ago(200)), sql(ago(0.1)), '+7 900 111-22-33').lastInsertRowid)
    const curatorId = Number(insUser.run('curator@stupeni.demo', 'Илья Кузнецов', demoHash, 'curator', sql(ago(190)), sql(ago(0.3)), null).lastInsertRowid)
    const studentId = Number(insUser.run('student@stupeni.demo', 'Алексей Смирнов', demoHash, 'student', sql(ago(75)), sql(ago(1)), '+7 911 500-60-70').lastInsertRowid)

    /* ---------- авторы и курсы ---------- */
    const authorIds = AUTHORS.map((a) => Number(db.prepare('INSERT INTO authors (name, title, bio, photo) VALUES (?, ?, ?, ?)').run(a.name, a.title, a.bio, a.photo).lastInsertRowid))
    const courseIds: Record<string, number> = {}
    const lessonsBy: Record<string, { id: number; hw: boolean; stop: boolean; quiz: boolean; day: number }[]> = {}
    const tariffsBy: Record<string, { id: number; code: string; price: number; review: boolean; days: number | null }[]> = {}
    const insLesson = db.prepare(
      'INSERT INTO lessons (course_id, module_id, title, sort, duration_min, video_url, content, attachments, is_free, open_after_days, is_stop, hw_task, quiz) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    COURSES.forEach((c, ci) => {
      const id = Number(
        db
          .prepare('INSERT INTO courses (slug, title, subtitle, category, level, color, cover, author_id, duration_weeks, access_mode, published, info, sort, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)')
          .run(c.slug, c.title, c.subtitle, c.category, c.level, c.color, c.cover, authorIds[c.author], c.weeks, c.mode, JSON.stringify(c.info), ci + 1, sql(ago(180 - ci * 10)))
          .lastInsertRowid,
      )
      courseIds[c.slug] = id
      lessonsBy[c.slug] = []
      c.modules.forEach((m, mi) => {
        const mid = Number(db.prepare('INSERT INTO modules (course_id, title, sort) VALUES (?, ?, ?)').run(id, m.title, mi + 1).lastInsertRowid)
        m.lessons.forEach((l, li) => {
          const files = (l.files ?? []).map((f) => {
            const p = path.join(process.cwd(), 'assets', 'lesson-files', path.basename(f.url))
            return { ...f, size: fs.existsSync(p) ? fs.statSync(p).size : f.size }
          })
          const lid = Number(
            insLesson.run(id, mid, l.title, li + 1, l.min, l.video ?? null, l.content, JSON.stringify(files), l.free ? 1 : 0, l.day ?? 0, l.stop ? 1 : 0, l.hw ?? null, l.quiz ? JSON.stringify(l.quiz) : null).lastInsertRowid,
          )
          lessonsBy[c.slug]!.push({ id: lid, hw: !!l.hw, stop: !!l.stop, quiz: !!l.quiz, day: l.day ?? 0 })
        })
      })
      tariffsBy[c.slug] = c.tariffs.map((t, ti) => ({
        id: Number(
          db
            .prepare('INSERT INTO tariffs (course_id, code, title, price, old_price, features, hw_review, access_days, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
            .run(id, t.code, t.title, t.price, t.old_price, JSON.stringify(t.features), t.hw_review ? 1 : 0, t.access_days, ti + 1).lastInsertRowid,
        ),
        code: t.code,
        price: t.price,
        review: t.hw_review,
        days: t.access_days,
      }))
    })

    /* ---------- промокоды ---------- */
    for (const p of PROMOS) {
      const exp = p.expires_in_days == null ? null : sql(new Date(now.getTime() + p.expires_in_days * 864e5)).slice(0, 10)
      db.prepare('INSERT INTO promos (code, kind, value, course_id, max_uses, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
        p.code,
        p.kind,
        p.value,
        p.course ? courseIds[p.course] : null,
        p.max_uses,
        exp,
        sql(ago(p.code === 'BLACKFRIDAY' ? 20 : 90)),
      )
    }

    /* ---------- вспомогательные вставки ---------- */
    let orderNo = 1040
    const insOrder = db.prepare(
      'INSERT INTO orders (id, no, user_id, course_id, tariff_id, base_price, discount, amount, promo_code, status, provider, provider_id, error, created_at, paid_at, refunded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    const order = (uid: number, slug: string, t: { id: number; price: number }, at: Date, status: string, promo: string | null = null) => {
      const id = crypto.randomUUID()
      const discount = promo === 'START10' ? Math.round(t.price * 0.1) : promo === 'FRIEND1500' ? 1500 : promo === 'PHOTO20' ? Math.round(t.price * 0.2) : promo === 'BLACKFRIDAY' ? Math.round(t.price * 0.3) : 0
      const paid = status === 'paid' || status === 'refunded'
      insOrder.run(
        id,
        ++orderNo,
        uid,
        courseIds[slug],
        t.id,
        t.price,
        discount,
        t.price - discount,
        promo,
        status,
        'demo',
        paid ? `demo_${crypto.randomBytes(6).toString('hex')}` : null,
        status === 'failed' ? 'Банк отклонил платёж: недостаточно средств' : null,
        sql(at),
        paid ? sql(new Date(at.getTime() + 2 * 60000)) : null,
        status === 'refunded' ? sql(new Date(at.getTime() + 5 * 864e5)) : null,
      )
      if (paid && promo) db.prepare('UPDATE promos SET used = used + 1 WHERE code = ?').run(promo)
      return id
    }
    const insEnroll = db.prepare('INSERT INTO enrollments (user_id, course_id, tariff_id, order_id, status, started_at, expires_at, completed_at, last_activity_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    const insProg = db.prepare('INSERT OR REPLACE INTO progress (user_id, lesson_id, video_pos, video_pct, completed_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
    const insHw = db.prepare('INSERT INTO homeworks (user_id, lesson_id, course_id, status, attempts, curator_id, created_at, updated_at, reviewed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    const insMsg = db.prepare('INSERT INTO hw_messages (homework_id, user_id, body, files, verdict, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    const insQuiz = db.prepare('INSERT INTO quiz_attempts (user_id, lesson_id, score, passed, answers, result, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    const insCert = db.prepare('INSERT INTO certificates (code, user_id, course_id, name, issued_at) VALUES (?, ?, ?, ?, ?)')
    const insReview = db.prepare('INSERT OR IGNORE INTO reviews (user_id, course_id, rating, text, created_at) VALUES (?, ?, ?, ?, ?)')
    const insNote = db.prepare('INSERT INTO notifications (user_id, kind, title, body, url, channels, read_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')

    // демо-фото для заданий: копируем в uploads, если есть в assets/demo-hw
    const DATA = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR || path.join(process.cwd(), 'data'))
    const demoDir = path.join(process.cwd(), 'assets', 'demo-hw')
    const demoFiles = fs.existsSync(demoDir) ? fs.readdirSync(demoDir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort() : []
    const demoUpload = (uid: number, name: string, at: Date): string | null => {
      if (process.env.VITEST || !fs.existsSync(path.join(demoDir, name))) return null
      const id = crypto.randomBytes(12).toString('hex')
      const rel = path.join(id.slice(0, 2), `${id}${path.extname(name)}`)
      fs.mkdirSync(path.join(DATA, 'uploads', id.slice(0, 2)), { recursive: true })
      fs.copyFileSync(path.join(demoDir, name), path.join(DATA, 'uploads', rel))
      db.prepare('INSERT INTO uploads (id, user_id, name, mime, size, path, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
        id,
        uid,
        `IMG_${4000 + Math.floor(r() * 5000)}${path.extname(name)}`,
        name.endsWith('.png') ? 'image/png' : 'image/jpeg',
        fs.statSync(path.join(demoDir, name)).size,
        rel,
        sql(at),
      )
      return id
    }

    const certCode = () => {
      const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
      const p = () => Array.from({ length: 4 }, () => A[Math.floor(r() * A.length)]).join('')
      return `ST-${p()}-${p()}`
    }

    /** Прогресс ученика по курсу: первые n уроков, задания и тесты по пути. */
    const simulate = (uid: number, name: string, slug: string, tariff: { review: boolean }, start: Date, n: number, opts: { pendingLast?: boolean } = {}) => {
      const lessons = lessonsBy[slug]!
      const cid = courseIds[slug]!
      const span = Math.max(1, (now.getTime() - start.getTime()) / 864e5)
      let last = start
      for (let i = 0; i < n && i < lessons.length; i++) {
        const l = lessons[i]!
        const at = new Date(start.getTime() + ((i + 1) / (lessons.length + 1)) * span * 0.9 * 864e5)
        last = at
        if (l.quiz) {
          const fail = r() < 0.3
          if (fail) insQuiz.run(uid, l.id, 50, 0, '{}', JSON.stringify({ score: 50, passed: false, correct: 1, total: 2, perQuestion: {} }), sql(new Date(at.getTime() - 3600e3)))
          insQuiz.run(uid, l.id, 100, 1, '{}', JSON.stringify({ score: 100, passed: true, correct: 2, total: 2, perQuestion: {} }), sql(at))
        }
        let completed: string | null = sql(at)
        if (l.hw && tariff.review) {
          const isPending = opts.pendingLast && i === n - 1
          const revision = !isPending && r() < 0.25
          const sub = new Date(at.getTime() - 26 * 3600e3)
          const status = isPending ? 'submitted' : 'accepted'
          const hwId = Number(insHw.run(uid, l.id, cid, status, revision ? 2 : 1, isPending ? null : curatorId, sql(sub), sql(isPending ? at : at), isPending ? null : sql(at)).lastInsertRowid)
          const file = slug === 'mobile-photo' && demoFiles.length ? demoUpload(uid, pick(demoFiles), sub) : null
          insMsg.run(hwId, uid, pick(HW_ANSWERS), JSON.stringify(file ? [file] : []), null, sql(sub))
          if (revision) {
            insMsg.run(hwId, curatorId, pick(CURATOR_FIX), '[]', 'revision', sql(new Date(sub.getTime() + 8 * 3600e3)))
            insMsg.run(hwId, uid, 'Исправил замечания, посмотрите, пожалуйста.', '[]', null, sql(new Date(sub.getTime() + 20 * 3600e3)))
          }
          if (!isPending) insMsg.run(hwId, curatorId, pick(CURATOR_OK), '[]', 'accepted', sql(at))
          if (isPending && l.stop) completed = null
        }
        insProg.run(uid, l.id, 0, 100, completed, sql(at))
      }
      const done = n >= lessons.length
      return { last, done, name, cid }
    }

    /* ---------- демо-ученик Алексей ---------- */
    {
      const T = tariffsBy
      // Excel: пройден целиком, сертификат и отзыв
      const exStart = ago(70)
      const exOrder = order(studentId, 'excel-pro', T['excel-pro']![1]!, exStart, 'paid', 'START10')
      const ex = simulate(studentId, 'Алексей Смирнов', 'excel-pro', T['excel-pro']![1]!, exStart, 99)
      insEnroll.run(studentId, courseIds['excel-pro'], T['excel-pro']![1]!.id, exOrder, 'active', sql(exStart), null, sql(ex.last), sql(ex.last))
      insCert.run('ST-DEMO-2026', studentId, courseIds['excel-pro'], 'Алексей Смирнов', sql(ex.last))
      insReview.run(studentId, courseIds['excel-pro'], 5, 'Сводные таблицы и Power Query сэкономили мне полдня каждую неделю. Еженедельный отчёт для руководителя теперь обновляется одной кнопкой, а не собирается вручную из пяти файлов.', sql(ex.last))
      // Фото: уроки 1–5, стоп-урок 6 на доработке
      const phStart = ago(21)
      const phOrder = order(studentId, 'mobile-photo', T['mobile-photo']![1]!, phStart, 'paid', 'PHOTO20')
      const ph = simulate(studentId, 'Алексей Смирнов', 'mobile-photo', T['mobile-photo']![1]!, phStart, 5)
      insEnroll.run(studentId, courseIds['mobile-photo'], T['mobile-photo']![1]!.id, phOrder, 'active', sql(phStart), null, null, sql(ph.last))
      const l6 = lessonsBy['mobile-photo']![5]!
      const s1 = ago(3, 4)
      const hw6 = Number(insHw.run(studentId, l6.id, courseIds['mobile-photo'], 'revision', 1, curatorId, sql(s1), sql(ago(2)), sql(ago(2))).lastInsertRowid)
      const f1 = demoUpload(studentId, demoFiles[0] ?? 'x.jpg', s1)
      insMsg.run(hw6, studentId, 'Снимал жену у окна в гостиной, камера 2×, окно слева. Сделал серию, выбрал лучший кадр.', JSON.stringify(f1 ? [f1] : []), null, sql(s1))
      insMsg.run(hw6, curatorId, 'Хорошая работа со светом: окно слева даёт мягкий объём. Но фокус ушёл на волосы, глаза получились нерезкими. Зафиксируйте фокус долгим нажатием на ближний глаз и пришлите ещё один кадр.', '[]', 'revision', sql(ago(2)))
      // Figma: самостоятельный тариф, по расписанию, пройден первый урок
      const fgStart = ago(5)
      const fgOrder = order(studentId, 'figma-start', T['figma-start']![0]!, fgStart, 'paid')
      simulate(studentId, 'Алексей Смирнов', 'figma-start', T['figma-start']![0]!, fgStart, 1)
      insEnroll.run(studentId, courseIds['figma-start'], T['figma-start']![0]!.id, fgOrder, 'active', sql(fgStart), sql(new Date(fgStart.getTime() + 365 * 864e5)), null, sql(ago(1)))
      // недавняя активность: просмотры видео в последние дни, чтобы в кабинете была живая серия
      const fg = lessonsBy['figma-start']!
      const exL = lessonsBy['excel-pro']!
      insProg.run(studentId, fg[1]!.id, 312, 46, null, sql(ago(1)))
      insProg.run(studentId, l6.id, 540, 100, null, sql(ago(0.04)))
      const touch = db.prepare('UPDATE progress SET updated_at = ? WHERE user_id = ? AND lesson_id = ?')
      touch.run(sql(ago(2)), studentId, exL[6]!.id)
      touch.run(sql(ago(4)), studentId, exL[3]!.id)
      const notes: [string, string, string, string, number][] = [
        ['review', 'Задание на доработку: «Портрет на телефон»', 'Хорошая работа со светом, но фокус ушёл на волосы. Пришлите ещё один кадр.', `/learn/mobile-photo/${l6.id}#homework`, 2],
        ['lesson', 'Открыт новый урок: «Типографика и цвет в интерфейсе»', 'Курс «Figma с нуля». Удачи!', `/learn/figma-start/${lessonsBy['figma-start']![2]!.id}`, 2],
        ['order', 'Оплата прошла: «Figma с нуля»', 'Тариф «Самостоятельно». Доступ к курсу открыт.', '/learn/figma-start', 5],
        ['certificate', 'Курс «Excel для работы» пройден!', 'Сертификат готов: его можно скачать в PDF.', '/cert/ST-DEMO-2026', 12],
      ]
      for (const [kind, title, body, url, d] of notes) insNote.run(studentId, kind, title, body, url, '["inapp"]', d > 3 ? sql(ago(d - 1)) : null, sql(ago(d)))
    }

    /* ---------- остальные ученики ---------- */
    const slugs = COURSES.map((c) => c.slug)
    const weights = [0.28, 0.22, 0.24, 0.16, 0.1]
    const pickCourse = () => {
      let x = r()
      for (let i = 0; i < slugs.length; i++) if ((x -= weights[i]!) <= 0) return slugs[i]!
      return slugs[0]!
    }
    const used = new Set<string>()
    let pendingLeft = 9
    for (let i = 0; i < 148; i++) {
      const female = r() < 0.58
      const first = pick(female ? FIRST_F : FIRST_M)
      const lastM = pick(LAST)
      const last = female ? (lastM.endsWith('ий') ? lastM.slice(0, -2) + 'ая' : lastM + 'а') : lastM
      const name = `${first} ${last}`
      let email = ''
      do {
        const tr = (s: string) => s.toLowerCase().split('').map((c) => TRANSLIT[c] ?? c).join('')
        email = `${tr(first)}.${tr(last)}${r() < 0.5 ? Math.floor(r() * 99) : ''}@${pick(MAIL_DOMAINS)}`
      } while (used.has(email))
      used.add(email)
      const reg = ago(Math.pow(r(), 1.3) * 120, 24)
      const seen = new Date(Math.min(now.getTime(), reg.getTime() + r() * (now.getTime() - reg.getTime())))
      const uid = Number(insUser.run(email, name, demoHash, 'student', sql(reg), sql(seen), null).lastInsertRowid)

      // ~22% только зарегистрировались
      if (r() < 0.14) continue
      const nCourses = r() < 0.28 ? 2 : 1
      const mine = new Set<string>()
      for (let k = 0; k < nCourses; k++) {
        const slug = pickCourse()
        if (mine.has(slug)) continue
        mine.add(slug)
        const ts = tariffsBy[slug]!
        const t = r() < 0.5 ? ts[0]! : r() < 0.8 ? ts[1]! : ts[ts.length - 1]!
        const at = new Date(reg.getTime() + r() * Math.min(10, (now.getTime() - reg.getTime()) / 864e5) * 864e5)
        const promo = r() < 0.25 ? pick(['START10', 'START10', 'FRIEND1500', slug === 'mobile-photo' ? 'PHOTO20' : 'START10']) : null
        const roll = r()
        if (roll < 0.07) {
          order(uid, slug, t, at, 'failed')
          continue
        }
        if (roll < 0.1) {
          order(uid, slug, t, at, 'pending')
          continue
        }
        const refunded = roll < 0.13
        const oid = order(uid, slug, t, at, refunded ? 'refunded' : 'paid', promo)
        if (refunded) continue
        const lessons = lessonsBy[slug]!
        const days = (now.getTime() - at.getTime()) / 864e5
        // чем раньше купил, тем дальше прошёл; часть бросает
        let frac = Math.min(1, (days / (COURSES.find((c) => c.slug === slug)!.weeks * 7 * 1.6)) * (0.35 + r() * 0.75))
        if (r() < 0.35) frac *= r() * 0.6
        let n = Math.round(frac * lessons.length)
        // в курсе по расписанию нельзя опередить расписание
        if (COURSES.find((c) => c.slug === slug)!.mode === 'drip') n = Math.min(n, lessons.filter((l) => l.day <= days).length)
        // стоп-урок без принятого задания останавливает
        const stopIdx = lessons.findIndex((l) => l.stop)
        let wantPending = false
        if (t.review && pendingLeft > 0 && n > 1 && n < lessons.length && days < 45) {
          let h = n - 1
          while (h >= 0 && !lessons[h]!.hw) h--
          if (h >= 0) {
            n = h + 1
            wantPending = true
            pendingLeft--
          }
        }
        const s = simulate(uid, name, slug, t, at, n, { pendingLast: !!wantPending })
        void stopIdx
        const exp = t.days ? sql(new Date(at.getTime() + t.days * 864e5)) : null
        insEnroll.run(uid, courseIds[slug], t.id, oid, 'active', sql(at), exp, s.done ? sql(s.last) : null, n ? sql(s.last) : null)
        if (s.done) insCert.run(certCode(), uid, courseIds[slug], name, sql(s.last))
        if (n / lessons.length >= 0.4 && r() < 0.45) {
          const rating = r() < 0.75 ? 5 : r() < 0.85 ? 4 : 3
          insReview.run(uid, courseIds[slug], rating, pick(REVIEWS[slug]!), sql(new Date(s.last.getTime() + 864e5)))
        }
      }
    }

    /* ---------- v2: заметки, вопросы к урокам, отзывы на модерации, рассылки ---------- */
    {
      const L = (slug: string, i: number) => lessonsBy[slug]![i]!.id
      const insN = db.prepare('INSERT INTO notes (user_id, lesson_id, body, video_pos, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      const myNotes: [string, number, string, number | null, number][] = [
        ['mobile-photo', 0, 'Протирать объектив перед съёмкой: половина «мыльных» кадров из-за пальцев на стекле.', 6, 20],
        ['mobile-photo', 0, 'Основная камера почти всегда лучше, чем 0,5×. Если есть место, лучше отойти на шаг.', 18, 20],
        ['mobile-photo', 1, 'Мягкий свет: окно сбоку от модели, а не у неё за спиной.', 9, 17],
        ['mobile-photo', 1, 'Золотой час: примерно за час до заката, тени длинные и тёплые.', null, 17],
        ['mobile-photo', 2, 'Долгое нажатие фиксирует фокус и экспозицию, потом ползунком «солнце» чуть убавить яркость.', null, 13],
        ['mobile-photo', 3, 'Ночью: упор для телефона и таймер 3 секунды, экран не трогать.', 12, 9],
        ['mobile-photo', 4, 'Включить сетку в настройках камеры. Горизонт по нижней линии, а не по центру.', null, 6],
        ['mobile-photo', 5, 'Фокус на ближний глаз. Камера 2× вместо портретного режима: лицо не искажается.', null, 3],
        ['excel-pro', 3, 'ПРОСМОТРX вместо ВПР: ищет влево и не ломается, если вставить новый столбец.', 8, 58],
        ['excel-pro', 3, 'Для старых версий: ИНДЕКС + ПОИСКПОЗ, работает так же.', 19, 58],
        ['excel-pro', 5, 'Обновить сводную: правой кнопкой, «Обновить». Или Alt + F5.', null, 50],
        ['excel-pro', 7, '«Из папки» собирает отчёты всех филиалов в одну таблицу. Новые файлы подтягиваются кнопкой «Обновить».', null, 44],
        ['figma-start', 0, 'Фрейм это не группа: у фрейма свои размеры, заливка и обрезка содержимого.', 7, 4],
      ]
      for (const [slug, i, body, pos, d] of myNotes) insN.run(studentId, L(slug, i), body, pos, sql(ago(d, 6)), sql(ago(d, 6)))

      const others = (slug: string) => (db.prepare('SELECT user_id FROM enrollments WHERE course_id = ? AND user_id <> ? ORDER BY user_id').all(courseIds[slug], studentId) as { user_id: number }[]).map((x) => x.user_id)
      const insQ = db.prepare('INSERT INTO questions (lesson_id, user_id, body, answer, answered_by, answered_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      const qs: [string, number, number | 'me', string, string | null, number, number][] = [
        ['mobile-photo', 1, 0, 'А если окно выходит на солнечную сторону и свет получается слишком жёстким?', 'Повесьте тонкий белый тюль или лист кальки: получится огромный софтбокс. Или отступите на шаг вглубь комнаты, в тень от стены: свет станет мягче.', 15, 14],
        ['mobile-photo', 0, 1, 'Есть ли смысл снимать в RAW на iPhone 12?', 'Есть, если планируете обработку в Lightroom: в RAW больше запас в светах и тенях. Для сторис и быстрых постов хватит обычного HEIC.', 19, 18.6],
        ['mobile-photo', 3, 'me', 'Почему ночью снимки шумят, даже в ночном режиме?', 'Ночной режим склеивает несколько кадров: держите телефон неподвижно все 2–3 секунды отсчёта и не включайте зум. На камерах 2× и 3× шума больше, ночью снимайте на основную.', 8, 7.7],
        ['mobile-photo', 5, 'me', 'Можно сдать задание, если снимал при лампе? Окна в комнате нет.', null, 0.2, 0],
        ['excel-pro', 3, 0, 'ПРОСМОТРX нет в моём Excel 2016. Что делать?', 'В 2016 используйте связку ИНДЕКС + ПОИСКПОЗ из второй половины урока: она работает так же. ПРОСМОТРX есть в Excel 2021 и Microsoft 365.', 30, 29.8],
        ['excel-pro', 5, 1, 'Сводная не видит строки, которые я добавил вниз таблицы. Почему?', null, 1.1, 0],
        ['figma-start', 0, 0, 'Хватит бесплатного тарифа Figma для курса?', null, 0.15, 0],
        ['ai-for-work', 1, 0, 'Промпт лучше писать на русском или на английском?', 'Современные модели хорошо понимают русский, пишите на нём. Английский может дать чуть точнее результат в узких темах, но разница небольшая. Важнее структура: роль, задача, формат ответа.', 6, 5.6],
      ]
      for (const [slug, i, who, body, answer, d, ad] of qs) {
        const pool = others(slug)
        const uid = who === 'me' ? studentId : pool[who % Math.max(1, pool.length)]
        if (!uid) continue
        insQ.run(L(slug, i), uid, body, answer, answer ? curatorId : null, answer ? sql(ago(ad)) : null, sql(ago(d)))
      }

      // отзывы: три ждут модерации, один скрыт как спам, на отзыв демо-ученика ответила школа
      const noReview = (slug: string) =>
        db.prepare('SELECT e.user_id FROM enrollments e WHERE e.course_id = ? AND e.user_id <> ? AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.user_id = e.user_id AND r.course_id = e.course_id) ORDER BY e.user_id DESC LIMIT 2').all(courseIds[slug], studentId) as { user_id: number }[]
      const insR = db.prepare('INSERT OR IGNORE INTO reviews (user_id, course_id, rating, text, published, moderated_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      const pend: [string, number, string, 0 | 1, number][] = [
        ['mobile-photo', 5, 'Не думал, что телефоном можно так снимать. Урок про свет пересмотрел три раза, теперь все семейные фото делаю у окна. Куратор отвечает быстро и по делу.', 0, 0.3],
        ['figma-start', 4, 'Хороший темп и понятные задания. Хотелось бы больше примеров с auto layout на реальных экранах, в остальном всё отлично.', 0, 1.2],
        ['excel-pro', 3, 'Материал полезный, но уроки про Power Query для меня шли слишком быстро. Пришлось пересматривать на скорости 0,75.', 0, 2],
      ]
      for (const [slug, rating, text, , d] of pend) {
        const u = noReview(slug)[0]
        if (u) insR.run(u.user_id, courseIds[slug], rating, text, 0, null, sql(ago(d)))
      }
      const spam = noReview('ai-for-work')[0]
      if (spam) insR.run(spam.user_id, courseIds['ai-for-work'], 5, 'Отличный курс!!! Продвижение аккаунтов и живые подписчики недорого, пишите в личку.', 0, sql(ago(3)), sql(ago(3.2)))
      db.prepare('UPDATE reviews SET reply = ? WHERE user_id = ? AND course_id = ?').run(
        'Алексей, спасибо! Отчёт одной кнопкой вместо пяти файлов: ради таких историй мы и делали курс. Ждём вас на «Нейросетях для работы».',
        studentId,
        courseIds['excel-pro'],
      )

      // история рассылок
      const insB = db.prepare('INSERT INTO broadcasts (title, body, url, course_id, segment, channels, recipients, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      const cnt = (slug: string | null) =>
        (db.prepare(`SELECT COUNT(DISTINCT user_id) n FROM enrollments WHERE status = 'active' ${slug ? 'AND course_id = ?' : ''}`).get(...(slug ? [courseIds[slug]] : [])) as { n: number }).n
      insB.run('Прямой эфир по портретам в четверг в 19:00', 'Разберём ваши домашние задания по портретам и ответим на вопросы. Ссылка придёт за час до начала.', '/learn/mobile-photo', courseIds['mobile-photo'], 'active', '["inapp","tg"]', cnt('mobile-photo'), adminId, sql(ago(4, 2)))
      insB.run('Скидка 1500 ₽ на второй курс до конца месяца', 'Для учеников школы: промокод FRIEND1500 на любой курс. Действует до 31 числа.', '/courses', null, 'active', '["inapp","tg","email"]', cnt(null), adminId, sql(ago(16, 3)))
      insNote.run(studentId, 'broadcast', 'Прямой эфир по портретам в четверг в 19:00', 'Разберём ваши домашние задания по портретам и ответим на вопросы. Ссылка придёт за час до начала.', '/learn/mobile-photo', '["inapp"]', null, sql(ago(4, 2)))
    }

    // номера заказов по порядку создания, как в настоящей школе
    const all = db.prepare('SELECT id FROM orders ORDER BY created_at, rowid').all() as { id: string }[]
    db.prepare('UPDATE orders SET no = no + 1000000').run()
    const setNo = db.prepare('UPDATE orders SET no = ? WHERE id = ?')
    all.forEach((o, i) => setNo.run(1041 + i, o.id))
  })
  run()
}

/**
 * Чистый запуск для реальной школы (SEED=0): без демо-курсов и учеников.
 * Создаёт базовые настройки и первого администратора из ADMIN_EMAIL / ADMIN_PASSWORD.
 * Идемпотентно: ничего не делает, если пользователи уже есть.
 */
export function bootstrapClean(db: Database.Database) {
  const users = (db.prepare('SELECT COUNT(*) n FROM users').get() as { n: number }).n
  if (users > 0) return
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD || ''
  if (!email || password.length < 8) {
    console.warn('[stupeni] SEED=0: задайте ADMIN_EMAIL и ADMIN_PASSWORD (от 8 символов), чтобы создать первого администратора')
    return
  }
  db.transaction(() => {
    const setS = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)')
    for (const [k, v] of Object.entries({ school_name: 'Онлайн-школа', school_email: email, hw_sla_hours: '24', cert_signer: 'Администратор', cert_signer_title: 'Директор онлайн-школы' })) setS.run(k, v)
    db.prepare('INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, ?)').run(email, 'Администратор', hashPassword(password), 'admin')
  })()
  console.log(`[stupeni] создан администратор ${email}`)
}
