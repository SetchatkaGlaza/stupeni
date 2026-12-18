'use client'
import { useState } from 'react'
import { reviewAction } from '@/app/actions/learn'
import { ActionForm, Submit } from './client'
import { Icon } from './icons'

const LABELS = ['', 'Плохо', 'Так себе', 'Нормально', 'Хорошо', 'Отлично']

export function ReviewForm({ courseId, initial }: { courseId: number; initial?: { rating: number; text: string } | null }) {
  const [rating, setRating] = useState(initial?.rating ?? 0)
  const [hover, setHover] = useState(0)
  const [text, setText] = useState(initial?.text ?? '')
  const shown = hover || rating
  return (
    <ActionForm action={reviewAction} refresh toast>
      <input type="hidden" name="course" value={courseId} />
      <input type="hidden" name="rating" value={rating} />
      <div className="row" style={{ gap: 4 }} role="radiogroup" aria-label="Оценка" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} из 5`}
            className="btn-icon"
            style={{ border: 0, background: 'none', padding: 2, cursor: 'pointer', color: n <= shown ? '#f5a524' : 'var(--line-2)' }}
            onMouseEnter={() => setHover(n)}
            onClick={() => setRating(n)}
          >
            <Icon name="star" style={{ width: 28, height: 28, fill: n <= shown ? 'currentColor' : 'none', stroke: 'currentColor', strokeWidth: 1.6 }} />
          </button>
        ))}
        <span className="small muted" style={{ marginLeft: 8 }}>
          {LABELS[shown] ?? ''}
        </span>
      </div>
      <div className="field">
        <label htmlFor="rv-text">Отзыв</label>
        <textarea className="textarea" id="rv-text" name="text" rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Что понравилось, что получилось применить, что можно улучшить" />
        <span className="xs muted">{text.trim().length < 20 ? `Ещё ${20 - text.trim().length} симв. минимум` : `${text.trim().length} / 2000`}</span>
      </div>
      <div>
        <Submit className="btn btn-accent" disabled={!rating || text.trim().length < 20} pendingText="Отправляем…">
          {initial ? 'Обновить отзыв' : 'Опубликовать отзыв'}
        </Submit>
      </div>
    </ActionForm>
  )
}
