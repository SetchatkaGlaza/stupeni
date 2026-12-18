// Тесты к урокам: проверка ответов, баллы, порог прохождения, лимит попыток.

export interface QuizQuestion {
  id: string
  text: string
  kind: 'single' | 'multi'
  options: string[]
  correct: number[]
  explain?: string
}

export interface Quiz {
  pass: number // порог в процентах
  attempts: number // 0 = без ограничений
  questions: QuizQuestion[]
}

export type Answers = Record<string, number[]>

export interface QuizResult {
  score: number
  passed: boolean
  correct: number
  total: number
  perQuestion: Record<string, boolean>
}

const same = (a: number[], b: number[]) => {
  const x = [...new Set(a)].sort((p, q) => p - q)
  const y = [...new Set(b)].sort((p, q) => p - q)
  return x.length === y.length && x.every((v, i) => v === y[i])
}

export function gradeQuiz(q: Quiz, answers: Answers): QuizResult {
  const perQuestion: Record<string, boolean> = {}
  let correct = 0
  for (const qq of q.questions) {
    const ok = same(answers[qq.id] ?? [], qq.correct)
    perQuestion[qq.id] = ok
    if (ok) correct++
  }
  const total = q.questions.length
  const score = total ? Math.round((correct / total) * 100) : 0
  return { score, passed: score >= q.pass, correct, total, perQuestion }
}

/** Вопросы без правильных ответов: то, что уходит в браузер до сдачи. */
export function publicQuiz(q: Quiz) {
  return { pass: q.pass, attempts: q.attempts, questions: q.questions.map(({ correct: _c, explain: _e, ...rest }) => rest) }
}

/** Проверка теста из конструктора в админке. Возвращает текст ошибки или null. */
export function validateQuiz(q: unknown): string | null {
  const x = q as Quiz
  if (!x || typeof x !== 'object' || !Array.isArray(x.questions)) return 'Некорректный формат теста'
  if (!x.questions.length) return 'Добавьте хотя бы один вопрос'
  if (!(x.pass >= 1 && x.pass <= 100)) return 'Порог прохождения: от 1 до 100%'
  if (!(x.attempts >= 0 && x.attempts <= 20)) return 'Попыток: от 0 (без ограничений) до 20'
  for (const [i, qq] of x.questions.entries()) {
    const n = i + 1
    if (!qq.text?.trim()) return `Вопрос ${n}: нет текста`
    if (!Array.isArray(qq.options) || qq.options.filter((o) => o.trim()).length < 2) return `Вопрос ${n}: нужно минимум два варианта`
    if (qq.options.some((o) => !o.trim())) return `Вопрос ${n}: есть пустой вариант ответа`
    if (!Array.isArray(qq.correct) || !qq.correct.length) return `Вопрос ${n}: отметьте правильный ответ`
    if (qq.correct.some((c) => c < 0 || c >= qq.options.length)) return `Вопрос ${n}: правильный ответ вне списка`
    if (qq.kind === 'single' && qq.correct.length !== 1) return `Вопрос ${n}: для одиночного выбора нужен ровно один правильный ответ`
  }
  return null
}

export function attemptsLeft(q: Quiz, used: number): number | null {
  return q.attempts ? Math.max(0, q.attempts - used) : null
}
