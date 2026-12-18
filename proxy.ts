// Кабинет и админка без cookie сессии — сразу на вход (настоящая проверка сессии в lib/session.ts).
import { NextResponse, type NextRequest } from 'next/server'

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl
  if (!req.cookies.has('stupeni_session')) {
    const url = req.nextUrl.clone()
    url.pathname = '/login'
    url.search = `?next=${encodeURIComponent(pathname + search)}`
    return NextResponse.redirect(url)
  }
  return NextResponse.next()
}

export const config = { matcher: ['/learn/:path*', '/admin/:path*', '/checkout/:path*'] }
