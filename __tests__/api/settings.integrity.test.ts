import { readFileSync } from 'fs'
import { join } from 'path'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

describe('settings API integrity controls', () => {
  const profile = read('pages/api/settings/profile.ts')

  it('protects profile writes', () => {
    const source = profile
    expect(source).toContain("req.method === 'PUT' && !assertSameOrigin(req, res)")
    expect(source).toContain("rateLimitMiddleware(req, res, 'api', `settings:${userId}`)")
    expect(source).toContain('parseStoredPreferences')
    expect(source).toContain("res.setHeader('Cache-Control', 'private, no-store')")
  })

  it('does not return the raw serialized preference column', () => {
    expect(profile).toContain('const safeUser = {')
    expect(profile).not.toContain('notificationPreferences: user.notificationPreferences')
    expect(profile).toContain('return { user: safeUser, prefs }')
  })

  it('offers no photo upload, because photos cannot be saved', () => {
    const page = read('pages/settings/profile.tsx')

    expect(page).not.toContain('body: JSON.stringify({ image: dataUrl })')
    expect(page).not.toMatch(/photo|upload/i)
  })
})
