/** A pretend Google Routes API for the test copy. Places come from the street number, so nothing is real. */
type Spot = [east: number, north: number]
interface Waypoint {
  address?: string
}

const SPOTS: Record<number, Spot> = {
  1: [0, 0],
  12: [1, 6],
  48: [7, 2],
  230: [2, 2],
  77: [6, 6],
  905: [8, 4],
  16: [3, 7],
  340: [4, 1],
}
const SECONDS_PER_KM = 180
/** Trying every order is quick up to here; longer lists go to the nearest stop next. */
const TRY_EVERY_ORDER = 8

function spot({ address = '' }: Waypoint): Spot {
  const number = Number.parseInt(address, 10) || 0
  return SPOTS[number] ?? [number % 9, (number * 7) % 8]
}
const between = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1])

function fastest(start: Spot, stops: Spot[]): { order: number[]; km: number } {
  const all = stops.map((_, index) => index)
  if (stops.length > TRY_EVERY_ORDER) {
    const order: number[] = []
    let at = start
    let km = 0
    for (let left = all; left.length; left = left.filter((index) => index !== order.at(-1))) {
      const next = left.reduce((a, b) => (between(at, stops[b]) < between(at, stops[a]) ? b : a))
      km += between(at, stops[next])
      at = stops[next]
      order.push(next)
    }
    return { order, km: km + between(at, start) }
  }
  let best = { order: all, km: Infinity }
  const visit = (left: number[], order: number[], at: Spot, km: number) => {
    if (km >= best.km) return
    if (!left.length) {
      const total = km + between(at, start)
      if (total < best.km) best = { order, km: total }
      return
    }
    for (const next of left) {
      visit(
        left.filter((index) => index !== next),
        [...order, next],
        stops[next],
        km + between(at, stops[next])
      )
    }
  }
  visit(all, [], start, 0)
  return best
}

export async function pretendGoogle(request: Request): Promise<Response> {
  const body = (await request.json()) as { origin: Waypoint; intermediates?: Waypoint[] }
  const stops = body.intermediates
  if (!stops) return Response.json({ routes: [{ duration: '300s' }] })
  const lost = stops.map((stop) => /nowhere/i.test(stop.address ?? ''))
  const geocodingResults = {
    intermediates: stops.map((stop, index) => ({
      intermediateWaypointRequestIndex: index,
      ...(lost[index] ? { geocoderStatus: { code: 5 } } : {}),
      ...(/toronto/i.test(stop.address ?? '') ? {} : { partialMatch: true }),
    })),
  }
  if (lost.includes(true)) return Response.json({ geocodingResults })
  const { order, km } = fastest(spot(body.origin), stops.map(spot))
  return Response.json({
    routes: [{ duration: `${Math.round(km * SECONDS_PER_KM)}s`, optimizedIntermediateWaypointIndex: order }],
    geocodingResults,
  })
}
