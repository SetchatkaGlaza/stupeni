// Форматирование для интерфейса: деньги, даты, склонения, справочники курсов.

const NBSP = '\u00a0'

/** Группировка разрядов вручную: Intl для ru-RU не разделяет четырёхзначные числа (1190 вместо 1 190). */
export function num(n: number): string {
  const s = Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NBSP)
  return n < 0 ? `−${s}` : s
}
export const rub = (n: number) => `${num(n)}${NBSP}₽`

/** pl(5, 'урок', 'урока', 'уроков') → «5 уроков» */
export function pl(n: number, one: string, few: string, many: string, withNum = true): string {
  const a = Math.abs(n) % 100
  const b = a % 10
  const w = a > 10 && a < 20 ? many : b > 1 && b < 5 ? few : b === 1 ? one : many
  return withNum ? `${num(n)}${NBSP}${w}` : w
}

/** SQLite хранит время в UTC как «YYYY-MM-DD HH:MM:SS». */
export function toDate(s: string | Date | null | undefined): Date | null {
  if (!s) return null
  if (s instanceof Date) return s
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s.replace(' ', 'T') + 'Z')
}
export const sqlNow = (d = new Date()) => d.toISOString().slice(0, 19).replace('T', ' ')
export const addDays = (d: Date, days: number) => new Date(d.getTime() + days * 864e5)

const TZ = process.env.SCHOOL_TZ || 'Europe/Moscow'

export function dateRu(s: string | Date | null | undefined, withTime = false): string {
  const d = toDate(s)
  if (!d) return '—'
  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ }
  if (withTime) Object.assign(opts, { hour: '2-digit', minute: '2-digit' })
  return d.toLocaleString('ru-RU', opts).replace(' г.', '')
}
export function dateShort(s: string | Date | null | undefined): string {
  const d = toDate(s)
  return d ? d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: TZ }).replace('.', '') : '—'
}

/** «5 минут назад», «вчера», «3 дня назад», дальше дата. */
export function ago(s: string | Date | null | undefined, now = Date.now()): string {
  const d = toDate(s)
  if (!d) return '—'
  const sec = Math.round((now - d.getTime()) / 1000)
  if (sec < 0) return 'только что'
  if (sec < 60) return 'только что'
  const min = Math.floor(sec / 60)
  if (min < 60) return `${pl(min, 'минуту', 'минуты', 'минут')} назад`
  const h = Math.floor(min / 60)
  if (h < 24) return `${pl(h, 'час', 'часа', 'часов')} назад`
  const days = Math.floor(h / 24)
  if (days === 1) return 'вчера'
  if (days < 7) return `${pl(days, 'день', 'дня', 'дней')} назад`
  return dateRu(d)
}

/** Через сколько: «через 2 дня», «завтра», «сегодня». */
export function inDays(s: string | Date | null | undefined, now = Date.now()): string {
  const d = toDate(s)
  if (!d) return '—'
  const days = Math.ceil((d.getTime() - now) / 864e5)
  if (days <= 0) return 'сегодня'
  if (days === 1) return 'завтра'
  return `через ${pl(days, 'день', 'дня', 'дней')}`
}

export const minutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} ч ${m % 60 ? `${m % 60} мин` : ''}`.trim() : `${m} мин`)

export const LEVELS: Record<string, string> = { beginner: 'С нуля', middle: 'Для практиков', advanced: 'Продвинутый' }
export const CATEGORIES: Record<string, string> = {
  design: 'Дизайн',
  photo: 'Фото и видео',
  office: 'Офис и данные',
  ai: 'Нейросети',
  languages: 'Языки',
}
export const MODES: Record<string, string> = {
  open: 'Все уроки сразу',
  sequential: 'По порядку',
  drip: 'По расписанию',
}
export const ORDER_STATUS: Record<string, string> = {
  pending: 'Ожидает оплаты',
  paid: 'Оплачен',
  failed: 'Не прошёл',
  refunded: 'Возврат',
  canceled: 'Отменён',
}
export const HW_STATUS: Record<string, string> = { submitted: 'На проверке', revision: 'На доработке', accepted: 'Принято' }

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)

export function slugify(s: string): string {
  const map: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' }
  return s
    .toLowerCase()
    .split('')
    .map((c) => map[c] ?? c)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}
