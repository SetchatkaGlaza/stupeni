import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  addLessonAction,
  addModuleAction,
  deleteCourseAction,
  deleteLessonAction,
  deleteModuleAction,
  moveLessonAction,
  moveModuleAction,
  renameModuleAction,
  saveCourseAction,
  saveTariffAction,
} from '@/app/actions/admin'
import { InlineRename, TitleSlug } from '@/components/admin-client'
import { ActionForm, ConfirmButton, FileUpload, Submit } from '@/components/client'
import { Icon } from '@/components/icons'
import { PageHead } from '@/components/ui'
import { courseFunnel } from '@/lib/admin'
import { CATEGORIES, LEVELS, minutes, MODES, pl, rub } from '@/lib/format'
import { authors, courseById, program, tariffs, type Tariff } from '@/lib/school'
import { requireAdmin } from '@/lib/session'

export const metadata: Metadata = { title: 'Редактор курса' }

const TABS = [
  { k: 'program', t: 'Программа' },
  { k: 'info', t: 'Описание' },
  { k: 'tariffs', t: 'Тарифы' },
  { k: 'funnel', t: 'Воронка' },
]
const COLORS = ['#f0643c', '#ff5a1f', '#e3a008', '#1f9d6b', '#0e9f9a', '#2f6bff', '#7c5cff', '#c2410c', '#db2777', '#15161a']

export default async function CourseEditor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; created?: string; lessonDeleted?: string }> }) {
  await requireAdmin()
  const id = Number((await params).id)
  const sp = await searchParams
  const c = courseById(id)
  if (!c) notFound()
  const tab = TABS.some((t) => t.k === sp.tab) ? sp.tab! : 'program'
  const mods = program(id)
  const lessonsTotal = mods.reduce((a, m) => a + m.lessons.length, 0)
  let n = 0

  return (
    <div className="stack-lg">
      <PageHead
        back={{ href: '/admin/courses', label: 'Курсы' }}
        title={c.title}
        sub={
          <span className="row wrap-row" style={{ gap: 8 }}>
            <span className={`badge ${c.published ? 'badge-ok' : 'badge-dark'}`}>{c.published ? 'Опубликован' : 'Черновик'}</span>
            {pl(lessonsTotal, 'урок', 'урока', 'уроков')} · {MODES[c.access_mode]}
          </span>
        }
        actions={
          <Link href={`/courses/${c.slug}`} target="_blank" className="btn btn-light btn-sm">
            <Icon name="eye" className="ico-sm" /> Страница курса
          </Link>
        }
      />
      {sp.created && (
        <div className="alert alert-ok" role="status">
          <Icon name="checkCircle" />
          <span>Черновик создан. Добавьте уроки, заполните описание и тарифы, затем опубликуйте курс на вкладке «Описание».</span>
        </div>
      )}
      {sp.lessonDeleted && (
        <div className="alert alert-ok" role="status">
          <Icon name="checkCircle" /> <span>Урок удалён</span>
        </div>
      )}

      <nav className="tabs" aria-label="Разделы курса">
        {TABS.map((t) => (
          <Link key={t.k} href={t.k === 'program' ? `/admin/courses/${id}` : `/admin/courses/${id}?tab=${t.k}`} aria-current={tab === t.k ? 'page' : undefined}>
            {t.t}
          </Link>
        ))}
      </nav>

      {tab === 'program' && (
        <div className="editor-lessons">
          {mods.map((m, mi) => (
            <section key={m.id} className="ed-module">
              <div className="ed-module-head">
                <span className="badge badge-line">{mi + 1}</span>
                <InlineRename action={renameModuleAction} id={m.id} value={m.title} />
                <span className="xs muted nowrap hide-s">
                  {pl(m.lessons.length, 'урок', 'урока', 'уроков')} · {minutes(m.lessons.reduce((a, l) => a + l.duration_min, 0))}
                </span>
                <ConfirmButton action={moveModuleAction} fields={{ id: m.id, dir: 'up' }} className="btn btn-light btn-xs btn-icon" toastText="Модуль перемещён">
                  <span className="sr">Модуль выше</span>
                  <Icon name="arrowUp" className="ico-sm" />
                </ConfirmButton>
                <ConfirmButton action={moveModuleAction} fields={{ id: m.id, dir: 'down' }} className="btn btn-light btn-xs btn-icon" toastText="Модуль перемещён">
                  <span className="sr">Модуль ниже</span>
                  <Icon name="arrowDown" className="ico-sm" />
                </ConfirmButton>
                <ConfirmButton action={deleteModuleAction} fields={{ id: m.id }} confirm={`Удалить модуль «${m.title}»? Удалить можно только пустой модуль.`} className="btn btn-light btn-xs btn-icon">
                  <span className="sr">Удалить модуль</span>
                  <Icon name="trash" className="ico-sm" />
                </ConfirmButton>
              </div>
              {m.lessons.map((l, li) => {
                n++
                const first = mi === 0 && li === 0
                const last = mi === mods.length - 1 && li === m.lessons.length - 1
                return (
                  <div key={l.id} className="ed-lesson">
                    <div className="handle">
                      <ConfirmButton action={moveLessonAction} fields={{ id: l.id, dir: 'up' }} className="" toastText="Урок перемещён">
                        <span className="sr">Урок выше</span>
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true" style={{ opacity: first ? 0.3 : 1 }}>
                          <path d="M6 15l6-6 6 6" />
                        </svg>
                      </ConfirmButton>
                      <ConfirmButton action={moveLessonAction} fields={{ id: l.id, dir: 'down' }} className="" toastText="Урок перемещён">
                        <span className="sr">Урок ниже</span>
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true" style={{ opacity: last ? 0.3 : 1 }}>
                          <path d="M6 9l6 6 6-6" />
                        </svg>
                      </ConfirmButton>
                    </div>
                    <span className="num muted xs" style={{ width: 22 }}>
                      {n}
                    </span>
                    <Link href={`/admin/courses/${id}/lessons/${l.id}`} className="grow" style={{ minWidth: 0, fontWeight: 600 }}>
                      <span className="ed-lesson-title">{l.title}</span>
                    </Link>
                    <span className="row hide-s" style={{ gap: 6 }}>
                      {l.video_url && <Icon name="video" className="ico-sm faint" aria-label="видео" />}
                      {l.quiz && <span className="badge badge-info">тест</span>}
                      {l.hw_task && <span className={`badge ${l.is_stop ? 'badge-warn' : 'badge-line'}`}>{l.is_stop ? 'стоп-урок' : 'задание'}</span>}
                      {l.is_free ? <span className="badge badge-ok">бесплатно</span> : null}
                      {c.access_mode === 'drip' && l.open_after_days > 0 && <span className="badge badge-line">+{l.open_after_days} дн.</span>}
                    </span>
                    <span className="xs muted nowrap hide-s">{l.duration_min} мин</span>
                    <Link href={`/admin/courses/${id}/lessons/${l.id}`} className="btn btn-light btn-xs hide-s">
                      Изменить
                    </Link>
                    <ConfirmButton action={deleteLessonAction} fields={{ id: l.id }} confirm={`Удалить урок «${l.title}»? Прогресс учеников по уроку тоже удалится.`} className="btn btn-ghost btn-xs btn-icon">
                      <span className="sr">Удалить урок</span>
                      <Icon name="trash" className="ico-sm" />
                    </ConfirmButton>
                  </div>
                )
              })}
              <div className="ed-lesson">
                <ActionForm action={addLessonAction} className="row grow">
                  <input type="hidden" name="module" value={m.id} />
                  <input type="hidden" name="course" value={id} />
                  <input name="title" className="input input-sm grow" placeholder="Название нового урока" required minLength={2} maxLength={160} aria-label={`Новый урок в модуле ${mi + 1}`} />
                  <Submit className="btn btn-soft btn-sm">
                    <Icon name="plus" className="ico-sm" /> Урок
                  </Submit>
                </ActionForm>
              </div>
            </section>
          ))}
          <ActionForm action={addModuleAction} className="row" reset toast refresh>
            <input type="hidden" name="course" value={id} />
            <input name="title" className="input grow" placeholder={`Модуль ${mods.length + 1}. Название`} maxLength={120} aria-label="Название нового модуля" />
            <Submit className="btn btn-light">
              <Icon name="plus" /> Добавить модуль
            </Submit>
          </ActionForm>
        </div>
      )}

      {tab === 'info' && (
        <ActionForm action={saveCourseAction} className="stack-lg" toast refresh>
          <input type="hidden" name="id" value={c.id} />
          <section className="card stack">
            <h2 className="h3">Карточка курса</h2>
            <TitleSlug title={c.title} slug={c.slug} auto={false} />
            <div className="field">
              <label htmlFor="c-sub">Подзаголовок</label>
              <input id="c-sub" name="subtitle" className="input" defaultValue={c.subtitle} maxLength={200} placeholder="Одно предложение: какой результат получит ученик" />
            </div>
            <div className="grid-3">
              <div className="field">
                <label htmlFor="c-cat">Направление</label>
                <select id="c-cat" name="category" className="select" defaultValue={c.category}>
                  {Object.entries(CATEGORIES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="c-level">Уровень</label>
                <select id="c-level" name="level" className="select" defaultValue={c.level}>
                  {Object.entries(LEVELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="c-weeks">Длительность, недель</label>
                <input id="c-weeks" name="weeks" type="number" min={1} max={52} className="input" defaultValue={c.duration_weeks} />
              </div>
            </div>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="c-author2">Автор</label>
                <select id="c-author2" name="author" className="select" defaultValue={c.author_id ?? ''}>
                  <option value="">Без автора</option>
                  {authors().map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="c-mode">Как открываются уроки</label>
                <select id="c-mode" name="mode" className="select" defaultValue={c.access_mode}>
                  <option value="open">Все уроки сразу</option>
                  <option value="sequential">По порядку: следующий после прохождения предыдущего</option>
                  <option value="drip">По расписанию: через N дней после покупки</option>
                </select>
              </div>
            </div>
            <div className="field">
              <span className="label">Цвет курса</span>
              <div className="swatches" role="radiogroup" aria-label="Цвет курса">
                {[...new Set([c.color, ...COLORS])].map((col) => (
                  <label key={col} title={col}>
                    <input type="radio" name="color" value={col} defaultChecked={col === c.color} />
                    <span style={{ background: col }} />
                  </label>
                ))}
              </div>
            </div>
            <div className="field">
              <span className="label">Обложка</span>
              <FileUpload name="cover_upload" max={1} purpose="staff" accept="image/jpeg,image/png,image/webp" hint="JPG, PNG или WebP, лучше 1600×900. Если не загружать, останется текущая." />
            </div>
          </section>

          <section className="card stack">
            <h2 className="h3">Описание для страницы курса</h2>
            <p className="small muted">Каждый пункт с новой строки. Эти блоки выводятся на странице курса на сайте.</p>
            <div className="field">
              <label htmlFor="c-out">Чему научитесь</label>
              <textarea id="c-out" name="outcomes" className="textarea" rows={5} defaultValue={c.info.outcomes.join('\n')} />
            </div>
            <div className="field">
              <label htmlFor="c-for">Для кого курс</label>
              <textarea id="c-for" name="forWhom" className="textarea" rows={4} defaultValue={c.info.forWhom.map((f) => `${f.title}: ${f.text}`).join('\n')} />
              <span className="hint">Формат строки: «Кому: почему подходит»</span>
            </div>
            <div className="field">
              <label htmlFor="c-tools">Инструменты</label>
              <textarea id="c-tools" name="tools" className="textarea" rows={3} defaultValue={c.info.tools.join('\n')} />
            </div>
            <div className="field">
              <label htmlFor="c-res">Результат курса</label>
              <textarea id="c-res" name="result" className="textarea" rows={3} defaultValue={c.info.result} />
            </div>
            <div className="field">
              <label htmlFor="c-faq">Вопросы и ответы</label>
              <textarea id="c-faq" name="faq" className="textarea" rows={8} defaultValue={c.info.faq.map((f) => `${f.q}\n${f.a}`).join('\n\n')} />
              <span className="hint">Первая строка: вопрос, следующие: ответ. Между вопросами пустая строка.</span>
            </div>
          </section>

          <section className="card stack">
            <label className="check">
              <input type="checkbox" name="published" defaultChecked={!!c.published} />
              <span>
                <b>Курс опубликован</b><span className="muted check-hint">Виден в каталоге и доступен для покупки. Нужны хотя бы один урок и активный тариф.</span>
              </span>
            </label>
          </section>

          <div className="sticky-save">
            <Submit pendingText="Сохраняем…">
              <Icon name="check" /> Сохранить курс
            </Submit>
          </div>
        </ActionForm>
      )}

      {tab === 'info' && (
        <section className="card stack" style={{ borderColor: 'var(--err-soft)' }}>
          <h2 className="h3">Удаление курса</h2>
          <p className="small muted">Удалить можно только курс без оплат. Курс с продажами лучше снять с публикации: ученики сохранят доступ.</p>
          <div>
            <ConfirmButton action={deleteCourseAction} fields={{ id: c.id }} confirm={`Удалить курс «${c.title}» вместе с уроками? Это действие нельзя отменить.`} className="btn btn-danger btn-sm">
              Удалить курс
            </ConfirmButton>
          </div>
        </section>
      )}

      {tab === 'tariffs' && <TariffsTab courseId={id} list={tariffs(id, true)} />}
      {tab === 'funnel' && <FunnelTab courseId={id} />}
    </div>
  )
}

function TariffForm({ courseId, t }: { courseId: number; t?: Tariff }) {
  const p = t ? `t${t.id}` : 'tnew'
  return (
    <ActionForm action={saveTariffAction} className="form-grid" toast refresh reset={!t}>
      <input type="hidden" name="course" value={courseId} />
      {t && <input type="hidden" name="id" value={t.id} />}
      <div className="field">
        <label htmlFor={`${p}-title`}>Название</label>
        <input id={`${p}-title`} name="title" className="input" defaultValue={t?.title} required placeholder="С куратором" />
      </div>
      <div className="field">
        <label htmlFor={`${p}-code`}>Код</label>
        <input id={`${p}-code`} name="code" className="input" defaultValue={t?.code} required pattern="[a-z0-9_\-]{2,20}" placeholder="curator" />
        <span className="hint">Латиница, используется в ссылках и аналитике</span>
      </div>
      <div className="field">
        <label htmlFor={`${p}-price`}>Цена, ₽</label>
        <input id={`${p}-price`} name="price" type="number" min={1} className="input" defaultValue={t?.price} required />
      </div>
      <div className="field">
        <label htmlFor={`${p}-old`}>Старая цена, ₽</label>
        <input id={`${p}-old`} name="old_price" type="number" min={1} className="input" defaultValue={t?.old_price ?? ''} placeholder="без зачёркнутой цены" />
      </div>
      <div className="field">
        <label htmlFor={`${p}-days`}>Срок доступа, дней</label>
        <input id={`${p}-days`} name="access_days" type="number" min={1} max={3650} className="input" defaultValue={t?.access_days ?? ''} placeholder="бессрочно" />
      </div>
      <div className="field" style={{ justifyContent: 'center', gap: 10 }}>
        <label className="check">
          <input type="checkbox" name="hw_review" defaultChecked={t ? !!t.hw_review : false} />
          <span>Проверка заданий куратором</span>
        </label>
        <label className="check">
          <input type="checkbox" name="active" defaultChecked={t ? !!t.active : true} />
          <span>Продаётся</span>
        </label>
      </div>
      <div className="field full">
        <label htmlFor={`${p}-feat`}>Что входит</label>
        <textarea id={`${p}-feat`} name="features" className="textarea" rows={4} defaultValue={t?.features.join('\n')} placeholder={'Все уроки курса\nПроверка заданий\nСертификат'} />
      </div>
      <div className="full">
        <Submit className="btn btn-accent btn-sm">{t ? 'Сохранить тариф' : 'Добавить тариф'}</Submit>
      </div>
    </ActionForm>
  )
}

function TariffsTab({ courseId, list }: { courseId: number; list: Tariff[] }) {
  return (
    <div className="stack">
      {list.map((t) => (
        <details key={t.id} className="tariff-edit card">
          <summary>
            <b>{t.title}</b>
            <span className="num">{rub(t.price)}</span>
            {t.old_price && (
              <s className="muted small num" style={{ marginLeft: -4 }}>
                {rub(t.old_price)}
              </s>
            )}
            <span className="grow" />
            {t.hw_review ? <span className="badge badge-info hide-s">с куратором</span> : null}
            <span className="badge badge-line hide-s">{t.access_days ? `${t.access_days} дн.` : 'бессрочно'}</span>
            <span className={`badge ${t.active ? 'badge-ok' : 'badge-dark'}`}>{t.active ? 'продаётся' : 'скрыт'}</span>
            <Icon name="chevronDown" className="ico-sm faint" />
          </summary>
          <TariffForm courseId={courseId} t={t} />
        </details>
      ))}
      <section className="card stack">
        <h2 className="h3">Новый тариф</h2>
        <TariffForm courseId={courseId} />
      </section>
    </div>
  )
}

function FunnelTab({ courseId }: { courseId: number }) {
  const f = courseFunnel(courseId)
  const base = f.enrolled || 1
  const steps = [
    { t: 'Купили курс', v: f.enrolled },
    { t: 'Начали учиться', v: f.started },
    { t: 'Прошли половину', v: f.halfway },
    { t: 'Закончили курс', v: f.done },
  ]
  const maxDone = Math.max(1, ...f.perLesson.map((l) => l.completed))
  return (
    <div className="stack-lg">
      <section className="card stack">
        <h2 className="h3">Воронка обучения</h2>
        <div className="funnel">
          {steps.map((s) => (
            <div key={s.t} className="funnel-row">
              <span>{s.t}</span>
              <span className="funnel-bar">
                <i style={{ width: `${Math.max(2, (s.v / base) * 100)}%` }} />
              </span>
              <span className="num r">
                <b>{s.v}</b> <span className="muted xs">{Math.round((s.v / base) * 100)}%</span>
              </span>
            </div>
          ))}
        </div>
        {f.worst && f.worst.lost > 0 && (
          <div className="alert alert-warn">
            <Icon name="alert" />
            <span>
              Больше всего учеников теряется перед уроком «<b>{f.worst.title}</b>»: минус {pl(f.worst.lost, 'человек', 'человека', 'человек')}. Возможно, урок стоит упростить или разбить на два.
            </span>
          </div>
        )}
      </section>
      <section className="card stack">
        <h2 className="h3">Прохождение по урокам</h2>
        <div className="stack-sm">
          {f.perLesson.map((l) => (
            <div key={l.id} className="hbar">
              <span className="ellipsis">
                <span className="muted num">{l.n}.</span> {l.title} {l.isStop && <span className="badge badge-warn">стоп</span>}
              </span>
              <span className="num small">{l.completed}</span>
              <span className="track">
                <i style={{ width: `${(l.completed / maxDone) * 100}%`, background: l.isStop ? 'var(--warn)' : 'var(--accent)' }} />
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
