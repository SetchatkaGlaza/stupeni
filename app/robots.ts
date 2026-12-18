import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, '')
  return { rules: { userAgent: '*', allow: '/', disallow: ['/learn', '/admin', '/checkout', '/pay', '/api', '/reset'] }, sitemap: `${base}/sitemap.xml` }
}
