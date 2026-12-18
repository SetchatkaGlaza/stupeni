import Image from 'next/image'
import Link from 'next/link'
import { CountUp, CourseFilter, HeroLive } from '@/components/home'
import { Icon } from '@/components/icons'
import { Avatar, CourseCard, Empty, Stars } from '@/components/ui'
import { CATEGORIES, dateRu, num, pl } from '@/lib/format'
import { setting } from '@/lib/db'
import { authors, catalog, flatLessons, schoolStats, topReviews } from '@/lib/school'

const STEPS = [
  { t: 'Выберите курс и тариф', d: 'Посмотрите программу и бесплатные уроки. Самостоятельно или с куратором, который проверяет задания.' },
  { t: 'Учитесь в своём темпе', d: 'Короткие видео по 10–25 минут, конспекты, чек-листы. Прогресс сохраняется на любом устройстве.' },
  { t: 'Сдавайте задания', d: 'Практика после каждой темы. Куратор разбирает работу за 24 часа и подсказывает, что улучшить.' },
  { t: 'Получите сертификат', d: 'После всех уроков выдаём именной сертификат с QR-кодом для проверки подлинности.' },
]
const FAQ = [
  { q: 'Как проходит обучение?', a: 'Все уроки в личном кабинете: видео, конспект, материалы. После уроков с практикой вы загружаете задание, а куратор отвечает в течение 24 часов. Уведомления приходят в кабинет, на почту и в Telegram.' },
  { q: 'Можно ли попробовать бесплатно?', a: 'Да. В каждом курсе открыты 1–2 первых урока: зарегистрируйтесь и смотрите их без оплаты.' },
  { q: 'Чем отличаются тарифы?', a: 'На тарифе «Самостоятельно» есть все уроки, тесты и сертификат. На тарифах с куратором добавляется проверка домашних заданий с подробной обратной связью, а иногда и созвоны с автором.' },
  { q: 'Как оплатить и можно ли вернуть деньги?', a: 'Оплата картой, через СБП или SberPay с чеком по 54-ФЗ. Если курс не подошёл, напишите нам в течение 14 дней: вернём деньги за вычетом стоимости пройденных уроков по условиям оферты.' },
  { q: 'Сколько длится доступ?', a: 'Зависит от тарифа: от 6 месяцев до бессрочного. Срок указан в карточке тарифа и в личном кабинете. За 3 дня до окончания доступа придёт напоминание.' },
  { q: 'Выдаёте ли вы документ?', a: 'После прохождения всех уроков выдаём именной сертификат школы в PDF с уникальным номером и QR-кодом для проверки.' },
]

export default function Home() {
  const courses = catalog()
  const stats = schoolStats()
  const reviews = topReviews(12)
  const team = authors()
  const sla = Number(setting('hw_sla_hours', '24')) || 24
  const lead = courses.find((c) => c.cover) ?? null
  const leadLessons = lead ? flatLessons(lead.id).slice(0, 3).map((l) => l.title) : []
  const tools = [...new Set(courses.flatMap((c) => [c.title, ...(c.info.tools ?? [])]))]
  const cats = Object.entries(CATEGORIES)
    .map(([id, label]) => ({ id, label, n: courses.filter((c) => c.category === id).length }))
    .filter((c) => c.n > 0)
  // две бегущие ленты; короткую ленту повторяем, чтобы при прокрутке не было пустоты
  const fill = <T,>(r: T[]) => (r.length >= 6 ? r : Array.from({ length: Math.ceil(6 / r.length) }, () => r).flat())
  const rows = [reviews.filter((_, i) => i % 2 === 0), reviews.filter((_, i) => i % 2 === 1)].filter((r) => r.length > 0).map(fill)

  return (
    <>
      <section className="hero2">
        <div className="hero2-bg" aria-hidden="true" />
        <div className="wrap hero2-grid">
          <div className="hero2-copy">
            <span className="pill-live">
              <i /> Онлайн-школа практических навыков
            </span>
            <h1>
              Навыки, которые можно{' '}
              <em>
                применить{' '}
                <span className="squiggle">
                  уже завтра
                  <svg viewBox="0 0 300 18" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M3 13C70 5 150 3 297 9" />
                  </svg>
                </span>
              </em>
            </h1>
            <p className="lead">Короткие уроки от практиков, задания с разбором куратора и сертификат. Поднимайтесь по ступеням: каждый урок, тест и принятое задание приближают к результату.</p>
            <div className="hero-cta">
              <Link href="/courses" className="btn btn-accent btn-lg btn-glow">
                Выбрать курс <Icon name="arrowRight" className="ico-sm" />
              </Link>
              <Link href="/register" className="btn btn-ghost btn-lg">
                <Icon name="playCircle" className="ico-sm" /> Бесплатные уроки
              </Link>
            </div>
            {stats.students > 0 && (
              <div className="hero-proof">
                <div className="faces">
                  {team.slice(0, 4).map((a) => a.photo && <Image key={a.id} src={a.photo} alt="" width={72} height={72} />)}
                </div>
                <span>
                  <b style={{ color: 'var(--ink)' }}>{num(stats.students)}</b> {pl(stats.students, 'ученик', 'ученика', 'учеников', false)} уже {stats.students === 1 ? 'учится' : 'учатся'}
                  {stats.rating > 0 && (
                    <>
                      {' '}
                      · <Icon name="star" className="ico-sm" style={{ color: '#f5a524', display: 'inline', verticalAlign: '-3px' }} /> <b style={{ color: 'var(--ink)' }}>{String(stats.rating).replace('.', ',')}</b>
                    </>
                  )}
                </span>
              </div>
            )}
          </div>
          {lead && <HeroLive cover={lead.cover} course={lead.title} lessons={leadLessons} />}
        </div>
      </section>

      {tools.length > 2 && (
        <section className="ribbons" aria-label="Чему учим">
          <div className="ribbon r1">
            <div className="ribbon-track">
              {[0, 1].map((k) => (
                <span key={k} aria-hidden={k === 1}>
                  {tools.map((t) => (
                    <span key={t} className="ribbon-item">
                      {t}
                      <Icon name="sparkle" className="ico-sm" />
                    </span>
                  ))}
                </span>
              ))}
            </div>
          </div>
        </section>
      )}

      {stats.courses > 0 && (
        <section className="wrap">
          <div className="stats2 reveal">
            <div>
              <span className="s-ico">
                <Icon name="users" />
              </span>
              <b>
                <CountUp to={stats.students} />
              </b>
              <span>учеников на курсах</span>
            </div>
            <div>
              <span className="s-ico">
                <Icon name="book" />
              </span>
              <b>
                <CountUp to={stats.courses} />
              </b>
              <span>{pl(stats.courses, 'курс', 'курса', 'курсов', false)} от практиков</span>
            </div>
            <div>
              <span className="s-ico">
                <Icon name="award" />
              </span>
              <b>
                <CountUp to={stats.certificates} />
              </b>
              <span>сертификатов выдано</span>
            </div>
            <div>
              <span className="s-ico">
                <Icon name="clock" />
              </span>
              <b>
                <CountUp to={sla} suffix=" ч" />
              </b>
              <span>на проверку задания</span>
            </div>
          </div>
        </section>
      )}

      <section className="section" id="courses">
        <div className="wrap">
          <div className="section-head reveal">
            <div>
              <span className="eyebrow">Каталог</span>
              <h2>Популярные курсы</h2>
              <p>Первые уроки каждого курса бесплатны: посмотрите, подходит ли подача, и только потом решайте.</p>
            </div>
            <Link href="/courses" className="btn btn-ghost">
              Все курсы <Icon name="arrowRight" className="ico-sm" />
            </Link>
          </div>
          {courses.length ? (
            <div className="reveal">
              <CourseFilter cats={cats}>
                {courses.slice(0, 6).map((c) => (
                  <div key={c.id} data-cat={c.category} className="cf-item">
                    <CourseCard c={c} />
                  </div>
                ))}
                {Math.min(courses.length, 6) % 3 === 2 && (
                  <Link href="/courses" className="cf-more">
                    <span className="cf-more-ico">
                      <Icon name="stairs" />
                    </span>
                    <b>Начните с бесплатных уроков</b>
                    <span className="muted">В каждом курсе первые уроки открыты сразу после регистрации. Без карты.</span>
                    <span className="cf-more-go">
                      Весь каталог <Icon name="arrowRight" />
                    </span>
                  </Link>
                )}
              </CourseFilter>
            </div>
          ) : (
            <Empty icon="book" title="Курсы скоро появятся">
              Мы готовим первые программы. Зарегистрируйтесь, и мы сообщим о старте.
            </Empty>
          )}
        </div>
      </section>

      <section className="section" id="how" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="section-head reveal">
            <div>
              <span className="eyebrow">Как учимся</span>
              <h2>Четыре ступени до результата</h2>
              <p>Каждая ступень заканчивается практикой. Вы видите свой прогресс и знаете, что делать дальше.</p>
            </div>
          </div>
          <ol className="stairs">
            {STEPS.map((s, i) => (
              <li key={s.t} className="stair reveal" style={{ ['--i' as string]: i }}>
                <div className="stair-card">
                  <span className="stair-n">0{i + 1}</span>
                  <h3>{s.t}</h3>
                  <p>{s.d}</p>
                </div>
                <div className="stair-riser">{i === STEPS.length - 1 && <Icon name="trophy" />}</div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="wrap">
        <div className="dark-band bento-band">
          <div className="section-head reveal">
            <div>
              <span className="eyebrow" style={{ color: '#ff8a5c' }}>
                Платформа
              </span>
              <h2>Всё для учёбы в одном кабинете</h2>
              <p className="muted">Видео, тесты, задания и общение с куратором в одном месте, на телефоне и компьютере.</p>
            </div>
          </div>
          <div className="bento">
            <div className="bt bt-video reveal">
              <div className="bt-ui vplayer">
                {lead?.cover && <Image src={lead.cover} alt="" fill sizes="(max-width: 960px) 90vw, 560px" />}
                <div className="vp-shade" />
                <span className="vp-resume">
                  <Icon name="refresh" className="ico-sm" /> Продолжить с 07:42
                </span>
                <span className="vp-play">
                  <Icon name="play" />
                </span>
                <div className="vp-controls">
                  <Icon name="pause" className="ico-sm" />
                  <div className="vp-track">
                    <i />
                  </div>
                  <span>07:42</span>
                  <span className="vp-chip">1,5×</span>
                </div>
              </div>
              <div className="bt-text">
                <h3>Видео с запоминанием места</h3>
                <p>Продолжайте с той секунды, где остановились. Скорость, горячие клавиши, конспект и материалы под видео.</p>
              </div>
            </div>

            <div className="bt bt-quiz reveal">
              <div className="bt-text">
                <h3>Тесты с разбором</h3>
                <p>Проверка понимания после ключевых уроков, пояснения к ошибкам и несколько попыток.</p>
              </div>
              <div className="bt-ui quiz-ui">
                <b className="small">Какой свет делает портрет объёмным?</b>
                <span className="qo">Фронтальный</span>
                <span className="qo ok">
                  Боковой <Icon name="check" className="ico-sm" />
                </span>
                <span className="qo">Контровой</span>
              </div>
            </div>

            <div className="bt bt-sched reveal">
              <div className="bt-text">
                <h3>Расписание и стоп-уроки</h3>
                <p>Уроки открываются по порядку или по дням.</p>
              </div>
              <div className="bt-ui sched-ui">
                <span className="si done">
                  <Icon name="check" className="ico-sm" /> Урок 4
                </span>
                <span className="si cur">
                  <Icon name="play" className="ico-sm" /> Урок 5
                </span>
                <span className="si">
                  <Icon name="lock" className="ico-sm" /> Урок 6 · через 2 дня
                </span>
              </div>
            </div>

            <div className="bt bt-tg reveal">
              <div className="bt-text">
                <h3>Уведомления в Telegram</h3>
                <p>Новый урок, ответ куратора, напоминание.</p>
              </div>
              <div className="bt-ui tg-ui">
                <span className="tg-ava">
                  <Icon name="telegram" className="ico-sm" />
                </span>
                <span className="tg-msg">
                  Куратор проверил задание «Портрет у окна»: <b>принято</b>
                  <i>12:04</i>
                </span>
              </div>
            </div>

            <div className="bt bt-chat reveal">
              <div className="bt-text">
                <h3>Проверка куратором</h3>
                <p>Переписка по каждому заданию прямо в уроке: фото, файлы, доработки.</p>
              </div>
              <div className="bt-ui chat-ui">
                <div className="msg me">
                  <span className="att">
                    <Icon name="image" className="ico-sm" /> portrait.jpg
                  </span>
                  Сделал у окна, свет слева. Так?
                </div>
                <div className="msg them">
                  Хорошо получился объём! Чуть приподнимите телефон, и будет идеально.
                  <span className="badge badge-ok badge-dot">Принято</span>
                </div>
              </div>
            </div>

            <div className="bt bt-cert reveal">
              <div className="bt-ui cert-ui">
                <div className="cert-mini">
                  <span className="cm-logo" />
                  <span className="cm-l w60" />
                  <span className="cm-name">Сертификат</span>
                  <span className="cm-l w80" />
                  <span className="cm-l w40" />
                  <span className="cm-qr" />
                </div>
              </div>
              <div className="bt-text">
                <h3>Сертификат с QR-кодом</h3>
                <p>PDF для резюме и страница проверки: работодатель убедится, что курс пройден.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {team.length > 0 && (
        <section className="section" id="authors">
          <div className="wrap">
            <div className="section-head reveal">
              <div>
                <span className="eyebrow">Авторы</span>
                <h2>Учат практики, а не теоретики</h2>
                <p>Каждый автор зарабатывает тем, чему учит, и сам записывает уроки.</p>
              </div>
            </div>
            <div className="author-grid2">
              {team.map((a, i) => (
                <figure key={a.id} className="author2 reveal" style={{ ['--i' as string]: i }}>
                  {a.photo && <Image src={a.photo} alt={a.name} width={480} height={600} sizes="(max-width: 640px) 50vw, 240px" />}
                  <figcaption>
                    <b>{a.name}</b>
                    <span>{a.title.split(',')[0]}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {reviews.length > 0 && (
        <section className="section reviews2" id="reviews" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <div className="section-head reveal">
              <div>
                <span className="eyebrow">Отзывы</span>
                <h2>Что говорят ученики</h2>
                <p>Отзывы оставляют только ученики, прошедшие не меньше трети курса.</p>
              </div>
              {stats.rating > 0 && (
                <div className="rating-big">
                  <b>{String(stats.rating).replace('.', ',')}</b>
                  <span>
                    <Stars value={Math.round(stats.rating)} />
                    <span className="xs muted">средняя оценка</span>
                  </span>
                </div>
              )}
            </div>
          </div>
          <div className="marquee-wrap">
            {rows.map((row, k) => (
              <div key={k} className={`marquee${k === 1 ? ' rev' : ''}`}>
                <div className="marquee-track">
                  {[0, 1].map((dup) => (
                    <div key={dup} className="marquee-group" aria-hidden={dup === 1}>
                      {row.map((r, j) => (
                        <figure key={`${r.id}-${j}`} className="review mq-card">
                          <Stars value={r.rating} />
                          <blockquote style={{ margin: 0 }}>
                            <p>{r.text}</p>
                          </blockquote>
                          <figcaption className="who">
                            <Avatar name={r.name} size="sm" />
                            <span>
                              <b>{r.name}</b>
                              <span className="muted xs">
                                {r.course_title} · {dateRu(r.created_at)}
                              </span>
                            </span>
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="section" id="faq" style={reviews.length || team.length ? { paddingTop: 0 } : undefined}>
        <div className="wrap faq2">
          <div className="faq2-side reveal">
            <span className="eyebrow">Вопросы</span>
            <h2>Частые вопросы</h2>
            <p className="muted">Не нашли ответ? Первые уроки бесплатны: зарегистрируйтесь и посмотрите, как всё устроено изнутри.</p>
            <Link href="/register" className="btn btn-ghost">
              Попробовать бесплатно <Icon name="arrowRight" className="ico-sm" />
            </Link>
          </div>
          <div className="reveal">
            {FAQ.map((f, i) => (
              <details key={f.q} className="acc" open={i === 0}>
                <summary>{f.q}</summary>
                <div className="acc-body">{f.a}</div>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="wrap" style={{ paddingBottom: 40 }}>
        <div className="cta2 reveal">
          <div className="cta2-copy">
            <span className="eyebrow" style={{ color: 'rgba(255,255,255,.85)' }}>
              Без карты и обязательств
            </span>
            <h2>Первая ступень бесплатно</h2>
            <p>Регистрация за 30 секунд. Смотрите первые уроки любого курса и решайте, когда будете готовы.</p>
            <div className="row wrap-row">
              <Link href="/register" className="btn btn-lg">
                Создать аккаунт
              </Link>
              <Link href="/courses" className="btn btn-lg btn-on-accent">
                Смотреть курсы
              </Link>
            </div>
          </div>
          <div className="cta2-art" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((n) => (
              <i key={n} style={{ ['--n' as string]: n }}>
                {n === 5 && (
                  <span className="cta2-flag">
                    <Icon name="flag" />
                  </span>
                )}
              </i>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
