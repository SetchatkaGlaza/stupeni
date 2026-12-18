'use server'
import { redirect } from 'next/navigation'
import { done, errMessage, fail, int, str, type ActionState } from '@/lib/action'
import { createOrder, demoPay, orderById, quoteFor, startPayment } from '@/lib/orders'
import { tariffById } from '@/lib/school'
import { requireUser, siteUrl } from '@/lib/session'

/** Проверка промокода без создания заказа. */
export async function promoAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireUser()
  const t = tariffById(int(fd, 'tariff'))
  if (!t) return fail('Тариф не найден')
  const code = str(fd, 'code')
  if (!code) return fail('Введите промокод')
  const q = quoteFor(t, code)
  if (q.error) return fail(q.error)
  return done(`Промокод ${q.promo} применён`, { code: q.promo, discount: q.discount, total: q.total })
}

export async function checkoutAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser()
  if (fd.get('agree') !== 'on') return fail('Нужно согласие с условиями оферты')
  let url: string
  try {
    const o = createOrder(u.id, int(fd, 'tariff'), str(fd, 'code') || null)
    url = await startPayment(o, await siteUrl())
  } catch (e) {
    return fail(errMessage(e))
  }
  redirect(url)
}

export async function demoPayAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser()
  const id = str(fd, 'order')
  const r = demoPay(id, u.id, str(fd, 'card'), str(fd, 'exp'), str(fd, 'cvc'))
  if (!r.ok) return fail(r.error)
  const o = orderById(id)
  redirect(`/pay/return/${o!.id}`)
}
