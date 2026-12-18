import type { MetadataRoute } from 'next'
import { catalog } from '@/lib/school'

export const dynamic = 'force-dynamic'

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, '')
  return [
    { url: `${base}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${base}/courses`, changeFrequency: 'weekly', priority: 0.9 },
    ...catalog().map((c) => ({ url: `${base}/courses/${c.slug}`, changeFrequency: 'weekly' as const, priority: 0.8 })),
    { url: `${base}/offer` },
    { url: `${base}/privacy` },
  ]
}
