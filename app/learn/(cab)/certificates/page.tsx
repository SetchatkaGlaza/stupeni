import type { Metadata } from 'next'
import Link from 'next/link'
import { CertView } from '@/components/CertView'
import { ConfettiOnMount } from '@/components/celebrate'
import { CopyButton } from '@/components/client'
import { Icon } from '@/components/icons'
import { Empty, PageHead } from '@/components/ui'
import { setting } from '@/lib/db'
import { certSigner, myCertificates } from '@/lib/school'
import { requireUser, siteUrl } from '@/lib/session'

export const metadata: Metadata = { title: 'Сертификаты' }

export default async function MyCerts({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const u = await requireUser('/learn/certificates')
  const fresh = (await searchParams).new
  const certs = myCertificates(u.id)
  const signer = certSigner()
  const base = await siteUrl()
  const school = setting('school_name', 'Ступени')
  return (
    <div className="stack-lg">
      <PageHead title="Сертификаты" sub="Именные сертификаты с QR-кодом. Ссылку на страницу проверки можно добавить в резюме или профиль на hh.ru." />
      {fresh && certs.some((c) => c.code === fresh) && (
        <div className="alert alert-ok">
          <ConfettiOnMount big />
          <Icon name="award" />
          <span>
            <b>Поздравляем, курс пройден!</b> Сертификат готов. Будем рады вашему отзыву на странице курса.
          </span>
        </div>
      )}
      {certs.length ? (
        <div className="stack-lg">
          {certs.map((c, i) => (
            <section key={c.id} className="card stack" style={{ padding: 'clamp(14px, 3vw, 28px)' }}>
              <div style={{ maxWidth: 760 }}>
                <CertView c={c} signer={signer} school={school} />
              </div>
              <div className="row wrap-row">
                <a href={`/cert/${c.code}/pdf`} className="btn btn-accent">
                  <Icon name="download" className="ico-sm" /> Скачать PDF
                </a>
                <Link href={`/cert/${c.code}`} className="btn btn-ghost" prefetch={i === 0}>
                  <Icon name="external" className="ico-sm" /> Страница проверки
                </Link>
                <CopyButton text={`${base}/cert/${c.code}`} label="Копировать ссылку" className="btn btn-ghost" />
                <Link href={`/learn/${c.slug}#review`} className="btn btn-link">
                  Оставить отзыв
                </Link>
              </div>
            </section>
          ))}
        </div>
      ) : (
        <Empty icon="award" title="Сертификатов пока нет" action={<Link href="/learn" className="btn btn-accent">Продолжить обучение</Link>}>
          Сертификат выдаётся автоматически, когда пройдены все уроки курса.
        </Empty>
      )}
    </div>
  )
}
