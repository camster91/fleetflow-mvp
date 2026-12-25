/**
 * The one Google Maps call Best route needs: put a driver's stops in the fastest order.
 *
 * Google's Routes API takes plain addresses, so nothing has to be looked up or stored first. Google
 * bills one event per planned route (not per stop). The key comes from the platform owner's saved
 * settings (lib/mapsSettings.ts), never from env.
 */
const ROUTES_API = 'https://routes.googleapis.com/directions/v2:computeRoutes'
const TIMEOUT_MS = 15_000

/** Google's limit for one route. */
export const MAX_ROUTE_STOPS = 25

/** Google refused the request or could not be reached. `message` is Google's own wording, for the owner's page. */
export class GoogleRoutesError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GoogleRoutesError'
  }
}

/** Google answered, but some address could not be placed on a road. `stops` are positions in the list sent. */
export class RouteNotFoundError extends Error {
  constructor(
    public start: boolean,
    public stops: number[]
  ) {
    super('No route between these addresses')
    this.name = 'RouteNotFoundError'
  }
}

export interface PlannedRoute {
  /** Positions in the list sent, in the order to drive them. */
  order: number[]
  /** Driving time there and back, without time at each door. */
  drivingSeconds: number
  /** Positions of stops whose address Google only partly recognised, so it may have picked the wrong place. */
  unsure: number[]
}

interface GeocodedWaypoint {
  geocoderStatus?: { code?: number }
  partialMatch?: boolean
  intermediateWaypointRequestIndex?: number
}
interface ComputeRoutesResponse {
  routes?: Array<{ duration?: string; optimizedIntermediateWaypointIndex?: number[] }>
  geocodingResults?: { origin?: GeocodedWaypoint; intermediates?: GeocodedWaypoint[] }
  error?: { message?: string }
}

async function computeRoutes(apiKey: string, fieldMask: string, body: object): Promise<ComputeRoutesResponse> {
  let response: Response
  try {
    response = await fetch(ROUTES_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': fieldMask },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    throw new GoogleRoutesError('Google Maps could not be reached.')
  }
  const data = (await response.json().catch(() => ({}))) as ComputeRoutesResponse
  if (!response.ok) throw new GoogleRoutesError(data.error?.message || `Google Maps answered ${response.status}.`)
  return data
}

const isOrderOf = (order: number[] | undefined, count: number): order is number[] =>
  Array.isArray(order) && order.length === count && [...order].sort((a, b) => a - b).every((n, i) => n === i)

/** The fastest order to visit every address, leaving from `start` and coming back to it. */
export async function planFastestOrder(apiKey: string, start: string, addresses: string[]): Promise<PlannedRoute> {
  const data = await computeRoutes(
    apiKey,
    'routes.duration,routes.optimizedIntermediateWaypointIndex,geocodingResults',
    {
      origin: { address: start },
      destination: { address: start },
      intermediates: addresses.map((address) => ({ address })),
      travelMode: 'DRIVE',
      optimizeWaypointOrder: true,
    }
  )
  const looked = data.geocodingResults?.intermediates ?? []
  // Google leaves out zero values, so next to numbered answers a missing number is the first stop.
  const numbered = looked.some((waypoint) => waypoint.intermediateWaypointRequestIndex !== undefined)
  const positions = (match: (waypoint: GeocodedWaypoint) => boolean) =>
    looked.flatMap((waypoint, index) =>
      match(waypoint) ? [waypoint.intermediateWaypointRequestIndex ?? (numbered ? 0 : index)] : []
    )

  const route = data.routes?.[0]
  if (!route) {
    const failed = (waypoint?: GeocodedWaypoint) => Boolean(waypoint?.geocoderStatus?.code)
    throw new RouteNotFoundError(failed(data.geocodingResults?.origin), positions(failed))
  }
  const order = route.optimizedIntermediateWaypointIndex
  if (!isOrderOf(order, addresses.length)) throw new GoogleRoutesError('Google Maps sent back an incomplete route.')
  return {
    order,
    drivingSeconds: Math.round(Number.parseFloat(route.duration ?? '0')) || 0,
    unsure: positions((waypoint) => waypoint.partialMatch === true),
  }
}

/** Throws GoogleRoutesError unless the key can plan routes. Two fixed points in Toronto, no customer data. */
export async function checkRoutesKey(apiKey: string): Promise<void> {
  const point = (latitude: number, longitude: number) => ({ location: { latLng: { latitude, longitude } } })
  await computeRoutes(apiKey, 'routes.duration', {
    origin: point(43.6426, -79.3871),
    destination: point(43.6532, -79.3832),
    travelMode: 'DRIVE',
  })
}
