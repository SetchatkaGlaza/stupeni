import type { Metadata } from 'next'
import Link from 'next/link'
import { CATEGORY_ICON, Icon } from '@/components/icons'
import { CourseCard, Empty } from '@/components/ui'
import { CATEGORIES, pl } from '@/lib/format'
import { catalog } from '@/lib/school'

export const metadata: Metadata = { title: 'Курсы', description: 'Каталог онлайн-курсов школы «Ступени»: фотография, дизайн, Excel, нейросети, английский.' }

export default async function Courses({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const { cat } = await searchParams
  const all = catalog()
  const list = cat ? all.filter((c) => c.category === cat) : all
  const cats = Object.keys(CATEGORIES).filter((k) => all.some((c) => c.category === k))
  return (
    <section className="section-sm">
      <div className="wrap">
        <div className="section-head" style={{ marginBottom: 24 }}>
          <div>
            <span className="eyebrow">Каталог</span>
            <h1 style={{ fontSize: 'clamp(30px, 4vw, 44px)' }}>Все курсы</h1>
            <p>
              {pl(all.length, 'курс', 'курса', 'курсов')}. В каждом бесплатно открыты первые уроки, а задания можно сдавать на проверку куратору.
            </p>
          </div>
        </div>
        <nav className="row wrap-row" style={{ gap: 8, marginBottom: 28 }} aria-label="Категории">
          <Link href="/courses" className={`chip${!cat ? ' on' : ''}`} aria-current={!cat ? 'true' : undefined}>
            Все <span className="count">{all.length}</span>
          </Link>
          {cats.map((k) => (
            <Link key={k} href={`/courses?cat=${k}`} className={`chip${cat === k ? ' on' : ''}`} aria-current={cat === k ? 'true' : undefined}>
              <Icon name={CATEGORY_ICON[k] ?? 'book'} className="ico-sm" /> {CATEGORIES[k]} <span className="count">{all.filter((c) => c.category === k).length}</span>
            </Link>
          ))}
        </nav>
        {list.length ? (
          <div className="course-grid">
            {list.map((c, i) => (
              <CourseCard key={c.id} c={c} priority={i < 3} />
            ))}
          </div>
        ) : (
          <Empty icon="search" title="В этой категории пока нет курсов" action={<Link href="/courses" className="btn btn-ghost">Показать все</Link>} />
        )}
      </div>
    </section>
  )
}
