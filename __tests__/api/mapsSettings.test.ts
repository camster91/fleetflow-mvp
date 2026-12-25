import { createMocks } from 'node-mocks-http'

jest.mock('@/lib/apiAuth', () => ({
  assertSameOrigin: jest.fn(() => true),
  requireSession: jest.fn(async () => ({ user: { id: 'u1' } })),
}))
jest.mock('@/lib/billing', () => ({ isPlatformOwner: jest.fn(async () => true) }))
jest.mock('@/lib/rateLimit', () => ({ rateLimitMiddleware: jest.fn(async () => true) }))
jest.mock('@/lib/googleRoutes', () => ({
  ...jest.requireActual('@/lib/googleRoutes'),
  checkRoutesKey: jest.fn(async () => undefined),
}))
jest.mock('@/lib/mapsSettings', () => ({
  ...jest.requireActual('@/lib/mapsSettings'),
  loadMapsKey: jest.fn(async () => null),
  saveMapsKey: jest.fn(async () => undefined),
  clearMapsKey: jest.fn(async () => undefined),
}))
jest.mock('@/lib/prisma', () => ({ prisma: {} }))

import handler from '@/pages/api/settings/maps'
import { isPlatformOwner } from '@/lib/billing'
import { checkRoutesKey, GoogleRoutesError } from '@/lib/googleRoutes'
import { saveMapsKey } from '@/lib/mapsSettings'

const KEY = 'maps-key-for-tests-only-1234'
const put = async (apiKey: string) => {
  const { req, res } = createMocks({ method: 'PUT', body: { apiKey } })
  await handler(req as never, res as never)
  return { status: res._getStatusCode(), raw: res._getData(), body: res._getJSONData() }
}

describe('/api/settings/maps', () => {
  beforeEach(() => jest.clearAllMocks())

  it('checks the key with Google, saves it, and never sends it back', async () => {
    const { status, raw, body } = await put(KEY)
    expect(status).toBe(200)
    expect(checkRoutesKey).toHaveBeenCalledWith(KEY)
    expect(saveMapsKey).toHaveBeenCalledWith(KEY, 'u1')
    expect(body).toEqual({ keySet: true, keyHint: '…1234' })
    expect(raw).not.toContain(KEY)
  })

  it('does not save a key Google refuses', async () => {
    ;(checkRoutesKey as jest.Mock).mockRejectedValueOnce(new GoogleRoutesError('API key not valid.'))
    const { status, body } = await put(KEY)
    expect(status).toBe(400)
    expect(body.error).toBe('Google said: API key not valid.')
    expect(saveMapsKey).not.toHaveBeenCalled()
  })

  it('is only for the Stopline owner', async () => {
    ;(isPlatformOwner as jest.Mock).mockResolvedValueOnce(false)
    expect((await put(KEY)).status).toBe(403)
    expect(saveMapsKey).not.toHaveBeenCalled()
  })
})
