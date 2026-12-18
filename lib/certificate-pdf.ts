// PDF сертификата: A4 альбомная, шрифт Onest (кириллица и ₽), QR-код со ссылкой на проверку подлинности.
import fs from 'node:fs'
import path from 'node:path'
import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb, type PDFFont } from 'pdf-lib'
import QRCode from 'qrcode'
import { pl } from './format'

export interface CertData {
  name: string
  course: string
  code: string
  date: string
  hours: number
  lessons: number
  signer: string
  signerTitle: string
  url: string
  color: string
  school: string
}

const FONTS = path.join(process.cwd(), 'assets', 'fonts')
const hex = (h: string) => {
  const n = parseInt(h.replace('#', '').padEnd(6, '0').slice(0, 6), 16)
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}
const INK = rgb(0.114, 0.106, 0.094)
const MUTED = rgb(0.45, 0.43, 0.4)

function fit(text: string, font: PDFFont, size: number, max: number): number {
  let s = size
  while (s > 12 && font.widthOfTextAtSize(text, s) > max) s -= 1
  return s
}
function wrap(text: string, font: PDFFont, size: number, max: number): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w
    if (font.widthOfTextAtSize(t, size) > max && cur) {
      lines.push(cur)
      cur = w
    } else cur = t
  }
  if (cur) lines.push(cur)
  return lines
}
export async function renderCertificate(d: CertData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  pdf.setTitle(`Сертификат ${d.code}`)
  pdf.setAuthor(d.school)
  pdf.setSubject(`Сертификат о прохождении курса «${d.course}»`)
  const regular = await pdf.embedFont(fs.readFileSync(path.join(FONTS, 'Onest-Regular.ttf')), { subset: true })
  const bold = await pdf.embedFont(fs.readFileSync(path.join(FONTS, 'Onest-Bold.ttf')), { subset: true })
  const W = 842
  const H = 595
  const page = pdf.addPage([W, H])
  const accent = hex(d.color)

  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(1, 0.996, 0.988) })
  // левая цветная полоса и ступеньки
  page.drawRectangle({ x: 0, y: 0, width: 210, height: H, color: accent })
  for (let i = 0; i < 4; i++) page.drawRectangle({ x: 36 + i * 26, y: 60 + i * 26, width: 140 - i * 26, height: 26, color: rgb(1, 1, 1), opacity: 0.16 + i * 0.08 })
  page.drawText(d.school.toUpperCase(), { x: 36, y: H - 64, size: 20, font: bold, color: rgb(1, 1, 1) })
  page.drawText('онлайн-школа', { x: 36, y: H - 84, size: 11, font: regular, color: rgb(1, 1, 1), opacity: 0.85 })

  const x0 = 250
  const w = W - x0 - 56
  page.drawText('СЕРТИФИКАТ', { x: x0, y: H - 92, size: 13, font: bold, color: accent })
  page.drawText('о прохождении онлайн-курса', { x: x0, y: H - 112, size: 12, font: regular, color: MUTED })
  page.drawText('Настоящим подтверждается, что', { x: x0, y: H - 172, size: 13, font: regular, color: MUTED })
  const ns = fit(d.name, bold, 40, w)
  page.drawText(d.name, { x: x0, y: H - 222, size: ns, font: bold, color: INK })
  page.drawRectangle({ x: x0, y: H - 238, width: 64, height: 3, color: accent })
  page.drawText('успешно прошёл(ла) курс', { x: x0, y: H - 272, size: 13, font: regular, color: MUTED })
  const cs = d.course.length > 40 ? 22 : 26
  wrap(`«${d.course}»`, bold, cs, w)
    .slice(0, 2)
    .forEach((line, i) => page.drawText(line, { x: x0, y: H - 308 - i * (cs + 6), size: cs, font: bold, color: INK }))
  page.drawText(`${pl(d.lessons, 'урок', 'урока', 'уроков')} · ${pl(d.hours, 'академический час', 'академических часа', 'академических часов')} · выдан ${d.date}`, { x: x0, y: H - 384, size: 12, font: regular, color: MUTED })

  // подпись
  page.drawLine({ start: { x: x0, y: 118 }, end: { x: x0 + 200, y: 118 }, thickness: 0.8, color: rgb(0.8, 0.78, 0.74) })
  page.drawText(d.signer, { x: x0, y: 100, size: 12, font: bold, color: INK })
  page.drawText(d.signerTitle, { x: x0, y: 84, size: 10, font: regular, color: MUTED })

  // QR и номер
  const verify = `${d.url}/cert/${d.code}`
  const png = await QRCode.toBuffer(verify, { margin: 0, width: 240, errorCorrectionLevel: 'M', color: { dark: '#1d1b18', light: '#fffefc' } })
  const qr = await pdf.embedPng(png)
  page.drawImage(qr, { x: W - 56 - 92, y: 76, width: 92, height: 92 })
  const codeText = `№ ${d.code}`
  page.drawText(codeText, { x: W - 56 - bold.widthOfTextAtSize(codeText, 11), y: 58, size: 11, font: bold, color: INK })
  const v = 'Проверка подлинности по QR-коду'
  page.drawText(v, { x: W - 56 - regular.widthOfTextAtSize(v, 9), y: 44, size: 9, font: regular, color: MUTED })
  return pdf.save()
}
