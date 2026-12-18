import type { Metadata, Viewport } from 'next'
import { ToastHost } from '@/components/client'
import { themeScript } from '@/components/theme'
import { setting } from '@/lib/db'
import './globals.css'
import './home.css'
import './course.css'
import './game.css'
import './features.css'
import './theme.css'

export async function generateMetadata(): Promise<Metadata> {
  const school = setting('school_name', 'Ступени')
  const base = process.env.PUBLIC_URL || 'http://localhost:3000'
  return {
    metadataBase: new URL(base),
    title: { default: `${school}: онлайн-школа практических навыков`, template: `%s · ${school}` },
    description: 'Курсы по мобильной фотографии, Figma, Excel, нейросетям и английскому. Короткие уроки, задания с проверкой куратором и сертификат.',
    openGraph: { type: 'website', locale: 'ru_RU', siteName: school, images: ['/img/courses/photo.jpg'] },
    icons: { icon: '/icon.svg' },
  }
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f5f1' },
    { media: '(prefers-color-scheme: dark)', color: '#0e0f12' },
  ],
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <a href="#main" className="skip">
          К содержимому
        </a>
        <ToastHost>{children}</ToastHost>
      </body>
    </html>
  )
}
