// Сертификат на странице (HTML-версия; PDF рендерится в lib/certificate-pdf.ts в том же стиле).
import { LogoMark } from './icons'
import { dateRu, pl } from '@/lib/format'
import type { CertRow } from '@/lib/school'

export function CertView({ c, signer, school = 'Ступени' }: { c: CertRow; signer: { name: string; title: string }; school?: string }) {
  return (
    <div className="cert" style={{ ['--cc' as string]: c.color }} aria-label={`Сертификат ${c.code}`}>
      <div className="c-top">
        <span className="logo" style={{ fontSize: 'clamp(14px, 2vw, 20px)' }}>
          <LogoMark className="logo-mark" />
          <span>{school}</span>
        </span>
        <span className="c-label">№ {c.code}</span>
      </div>
      <div className="c-main">
        <div className="c-label">Сертификат о прохождении курса</div>
        <div className="c-name">{c.name}</div>
        <div className="small muted" style={{ fontSize: 'clamp(11px, 1.5vw, 15px)' }}>
          успешно прошёл(а) онлайн-курс
        </div>
        <div className="c-course" style={{ marginTop: '1%' }}>
          «{c.course_title}»
        </div>
        <div className="muted" style={{ fontSize: 'clamp(10px, 1.3vw, 14px)', marginTop: '2%' }}>
          {pl(c.lessons, 'урок', 'урока', 'уроков')} · {pl(c.hours, 'академический час', 'академических часа', 'академических часов')}
        </div>
      </div>
      <div className="c-foot">
        <div>
          <b>{signer.name}</b>
          {signer.title}
        </div>
        <div style={{ textAlign: 'right' }}>
          <b>{dateRu(c.issued_at)}</b>
          дата выдачи
        </div>
      </div>
      <svg className="c-steps" viewBox="0 0 34 34" aria-hidden="true">
        <path d="M0 34h34v-8H0zM8 24h26v-8H8zM16 14h18V6H16z" fill="currentColor" />
      </svg>
    </div>
  )
}
