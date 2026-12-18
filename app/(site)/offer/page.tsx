import type { Metadata } from 'next'
import { legalInfo, offerSections } from '@/lib/legal'

export const metadata: Metadata = { title: 'Договор оферты' }

export default function Offer() {
  const l = legalInfo()
  return (
    <section className="section-sm">
      <div className="wrap doc">
        <span className="eyebrow">Документы</span>
        <h1 style={{ fontSize: 'clamp(28px, 4vw, 40px)' }}>Публичная оферта на оказание образовательных услуг</h1>
        <p className="muted mt-16">
          {l.updated ? `Редакция от ${l.updated}. ` : ''}Адрес сайта: {l.site}
        </p>
        {offerSections().map((s) => (
          <div key={s.h}>
            <h2>{s.h}</h2>
            {s.p.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}
