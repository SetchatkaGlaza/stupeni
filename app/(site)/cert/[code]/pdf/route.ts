import { renderCertificate } from '@/lib/certificate-pdf'
import { setting } from '@/lib/db'
import { dateRu } from '@/lib/format'
import { certSigner, certificateByCode } from '@/lib/school'
import { siteUrl } from '@/lib/session'

export const runtime = 'nodejs'

export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const c = certificateByCode(decodeURIComponent((await params).code))
  if (!c) return new Response('Сертификат не найден', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } })
  const s = certSigner()
  const bytes = await renderCertificate({
    name: c.name,
    course: c.course_title,
    code: c.code,
    date: dateRu(c.issued_at),
    hours: c.hours,
    lessons: c.lessons,
    signer: s.name,
    signerTitle: s.title,
    url: `${await siteUrl()}/cert/${c.code}`,
    color: c.color,
    school: setting('school_name', 'Ступени'),
  })
  return new Response(Buffer.from(bytes), {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `inline; filename="certificate-${c.code}.pdf"`,
      'cache-control': 'private, max-age=600',
    },
  })
}
