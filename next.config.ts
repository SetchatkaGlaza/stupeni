import type { NextConfig } from 'next'

// Корень проекта задаём явно: иначе Next.js может принять за корень папку выше,
// если там случайно лежит свой package-lock.json (например, C:\Users\<имя>).
const root = process.cwd()

const nextConfig: NextConfig = {
  // dev: открываем HMR для локального адреса и превью-хоста
  allowedDevOrigins: ['127.0.0.1', 'localhost', '*.e2b.app'],
  // Docker и Amvera собирают автономный сервер (NEXT_OUTPUT=standalone в Dockerfile).
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  outputFileTracingRoot: root,
  // видео и материалы уроков лежат вне public/ и отдаются через API с проверкой доступа
  outputFileTracingIncludes: { '/api/**/*': ['./assets/**/*'], '/cert/**/*': ['./assets/fonts/**/*'] },
  // база и загрузки живут в DATA_DIR (том /data), в образ их не тащим
  outputFileTracingExcludes: { '*': ['./data/**/*', './tests/**/*', './docs/**/*', './scripts/**/*', '*.tsbuildinfo'] },
  serverExternalPackages: ['better-sqlite3'],
  turbopack: { root },
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false, serverActions: { bodySizeLimit: '2mb' } },
  images: {
    formats: ['image/avif', 'image/webp'],
    qualities: [70, 75, 85],
    deviceSizes: [390, 640, 828, 1080, 1280, 1600],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  async headers() {
    return [
      { source: '/(img|fonts)/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]
  },
}

export default nextConfig
