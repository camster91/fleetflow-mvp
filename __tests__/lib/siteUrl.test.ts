import { LIVE_SITE_URL, robotsTxt, sitemapXml, siteUrl } from '@/lib/siteUrl'

describe('siteUrl', () => {
  it('uses NEXTAUTH_URL without a path or trailing slash', () => {
    expect(siteUrl({ NEXTAUTH_URL: 'https://stopline.example/app/' })).toBe('https://stopline.example')
  })

  it('falls back to APP_URL, then the live address', () => {
    expect(siteUrl({ APP_URL: 'https://fleet.example.com' })).toBe('https://fleet.example.com')
    expect(siteUrl({})).toBe(LIVE_SITE_URL)
    expect(siteUrl({ NEXTAUTH_URL: 'not a url' })).toBe(LIVE_SITE_URL)
    expect(siteUrl({ NEXTAUTH_URL: 'javascript:alert(1)' })).toBe(LIVE_SITE_URL)
  })
})

describe('robots.txt and sitemap', () => {
  const base = 'https://stopline.example'

  it('keeps signed-in and one-time link pages out of search and points to the sitemap', () => {
    const robots = robotsTxt(base)
    expect(robots).toContain('Disallow: /dashboard')
    expect(robots).toContain('Disallow: /api/')
    expect(robots).toContain('Disallow: /set-password')
    expect(robots).not.toMatch(/^Disallow: \/$/m)
    expect(robots).toContain(`Sitemap: ${base}/sitemap.xml`)
  })

  it('lists only the public pages', () => {
    const xml = sitemapXml(base)
    expect(xml).toContain(`<loc>${base}/</loc>`)
    expect(xml).toContain(`<loc>${base}/auth/login</loc>`)
    expect(xml).toContain(`<loc>${base}/auth/signup</loc>`)
    expect(xml).toContain(`<loc>${base}/privacy</loc>`)
    expect(xml).toContain(`<loc>${base}/terms</loc>`)
    expect(xml).not.toContain('/dashboard')
  })
})
