import { GoogleRoutesError, planFastestOrder, RouteNotFoundError } from '../../lib/googleRoutes'

const answer = (body: object, ok = true, status = 200) => {
  const fetchMock = jest.fn(async (_url: string, _init: RequestInit) => ({ ok, status, json: async () => body }))
  global.fetch = fetchMock as unknown as typeof fetch
  return fetchMock
}

describe('planFastestOrder', () => {
  it('sends the start both ways with the stops in between, and returns Google’s order', async () => {
    const fetchMock = answer({ routes: [{ duration: '4200s', optimizedIntermediateWaypointIndex: [2, 0, 1] }] })
    await expect(planFastestOrder('key', 'Depot', ['A', 'B', 'C'])).resolves.toEqual({
      order: [2, 0, 1],
      drivingSeconds: 4200,
      unsure: [],
    })
    const init = fetchMock.mock.calls[0][1]
    expect(JSON.parse(String(init.body))).toEqual({
      origin: { address: 'Depot' },
      destination: { address: 'Depot' },
      intermediates: [{ address: 'A' }, { address: 'B' }, { address: 'C' }],
      travelMode: 'DRIVE',
      optimizeWaypointOrder: true,
    })
    const headers = init.headers as Record<string, string>
    expect(headers['X-Goog-Api-Key']).toBe('key')
    // Google refuses the request without this field in the mask.
    expect(headers['X-Goog-FieldMask']).toContain('routes.optimizedIntermediateWaypointIndex')
  })

  it('points out addresses Google was unsure about, including the first one', async () => {
    answer({
      routes: [{ duration: '60s', optimizedIntermediateWaypointIndex: [1, 0] }],
      geocodingResults: {
        intermediates: [{ partialMatch: true, intermediateWaypointRequestIndex: 1 }, { partialMatch: true }],
      },
    })
    await expect(planFastestOrder('key', 'Depot', ['A', 'B'])).resolves.toMatchObject({ unsure: [1, 0] })
  })

  it('names the stops that could not be found when there is no route', async () => {
    answer({
      geocodingResults: {
        origin: {},
        intermediates: [{}, { geocoderStatus: { code: 5 }, intermediateWaypointRequestIndex: 1 }],
      },
    })
    const error = await planFastestOrder('key', 'Depot', ['A', 'B']).catch((e) => e)
    expect(error).toBeInstanceOf(RouteNotFoundError)
    expect(error).toMatchObject({ start: false, stops: [1] })
  })

  it('refuses an order that skips or repeats a stop', async () => {
    answer({ routes: [{ duration: '60s', optimizedIntermediateWaypointIndex: [0, 0] }] })
    await expect(planFastestOrder('key', 'Depot', ['A', 'B'])).rejects.toBeInstanceOf(GoogleRoutesError)
  })

  it('passes on Google’s reason, and never throws a raw network error', async () => {
    answer({ error: { message: 'API key not valid.' } }, false, 400)
    await expect(planFastestOrder('key', 'Depot', ['A', 'B'])).rejects.toThrow('API key not valid.')
    global.fetch = jest.fn().mockRejectedValue(new TypeError('socket')) as unknown as typeof fetch
    await expect(planFastestOrder('key', 'Depot', ['A', 'B'])).rejects.toThrow('Google Maps could not be reached.')
  })
})
