/** Where Stopline is live today. Used when NEXTAUTH_URL (or APP_URL) is not set, e.g. during the build. */
export const LIVE_SITE_URL = 'https://fleetvera.camster915391.workers.dev'

/**
 * The app's public address, without a trailing slash, for links that must be absolute (share images,
 * robots.txt, sitemap). Reads the same NEXTAUTH_URL / APP_URL setting the origin checks use.
 */
export function siteUrl(env: Record<string, string | undefined> = process.env): string {
  const configured = (env.NEXTAUTH_URL || env.APP_URL)?.trim()
  if (configured) {
    try {
      const url = new URL(configured)
      if (url.protocol === 'https:' || url.protocol === 'http:') return url.origin
    } catch {
      /* fall back below */
    }
  }
  return LIVE_SITE_URL
}

/** Public pages worth listing for search engines. Everything else needs a sign-in or a private link. */
export const PUBLIC_PATHS = ['/', '/auth/signup', '/auth/login']

/** Signed-in areas and one-time link pages that search engines should skip. */
const PRIVATE_PATHS = [
  '/api/',
  '/dashboard',
  '/vehicles',
  '/deliveries',
  '/maintenance',
  '/clients',
  '/team',
  '/settings',
  '/driver',
  '/set-password',
  '/accept-invite',
  '/auth/error',
  '/unauthorized',
]

export function robotsTxt(base: string): string {
  const disallow = PRIVATE_PATHS.map((p) => `Disallow: ${p}`)
  return ['User-agent: *', 'Allow: /', ...disallow, '', `Sitemap: ${base}/sitemap.xml`, ''].join('\n')
}

export function sitemapXml(base: string): string {
  const urls = PUBLIC_PATHS.map((p) => `  <url><loc>${base}${p}</loc></url>`)
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n')
}
