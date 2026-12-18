import type { Metadata } from 'next'
import { legalInfo, privacySections } from '@/lib/legal'

export const metadata: Metadata = { title: 'Политика конфиденциальности' }

export default function Privacy() {
  const l = legalInfo()
  return (
    <section className="section-sm">
      <div className="wrap doc">
        <span className="eyebrow">Документы</span>
        <h1 style={{ fontSize: 'clamp(28px, 4vw, 40px)' }}>Политика обработки персональных данных</h1>
        {l.updated && <p className="muted mt-16">Редакция от {l.updated}.</p>}
        {privacySections().map((s) => (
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
