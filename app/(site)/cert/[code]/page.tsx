import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CertView } from '@/components/CertView'
import { CopyButton } from '@/components/client'
import { Icon } from '@/components/icons'
import { setting } from '@/lib/db'
import { dateRu } from '@/lib/format'
import { certSigner, certificateByCode } from '@/lib/school'
import { currentUser, siteUrl } from '@/lib/session'

type P = { params: Promise<{ code: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = certificateByCode(decodeURIComponent((await params).code).toUpperCase())
  return c ? { title: `Сертификат ${c.code}`, description: `${c.name} прошёл(а) курс «${c.course_title}»`, robots: { index: false } } : { title: 'Сертификат не найден' }
}

export default async function CertPage({ params }: P) {
  const code = decodeURIComponent((await params).code).toUpperCase()
  const c = certificateByCode(code)
  // 404 с собственной страницей (not-found.tsx рядом): поисковики и проверяющие видят честный статус
  if (!c) notFound()
  const me = await currentUser()
  const own = me?.id === c.user_id
  const url = `${await siteUrl()}/cert/${c.code}`
  return (
    <section className="cert-page">
      <div className="wrap" style={{ maxWidth: 980 }}>
        <div className="alert alert-ok" style={{ marginBottom: 24 }}>
          <Icon name="checkCircle" />
          <span>
            <b>Сертификат подлинный.</b> Выдан {dateRu(c.issued_at)} ученику {c.name} за прохождение курса «{c.course_title}».
          </span>
        </div>
        <CertView c={c} signer={certSigner()} school={setting('school_name', 'Ступени')} />
        <div className="row wrap-row mt-24" style={{ justifyContent: 'center' }}>
          <a href={`/cert/${c.code}/pdf`} className="btn btn-accent btn-lg">
            <Icon name="download" className="ico-sm" /> Скачать PDF
          </a>
          <CopyButton text={url} label="Ссылка для резюме" className="btn btn-ghost btn-lg" />
          <Link href={`/courses/${c.slug}`} className="btn btn-ghost btn-lg">
            О курсе
          </Link>
        </div>
        {own && (
          <p className="center muted small mt-16">
            Это ваш сертификат. Все сертификаты собраны в <Link href="/learn/certificates" style={{ textDecoration: 'underline' }}>личном кабинете</Link>.
          </p>
        )}
      </div>
    </section>
  )
}
