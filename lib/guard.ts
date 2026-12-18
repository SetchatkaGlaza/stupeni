// Проверка доступа к уроку для API (видео, материалы, прогресс).
import { isStaff, type User } from './auth'
import { courseById, lessonById, progressFor, type Course, type Lesson } from './school'

export type Guard = { ok: true; lesson: Lesson; course: Course } | { ok: false; status: 401 | 403 | 404; error: string }

export function lessonGuard(user: User | null, lessonId: number): Guard {
  const lesson = Number.isInteger(lessonId) ? lessonById(lessonId) : null
  if (!lesson) return { ok: false, status: 404, error: 'Урок не найден' }
  const course = courseById(lesson.course_id)!
  if (!user) return { ok: false, status: 401, error: 'Войдите в аккаунт' }
  if (isStaff(user)) return { ok: true, lesson, course }
  if (!course.published) return { ok: false, status: 404, error: 'Урок не найден' }
  const pr = progressFor(user.id, course)
  if (!pr.states.get(lesson.id)?.open) return { ok: false, status: 403, error: 'Нет доступа к уроку' }
  return { ok: true, lesson, course }
}
