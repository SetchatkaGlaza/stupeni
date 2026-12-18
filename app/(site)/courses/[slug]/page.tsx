import { setting } from '@/lib/db'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CourseNav, StickyBuy } from '@/components/course'
import { Icon } from '@/components/icons'
import { Avatar, Price, Stars } from '@/components/ui'
import { isStaff } from '@/lib/auth'
import { CATEGORIES, LEVELS, MODES, dateRu, minutes, num, pl, rub } from '@/lib/format'
import { authorById, authorStats, courseBySlug, courseCard, courseReviews, enrollment, program, ratingStats, tariffs } from '@/lib/school'
import { currentUser } from '@/lib/session'

type P = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = courseBySlug((await params).slug)
  if (!c) return {}
  return { title: c.title, description: c.subtitle, openGraph: { title: c.title, description: c.subtitle, images: c.cover ? [c.cover] : [] } }
}

const ACCESS = (d: number | null) => (d ? `Доступ ${d >= 365 ? pl(Math.round(d / 365), 'год', 'года', 'лет') : pl(Math.round(d / 30), 'месяц', 'месяца', 'месяцев')}` : 'Бессрочный доступ')

export default async function CoursePage({ params }: P) {
  const { slug } = await params
  const base = courseBySlug(slug)
  const user = await currentUser()
  if (!base || (!base.published && !isStaff(user))) notFound()
  const c = courseCard(base.id)!
  const mods = program(c.id)
  const plans = tariffs(c.id)
  const author = authorById(c.author_id)
  const reviews = courseReviews(c.id, 6)
  const enr = user ? enrollment(user.id, c.id) : null
  const enrolled = enr?.status === 'active'
  const firstFree = mods.flatMap((m) => m.lessons).find((l) => l.is_free)
  const featured = plans.length >= 2 ? plans[1]!.id : plans[0]?.id
  const info = c.info
  const lessonsAll = mods.flatMap((m) => m.lessons)
  const quizzes = lessonsAll.filter((l) => l.quiz).length
  const tasks = lessonsAll.filter((l) => l.hw_task).length
  const freeCount = lessonsAll.filter((l) => l.is_free).length
  const dist = ratingStats(c.id)
  const distMax = Math.max(1, ...dist)
  const aStats = author ? authorStats(author.id) : null
  const WHO_ICONS = ['rocket', 'pen', 'users', 'target']
  const nav = [
    info.outcomes.length > 0 && { id: 'outcomes', label: 'Чему научитесь' },
    { id: 'program', label: 'Программа' },
    author && { id: 'author', label: 'Автор' },
    plans.length > 0 && { id: 'tariffs', label: 'Тарифы' },
    reviews.length > 0 && { id: 'reviews', label: 'Отзывы' },
    info.faq.length > 0 && { id: 'faq', label: 'Вопросы' },
  ].filter(Boolean) as { id: string; label: string }[]

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: c.title,
    description: c.subtitle,
    provider: { '@type': 'Organization', name: setting('school_name', 'Ступени') },
    offers: plans.map((t) => ({ '@type': 'Offer', price: t.price, priceCurrency: 'RUB', category: t.title })),
    ...(c.rating ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: c.rating, reviewCount: c.reviews } } : {}),
  }

  return (
    <div className="cp" style={{ ['--c' as string]: c.color }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {!c.published && (
        <div className="wrap" style={{ paddingTop: 16 }}>
          <div className="alert alert-warn">
            <Icon name="eyeOff" /> Курс скрыт из каталога. Эту страницу видят только сотрудники.
          </div>
        </div>
      )}
      <section className="course-hero ch2">
        <div className="ch2-bg" aria-hidden />
        <div className="wrap course-hero-grid">
          <div className="ch2-copy">
            <nav className="crumbs" aria-label="Навигация">
              <Link href="/courses">Курсы</Link>
              <span className="sep">/</span>
              <Link href={`/courses?cat=${c.category}`}>{CATEGORIES[c.category] ?? c.category}</Link>
            </nav>
            <div className="row wrap-row" style={{ gap: 8, marginBottom: 18 }}>
              <span className="badge ch2-badge">
                <span className="color-dot" style={{ background: c.color }} /> {LEVELS[c.level] ?? c.level}
              </span>
              {c.rating ? (
                <a href="#reviews" className="badge ch2-badge">
                  <Icon name="star" className="ico-sm" style={{ color: '#f5a524' }} /> {String(c.rating).replace('.', ',')} · {pl(c.reviews, 'отзыв', 'отзыва', 'отзывов')}
                </a>
              ) : null}
              {c.students > 0 && <span className="badge ch2-badge">{pl(c.students, 'ученик', 'ученика', 'учеников')}</span>}
            </div>
            <h1>{c.title}</h1>
            <p className="lead">{c.subtitle}</p>
            <div className="row wrap-row">
              {enrolled ? (
                <Link href={`/learn/${c.slug}`} className="btn btn-accent btn-lg btn-glow">
                  Перейти к обучению <Icon name="arrowRight" className="ico-sm" />
                </Link>
              ) : (
                <a href="#tariffs" className="btn btn-accent btn-lg btn-glow">
                  Выбрать тариф <Icon name="arrowRight" className="ico-sm" />
                </a>
              )}
              {firstFree && !enrolled && (
                <Link href={`/learn/${c.slug}/${firstFree.id}`} className="btn btn-ghost btn-lg">
                  <Icon name="playCircle" className="ico-sm" /> Бесплатный урок
                </Link>
              )}
            </div>
            <div className="facts2">
              <div>
                <Icon name="playCircle" />
                <b>{pl(c.lessons, 'урок', 'урока', 'уроков')}</b>
                <span>{minutes(c.minutes)} видео и практики</span>
              </div>
              <div>
                <Icon name="calendar" />
                <b>{pl(c.duration_weeks, 'неделя', 'недели', 'недель')}</b>
                <span>рекомендуемый темп</span>
              </div>
              <div>
                <Icon name="layers" />
                <b>{MODES[c.access_mode]}</b>
                <span>открытие уроков</span>
              </div>
              <div>
                <Icon name="award" />
                <b>Сертификат</b>
                <span>с QR-кодом</span>
              </div>
            </div>
          </div>
          <aside className="buy-card" aria-label="Стоимость">
            <div className="cover" style={{ position: 'relative' }}>
              {c.cover && <Image src={c.cover} alt="" fill sizes="400px" priority />}
              {freeCount > 0 && !enrolled && (
                <span className="cover-chip">
                  <Icon name="gift" className="ico-sm" /> {pl(freeCount, 'бесплатный урок', 'бесплатных урока', 'бесплатных уроков')}
                </span>
              )}
            </div>
            <div className="inner">
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
                <div>
                  <span className="muted small">Стоимость от</span>
                  <div>
                    <Price price={c.min_price} old={c.old_price} />
                  </div>
                </div>
                {c.old_price && c.old_price > c.min_price ? <span className="badge badge-accent">−{Math.round((1 - c.min_price / c.old_price) * 100)}%</span> : null}
              </div>
              <ul>
                <li>
                  <Icon name="check" className="ico-sm" /> {pl(c.lessons, 'урок', 'урока', 'уроков')} с видео и конспектами
                </li>
                <li>
                  <Icon name="check" className="ico-sm" /> {quizzes > 0 ? `${pl(quizzes, 'тест', 'теста', 'тестов')} и ` : ''}
                  {tasks > 0 ? pl(tasks, 'практическое задание', 'практических задания', 'практических заданий') : 'практические задания'}
                </li>
                <li>
                  <Icon name="check" className="ico-sm" /> Проверка куратором на старших тарифах
                </li>
                <li>
                  <Icon name="check" className="ico-sm" /> Именной сертификат
                </li>
              </ul>
              {enrolled ? (
                <Link href={`/learn/${c.slug}`} className="btn btn-accent btn-block btn-lg">
                  Продолжить обучение
                </Link>
              ) : (
                <a href="#tariffs" className="btn btn-accent btn-block btn-lg">
                  Выбрать тариф
                </a>
              )}
              <p className="xs muted center">Оплата картой, СБП или SberPay · чек по 54-ФЗ · возврат 14 дней</p>
            </div>
          </aside>
        </div>
      </section>

      {nav.length > 2 && <CourseNav items={nav} />}

      {info.outcomes.length > 0 && (
        <section className="section-sm cp-sec" id="outcomes">
          <div className="wrap">
            <span className="eyebrow">Результат</span>
            <h2 style={{ marginBottom: 28 }}>Чему вы научитесь</h2>
            <div className="outcomes2">
              {info.outcomes.map((o, i) => (
                <div key={o} className="outcome2 reveal" style={{ ['--i' as string]: i % 3 }}>
                  <span className="o-n">{String(i + 1).padStart(2, '0')}</span>
                  <span>{o}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {info.forWhom.length > 0 && (
        <section className="section-sm">
          <div className="wrap">
            <h2 style={{ marginBottom: 28 }}>Кому подойдёт</h2>
            <div className="for-grid">
              {info.forWhom.map((f, i) => (
                <div key={f.title} className="who2 reveal" style={{ ['--i' as string]: i }}>
                  <span className="who2-ico">
                    <Icon name={WHO_ICONS[i % WHO_ICONS.length]!} />
                  </span>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="section-sm cp-sec" id="program">
        <div className="wrap">
          <span className="eyebrow">Программа</span>
          <div className="prog-grid">
            <div>
              <h2 style={{ marginBottom: 10 }}>Шаг за шагом к результату</h2>
              <p className="muted" style={{ marginBottom: 28, maxWidth: 620 }}>
                Уроки с пометкой «Бесплатно» можно посмотреть сразу после регистрации. Каждый модуль заканчивается практикой.
              </p>
              <ol className="tl">
                {mods.map((m, i) => (
                  <li key={m.id} className="tl-item">
                    <span className="tl-node">{i + 1}</span>
                    <details className="module" open={i === 0}>
                      <summary>
                        <span className="grow">
                          <span className="xs tl-kicker">Модуль {i + 1}</span>
                          <b>{m.title.replace(/^Модуль \d+\.\s*/, '')}</b>
                          <span className="muted small" style={{ display: 'block' }}>
                            {pl(m.lessons.length, 'урок', 'урока', 'уроков')} · {minutes(m.lessons.reduce((a, l) => a + l.duration_min, 0))}
                          </span>
                        </span>
                        <Icon name="chevronDown" className="ico chev" />
                      </summary>
                      <ul className="lesson-list">
                        {m.lessons.map((l) => (
                          <li key={l.id}>
                            <Icon name={l.video_url ? 'playCircle' : 'fileText'} className="ico-sm l-ico" />
                            <span className="grow">{l.title}</span>
                            <span className="tags">
                              {!!l.is_free && (
                                <Link href={`/learn/${c.slug}/${l.id}`} className="badge badge-ok">
                                  Бесплатно
                                </Link>
                              )}
                              {l.quiz && <span className="badge hide-s">Тест</span>}
                              {l.hw_task && <span className="badge badge-accent hide-s">Задание</span>}
                              <span className="xs muted nowrap">{l.duration_min} мин</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  </li>
                ))}
                {info.result && (
                  <li className="tl-item tl-finish">
                    <span className="tl-node">
                      <Icon name="flag" className="ico-sm" />
                    </span>
                    <div className="tl-result">
                      <span className="xs tl-kicker">Финиш</span>
                      <b>{info.result}</b>
                    </div>
                  </li>
                )}
              </ol>
            </div>
            <aside className="prog-sum">
              <h3>Курс в цифрах</h3>
              <dl>
                <div>
                  <dt>Модулей</dt>
                  <dd>{mods.length}</dd>
                </div>
                <div>
                  <dt>Уроков</dt>
                  <dd>{c.lessons}</dd>
                </div>
                <div>
                  <dt>Видео и практики</dt>
                  <dd>{minutes(c.minutes)}</dd>
                </div>
                {quizzes > 0 && (
                  <div>
                    <dt>Тестов</dt>
                    <dd>{quizzes}</dd>
                  </div>
                )}
                {tasks > 0 && (
                  <div>
                    <dt>Заданий с проверкой</dt>
                    <dd>{tasks}</dd>
                  </div>
                )}
                {freeCount > 0 && (
                  <div>
                    <dt>Бесплатно</dt>
                    <dd>{pl(freeCount, 'урок', 'урока', 'уроков')}</dd>
                  </div>
                )}
              </dl>
              {firstFree && !enrolled && (
                <Link href={`/learn/${c.slug}/${firstFree.id}`} className="btn btn-ghost btn-block">
                  <Icon name="playCircle" className="ico-sm" /> Смотреть бесплатно
                </Link>
              )}
            </aside>
          </div>
        </div>
      </section>

      {author && (
        <section className="section-sm cp-sec" id="author">
          <div className="wrap">
            <div className="author3 reveal">
              <div className="author3-photo">{author.photo && <Image src={author.photo} alt={author.name} width={440} height={520} />}</div>
              <div className="author3-copy">
                <span className="eyebrow">Автор курса</span>
                <h2>{author.name}</h2>
                <p className="author3-role">{author.title}</p>
                <p className="author3-bio">{author.bio}</p>
                {aStats && (aStats.students > 0 || aStats.courses > 1) && (
                  <div className="author3-stats">
                    <div>
                      <b>{aStats.courses}</b>
                      <span>{pl(aStats.courses, 'курс', 'курса', 'курсов', false)} в школе</span>
                    </div>
                    <div>
                      <b>{num(aStats.students)}</b>
                      <span>{pl(aStats.students, 'ученик', 'ученика', 'учеников', false)}</span>
                    </div>
                    {aStats.rating && (
                      <div>
                        <b>{String(aStats.rating).replace('.', ',')}</b>
                        <span>средняя оценка</span>
                      </div>
                    )}
                  </div>
                )}
                {info.tools.length > 0 && (
                  <div className="row wrap-row" style={{ gap: 6 }}>
                    <span className="small muted">Инструменты курса:</span>
                    {info.tools.map((t) => (
                      <span key={t} className="badge badge-line">
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="section-sm cp-sec" id="tariffs">
        <div className="wrap">
          <div className="section-head" style={{ marginBottom: 28 }}>
            <div>
              <span className="eyebrow">Тарифы</span>
              <h2>Выберите формат</h2>
              <p>Можно начать с самостоятельного тарифа и позже перейти на тариф с куратором с доплатой разницы.</p>
            </div>
          </div>
          {plans.length > 0 ? (
            <div className="tariffs">
              {plans.map((t, i) => (
                <div key={t.id} className={`tariff reveal${t.id === featured ? ' featured' : ''}`} style={{ ['--i' as string]: i }}>
                  {t.id === featured && <span className="badge badge-dark flag">Выбирают чаще</span>}
                  <div>
                    <h3>{t.title}</h3>
                    <span className="muted small">
                      {ACCESS(t.access_days)}
                      {t.hw_review ? ' · проверка заданий' : ''}
                    </span>
                  </div>
                  <div>
                    <Price price={t.price} old={t.old_price} />
                  </div>
                  <ul>
                    {t.features.map((f) => (
                      <li key={f}>
                        <Icon name="check" className="ico-sm" /> {f}
                      </li>
                    ))}
                  </ul>
                  <Link href={`/checkout/${t.id}`} className={`btn btn-lg btn-block ${t.id === featured ? 'btn-accent' : 'btn-ghost'}`}>
                    {enrolled ? 'Перейти на тариф' : 'Записаться'}
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <div className="alert">
              <Icon name="info" /> Продажи курса скоро откроются.
            </div>
          )}
          <div className="guarantees">
            <span>
              <Icon name="shield" className="ico-sm" /> Возврат 14 дней по оферте
            </span>
            <span>
              <Icon name="card" className="ico-sm" /> Карта, СБП, SberPay
            </span>
            <span>
              <Icon name="fileText" className="ico-sm" /> Чек по 54-ФЗ на почту
            </span>
            <span>
              <Icon name="tag" className="ico-sm" /> Промокоды и подарочные сертификаты
            </span>
          </div>
        </div>
      </section>

      {reviews.length > 0 && (
        <section className="section-sm cp-sec" id="reviews">
          <div className="wrap">
            <h2 style={{ marginBottom: 28 }}>Отзывы учеников</h2>
            <div className="rev-layout">
              {c.rating && (
                <aside className="rev-sum">
                  <b className="grad-num">{String(c.rating).replace('.', ',')}</b>
                  <Stars value={c.rating} />
                  <span className="muted small">{pl(c.reviews, 'оценка', 'оценки', 'оценок')} от учеников</span>
                  <div className="rev-bars">
                    {[5, 4, 3, 2, 1].map((n) => (
                      <div key={n} className="rev-bar">
                        <span>{n}</span>
                        <i>
                          <i style={{ width: `${(dist[n - 1]! / distMax) * 100}%` }} />
                        </i>
                        <span className="muted">{dist[n - 1]}</span>
                      </div>
                    ))}
                  </div>
                </aside>
              )}
              <div className="review-grid">
                {reviews.map((r) => (
                  <figure key={r.id} className="review" style={{ margin: '0 0 18px' }}>
                    <Stars value={r.rating} />
                    <blockquote style={{ margin: 0 }}>
                      <p>{r.text}</p>
                    </blockquote>
                    <figcaption className="who">
                      <Avatar name={r.name} size="sm" />
                      <span>
                        <b>{r.name}</b>
                        <span className="muted xs">{dateRu(r.created_at)}</span>
                      </span>
                    </figcaption>
                    {r.reply && (
                      <div className="rv-reply">
                        <b>Ответ школы</b>
                        <p>{r.reply}</p>
                      </div>
                    )}
                  </figure>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {info.faq.length > 0 && (
        <section className="section-sm cp-sec" id="faq">
          <div className="wrap faq2">
            <div className="faq2-side">
              <span className="eyebrow">Вопросы</span>
              <h2>Вопросы о курсе</h2>
              <p className="muted">Не нашли ответ? Напишите нам, ответим в течение дня.</p>
            </div>
            <div>
              {info.faq.map((f, i) => (
                <details key={f.q} className="acc" open={i === 0}>
                  <summary>{f.q}</summary>
                  <div className="acc-body">{f.a}</div>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="wrap" style={{ paddingBottom: 48, paddingTop: 24 }}>
        <div className="cta2 cta-course reveal">
          <div className="cta2-copy">
            <span className="eyebrow" style={{ color: 'rgba(255,255,255,.85)' }}>
              {enrolled ? 'Вы уже на курсе' : 'Первые уроки бесплатно'}
            </span>
            <h2>{enrolled ? 'Продолжайте обучение' : `Начните «${c.title}» сегодня`}</h2>
            <p>{c.students > 0 ? `${num(c.students)} ${pl(c.students, 'ученик', 'ученика', 'учеников', false)} уже учатся. ` : ''}Прогресс сохраняется, учиться можно с телефона и компьютера.</p>
            <div className="row wrap-row">
              {enrolled ? (
                <Link href={`/learn/${c.slug}`} className="btn btn-lg">
                  К урокам <Icon name="arrowRight" className="ico-sm" />
                </Link>
              ) : (
                <a href="#tariffs" className="btn btn-lg">
                  Выбрать тариф <Icon name="arrowRight" className="ico-sm" />
                </a>
              )}
              {firstFree && !enrolled && (
                <Link href={`/learn/${c.slug}/${firstFree.id}`} className="btn btn-lg btn-on-accent">
                  Бесплатный урок
                </Link>
              )}
            </div>
          </div>
          <div className="cta2-art" aria-hidden>
            {[1, 2, 3, 4, 5].map((n) => (
              <i key={n} style={{ ['--n' as string]: n }}>
                {n === 5 && (
                  <span className="cta2-flag">
                    <Icon name="award" />
                  </span>
                )}
              </i>
            ))}
          </div>
        </div>
      </section>

      {!enrolled && plans.length > 0 && (
        <StickyBuy title={c.title} price={rub(c.min_price)} old={c.old_price && c.old_price > c.min_price ? rub(c.old_price) : null} href="#tariffs" cta="Выбрать тариф" note={`${pl(c.lessons, 'урок', 'урока', 'уроков')} · ${MODES[c.access_mode]?.toLowerCase() ?? ''} · сертификат`} />
      )}
    </div>
  )
}
