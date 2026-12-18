import type { Metadata } from 'next'
import { ThemeToggle } from '@/components/theme'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CelebrationGate } from '@/components/game'
import { Icon } from '@/components/icons'
import { BackLink, CompleteButton, HomeworkForm, KeyNav, LessonFrame, QuizBox, VideoPlayer } from '@/components/lesson'
import { HwThread } from '@/components/HwThread'
import { LessonNotes, LessonQuestions, PlayerBar } from '@/components/lesson-extras'
import { lessonNotes, lessonQuestions } from '@/lib/community'
import { HwBadge, Progress } from '@/components/ui'
import { LOCK_TEXT } from '@/lib/access'
import { isStaff } from '@/lib/auth'
import { ago, dateRu, pl } from '@/lib/format'
import { renderMarkdown } from '@/lib/markdown'
import { publicQuiz } from '@/lib/quiz'
import { completionBlocker, courseBySlug, homeworkFor, lessonById, lessonProgress, program, progressFor, quizState } from '@/lib/school'
import { requireUser } from '@/lib/session'
import { extOf, humanSize } from '@/lib/uploads'
import { videoSource } from '@/lib/video'

type P = { params: Promise<{ slug: string; lesson: string }>; searchParams?: Promise<{ t?: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { lesson } = await params
  const l = lessonById(Number(lesson))
  return { title: l?.title ?? 'Урок', robots: { index: false } }
}

export default async function LessonPage({ params, searchParams }: P) {
  const { slug, lesson: lid } = await params
  const sp = (await searchParams) ?? {}
  const jump = Math.max(0, Math.floor(Number(sp.t) || 0))
  const user = await requireUser(`/learn/${slug}/${lid}`)
  const course = courseBySlug(slug)
  const staff = isStaff(user)
  if (!course || (!course.published && !staff)) notFound()
  const lesson = lessonById(Number(lid))
  if (!lesson || lesson.course_id !== course.id) notFound()

  const pr = progressFor(user.id, course, { staff })
  const mods = program(course.id)
  const st = pr.states.get(lesson.id)!
  const idx = pr.lessons.findIndex((l) => l.id === lesson.id)
  const prev = pr.lessons[idx - 1] ?? null
  const next = pr.lessons[idx + 1] ?? null
  const nextOpen = next ? !!pr.states.get(next.id)?.open : false
  const done = pr.completed.has(lesson.id)
  const enrolled = !!pr.enrollment && !pr.expired
  const lp = lessonProgress(user.id, lesson.id)
  const video = st.open ? videoSource(lesson.video_url, lesson.id) : null
  const qs = lesson.quiz ? quizState(user.id, lesson.id, lesson.quiz) : null
  const hw = lesson.hw_task ? homeworkFor(user.id, lesson.id) : null
  const blocker = completionBlocker(user.id, lesson, pr)
  const doneCount = pr.lessons.filter((l) => pr.completed.has(l.id)).length
  const url = (id: number) => `/learn/${course.slug}/${id}`

  const top = (
    <>
      <BackLink href={`/learn/${course.slug}`} label="К курсу" />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="t-course ellipsis">{course.title}</div>
        <div className="xs muted">
          Урок {idx + 1} из {pr.lessons.length}
        </div>
      </div>
      {pr.enrollment && (
        <div className="hide-s" style={{ width: 160 }}>
          <Progress value={pr.pct} small label={`${pr.pct}%`} />
        </div>
      )}
      <ThemeToggle />
    </>
  )

  const side = (
    <>
      <div className="ls-head stack-sm">
        <b>{course.title}</b>
        {pr.enrollment ? (
          <>
            <Progress value={pr.pct} small ok={pr.done} />
            <span className="xs muted">
              Пройдено {doneCount} из {pr.lessons.length}
            </span>
          </>
        ) : (
          <Link href={`/courses/${course.slug}#tariffs`} className="btn btn-accent btn-sm">
            Открыть все уроки
          </Link>
        )}
      </div>
      {mods.map((m) => (
        <div key={m.id}>
          <div className="ls-module">{m.title.replace(/^Модуль \d+\.\s*/, '')}</div>
          {m.lessons.map((l) => {
            const s = pr.states.get(l.id)!
            const d = pr.completed.has(l.id)
            const cur = l.id === lesson.id
            return (
              <Link key={l.id} href={url(l.id)} className={`ls-item${s.open ? '' : ' locked'}`} aria-current={cur ? 'page' : undefined} prefetch={false}>
                <span className={`st${d ? ' done' : s.open ? '' : ' lock'}`}>{d ? <Icon name="check" /> : s.open ? null : <Icon name="lock" />}</span>
                <span className="grow">
                  {l.title}
                  <small>
                    {l.duration_min} мин{l.is_free && !pr.enrollment ? ' · бесплатно' : ''}
                    {l.quiz ? ' · тест' : ''}
                    {l.hw_task ? (l.is_stop ? ' · стоп-задание' : ' · задание') : ''}
                  </small>
                </span>
              </Link>
            )
          })}
        </div>
      ))}
    </>
  )

  // урок закрыт
  if (!st.open) {
    const reason = st.reason ?? 'buy'
    const stopLesson = st.blockedBy ? pr.lessons.find((l) => l.id === st.blockedBy) : null
    return (
      <LessonFrame top={top} side={side}>
        <div className="lesson-body">
          <h1>{lesson.title}</h1>
          <div className="locked-box">
            <div className="lk">
              <Icon name={reason === 'drip' ? 'calendar' : 'lock'} />
            </div>
            <h2 style={{ fontSize: 22 }}>{LOCK_TEXT[reason]}</h2>
            <p className="muted mt-8" style={{ maxWidth: 460, margin: '8px auto 0' }}>
              {reason === 'drip' && st.opensAt && `Урок откроется ${dateRu(st.opensAt, true)}. Мы пришлём уведомление.`}
              {reason === 'previous' && 'Курс проходится по порядку: так материал лучше усваивается.'}
              {reason === 'stop' && stopLesson && `Сначала нужно, чтобы куратор принял задание к уроку «${stopLesson.title}».`}
              {reason === 'buy' && 'Выберите тариф, чтобы открыть все уроки, тесты и проверку заданий.'}
              {reason === 'expired' && 'Продлите доступ, чтобы продолжить: прогресс и задания сохранены.'}
            </p>
            <div className="row wrap-row mt-24" style={{ justifyContent: 'center' }}>
              {(reason === 'buy' || reason === 'expired') && (
                <Link href={`/courses/${course.slug}#tariffs`} className="btn btn-accent btn-lg">
                  {reason === 'expired' ? 'Продлить доступ' : 'Выбрать тариф'}
                </Link>
              )}
              {reason === 'stop' && stopLesson && (
                <Link href={`${url(stopLesson.id)}#homework`} className="btn btn-accent btn-lg">
                  К стоп-заданию
                </Link>
              )}
              {pr.next && pr.next.id !== lesson.id && (
                <Link href={url(pr.next.id)} className="btn btn-ghost btn-lg">
                  К текущему уроку
                </Link>
              )}
            </div>
          </div>
        </div>
      </LessonFrame>
    )
  }

  const pubQuiz = lesson.quiz ? publicQuiz(lesson.quiz) : null
  const notes = lessonNotes(user.id, lesson.id)
  const shortName = (n: string) => n.split(' ').map((p, i) => (i ? `${p.slice(0, 1)}.` : p)).join(' ')
  const questions = (enrolled || staff ? lessonQuestions(lesson.id) : []).map((q) => ({
    id: q.id,
    body: q.body,
    answer: q.answer,
    answered_at: q.answered_at,
    created_at: q.created_at,
    author: staff ? q.author : shortName(q.author),
    answerer: q.answerer,
    answerer_role: q.answerer_role,
    mine: q.user_id === user.id,
    when: ago(q.created_at),
    answeredWhen: q.answered_at ? ago(q.answered_at) : null,
  }))
  const explains = lesson.quiz && qs?.last ? Object.fromEntries(lesson.quiz.questions.filter((q) => q.explain).map((q) => [q.id, q.explain!])) : {}
  const hwOpen = !!lesson.hw_task && enrolled && pr.review && (!lesson.quiz || !!qs?.passed)
  const canSend = hwOpen && (!hw || hw.status === 'revision')

  return (
    <LessonFrame top={top} side={side}>
      <KeyNav prev={prev ? url(prev.id) : null} next={next && nextOpen ? url(next.id) : null} />
      <article className="lesson-body">
        <div className="row wrap-row" style={{ gap: 8 }}>
          {done && (
            <span className="badge badge-ok">
              <Icon name="check" className="ico-sm" /> Пройден
            </span>
          )}
          {!!lesson.is_free && !pr.enrollment && <span className="badge badge-accent">Бесплатный урок</span>}
          {!!lesson.is_stop && lesson.hw_task && pr.review && <span className="badge badge-warn">Стоп-урок</span>}
          <span className="badge">
            <Icon name="clock" className="ico-sm" /> {lesson.duration_min} мин
          </span>
        </div>
        <h1>{lesson.title}</h1>

        {lesson.video_url && (
          <>
            <div className="video">
              {video?.kind === 'file' ? (
                <VideoPlayer lessonId={lesson.id} src={video.src} startAt={jump || (lp?.video_pos ?? 0)} canTrack={enrolled} autoComplete={!lesson.quiz && !lesson.hw_task && !done} />
              ) : video?.kind === 'embed' ? (
                <iframe src={video.src} title={lesson.title} allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen loading="lazy" />
              ) : (
                <div style={{ display: 'grid', placeItems: 'center', height: '100%', color: '#aaa' }}>Видео недоступно</div>
              )}
            </div>
            {video?.kind === 'file' && <PlayerBar />}
            <div className="video-meta">
              <span>{video?.kind === 'embed' ? `Видео: ${video.provider}` : lp?.video_pct ? `Просмотрено ${lp.video_pct}%` : 'Позиция просмотра сохраняется автоматически'}</span>
              <span className="hide-s">{video?.kind === 'file' ? 'Shift + ? : все горячие клавиши' : '← → переход между уроками'}</span>
            </div>
          </>
        )}

        <div className="prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(lesson.content) }} />

        {lesson.attachments.length > 0 && (
          <section className="lesson-block">
            <h2>
              <Icon name="paperclip" /> Материалы урока
            </h2>
            <div className="attach mt-16">
              {lesson.attachments.map((a, i) => (
                <a key={i} href={`/api/lesson-files/${lesson.id}/${i}`} target="_blank" rel="noopener">
                  <span className="f-ext">{extOf(a.name).slice(0, 4)}</span>
                  <span className="grow" style={{ minWidth: 0 }}>
                    <b className="ellipsis" style={{ display: 'block', fontWeight: 600 }}>
                      {a.name.replace(/\.[^.]+$/, '')}
                    </b>
                    <span className="xs muted">
                      {extOf(a.name).toUpperCase()}
                      {a.size ? ` · ${humanSize(a.size)}` : ''}
                    </span>
                  </span>
                  <Icon name="download" className="ico-sm" />
                </a>
              ))}
            </div>
          </section>
        )}

        {pubQuiz && qs && (
          <section className="lesson-block" id="quiz">
            <h2>
              <Icon name="quiz" /> Тест по уроку
            </h2>
            <div className="mt-16">
              <QuizBox lessonId={lesson.id} quiz={pubQuiz} last={qs.last} passed={qs.passed} best={qs.best} left={qs.left} canTake={enrolled} explains={explains} />
            </div>
          </section>
        )}

        {lesson.hw_task && (
          <section className="lesson-block" id="homework">
            <h2>
              <Icon name="homework" /> Домашнее задание {hw && <HwBadge status={hw.status} />}
            </h2>
            <div className="prose mt-8" dangerouslySetInnerHTML={{ __html: renderMarkdown(lesson.hw_task) }} />
            {!pr.enrollment ? (
              <div className="alert alert-accent mt-16">
                <Icon name="lock" />
                <span>
                  Проверка заданий куратором доступна на тарифах с куратором. <Link href={`/courses/${course.slug}#tariffs`}>Выбрать тариф</Link>
                </span>
              </div>
            ) : !pr.review ? (
              <div className="alert mt-16">
                <Icon name="info" />
                <span>
                  В вашем тарифе задания для самопроверки: выполните его и отметьте урок пройденным. Проверка куратором есть на тарифах с куратором.{' '}
                  <Link href={`/courses/${course.slug}#tariffs`}>Улучшить тариф</Link>
                </span>
              </div>
            ) : lesson.quiz && !qs?.passed ? (
              <div className="alert mt-16">
                <Icon name="info" />
                <span>Задание откроется после того, как вы пройдёте тест выше.</span>
              </div>
            ) : null}

            {hw && hw.thread.length > 0 && <HwThread thread={hw.thread} viewer="student" className="thread mt-24" />}

            {hw?.status === 'submitted' && (
              <div className="alert alert-warn mt-16">
                <Icon name="clock" />
                <span>Задание на проверке. Куратор ответит в течение 24 часов, уведомление придёт в кабинет{user.tg_chat_id ? ' и в Telegram' : ''}.</span>
              </div>
            )}
            {hw?.status === 'accepted' && (
              <div className="alert alert-ok mt-16">
                <Icon name="checkCircle" />
                <span>Задание принято{hw.attempts > 1 ? ` с ${hw.attempts}-й попытки` : ''}. Отличная работа!</span>
              </div>
            )}
            {canSend && (
              <div className="mt-24">
                <HomeworkForm lessonId={lesson.id} again={hw?.status === 'revision'} />
              </div>
            )}
          </section>
        )}

        {enrolled && !done && !staff && (
          <div className="lesson-block" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
            {blocker ? (
              <span className="row muted" style={{ gap: 10 }}>
                <Icon name="info" /> {blocker}
              </span>
            ) : (
              <>
                <span className="muted">{lesson.video_url && !lesson.quiz && !lesson.hw_task ? 'Урок засчитается, когда досмотрите видео. Или отметьте вручную.' : 'Всё изучили? Отметьте урок, чтобы двигаться дальше.'}</span>
                <CompleteButton lessonId={lesson.id} slug={course.slug} nextId={next?.id ?? null} />
              </>
            )}
          </div>
        )}

        <LessonNotes lessonId={lesson.id} notes={notes} hasVideo={video?.kind === 'file'} />
        {(enrolled || staff) && <LessonQuestions lessonId={lesson.id} questions={questions} staff={staff} canAsk={enrolled || staff} />}

        {pr.done && pr.enrollment && (
          <div className="alert alert-ok mt-24">
            <Icon name="award" />
            <span>
              Курс пройден! <Link href="/learn/certificates">Ваш сертификат</Link>
            </span>
          </div>
        )}

        <nav className="lesson-nav" aria-label="Уроки">
          {prev && (
            <Link href={url(prev.id)}>
              <span>← Предыдущий</span>
              {prev.title}
            </Link>
          )}
          {next && (
            <Link href={url(next.id)} className="next">
              <span>{nextOpen ? 'Следующий →' : 'Следующий (закрыт)'}</span>
              {next.title}
            </Link>
          )}
        </nav>
        {!pr.enrollment && (
          <div className="cta-band mt-40" style={{ padding: 28 }}>
            <div style={{ position: 'relative', zIndex: 1 }}>
              <h2 style={{ fontSize: 24 }}>Понравился урок?</h2>
              <p>
                В курсе ещё {pl(pr.lessons.length - 1, 'урок', 'урока', 'уроков')}, тесты и проверка заданий куратором.
              </p>
            </div>
            <Link href={`/courses/${course.slug}#tariffs`} className="btn btn-lg" style={{ position: 'relative', zIndex: 1 }}>
              Выбрать тариф
            </Link>
          </div>
        )}
      </article>
      <CelebrationGate userId={user.id} />
    </LessonFrame>
  )
}
