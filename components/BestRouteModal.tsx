import { useEffect, useState, type FormEvent } from 'react'
import FormModal from './FormModal'
import { Button } from './ui/Button'
import { Input, Select } from './ui/Input'
import { getDrivers, type DriverOption } from '../services/apiService'

interface Stop {
  id: string
  customer: string
  address: string
  stopOrder: number | null
}
interface RouteView {
  startAddress: string
  stops: Stop[]
  /** Only in the answer to planning. */
  drivingMinutes?: number
  checkAddresses?: string[]
}

export function drivingTime(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (!hours) return `${rest} min`
  return rest ? `${hours} h ${rest} min` : `${hours} h`
}

/** Pick a driver, press one button, and their stops for today are in the fastest order on their phone. */
export default function BestRouteModal({ onClose }: { onClose: () => void }) {
  const [drivers, setDrivers] = useState<DriverOption[] | null>(null)
  const [driverId, setDriverId] = useState('')
  const [startAddress, setStartAddress] = useState('')
  const [route, setRoute] = useState<RouteView | null>(null)
  const [error, setError] = useState<{ message: string; field?: string } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    getDrivers()
      .then((list) => {
        setDrivers(list)
        // With one driver there is nothing to pick.
        if (list.length === 1) setDriverId(list[0].id)
      })
      .catch(() => setError({ message: 'Your drivers could not be loaded. Close this and try again.' }))
  }, [])

  useEffect(() => {
    if (!driverId) return
    let current = true
    fetch(`/api/routes?driverId=${encodeURIComponent(driverId)}`)
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error)
        if (!current) return
        setRoute(data)
        setStartAddress((typed) => typed || data.startAddress)
      })
      .catch(() => current && setError({ message: 'The stops could not be loaded. Try again.' }))
    return () => {
      current = false
    }
  }, [driverId])

  const pickDriver = (id: string) => {
    setDriverId(id)
    setRoute(null)
    setError(null)
  }

  const send = async (url: string, init: RequestInit): Promise<RouteView | null> => {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...init })
      const data = await response.json()
      if (response.ok) return data
      setError({ message: data.error || 'That didn’t work. Try again.', field: data.field })
    } catch {
      setError({ message: 'Could not connect. Your stops are unchanged. Try again.' })
    } finally {
      setBusy(false)
    }
    return null
  }

  const plan = async (event: FormEvent) => {
    event.preventDefault()
    if (!driverId) return setError({ message: 'Pick a driver.', field: 'driverId' })
    if (!startAddress.trim())
      return setError({ message: 'Enter the address the driver leaves from.', field: 'startAddress' })
    const planned = await send('/api/routes', { method: 'POST', body: JSON.stringify({ driverId, startAddress }) })
    if (planned) setRoute(planned)
  }

  const undo = async () => {
    const url = `/api/routes?driverId=${encodeURIComponent(driverId)}`
    if (!(await send(url, { method: 'DELETE' }))) return
    const current = await send(url, {})
    if (current) setRoute(current)
  }

  const fieldError = (field: string) => (error?.field === field ? error.message : undefined)
  const planned = Boolean(route?.stops.some((stop) => stop.stopOrder !== null))
  const driverName = drivers?.find((driver) => driver.id === driverId)?.label

  return (
    <FormModal isOpen onClose={onClose} title="Best route">
      {drivers?.length === 0 ? (
        <p className="text-sm text-slate-600">Add a driver on the Team page first, then give them today’s stops.</p>
      ) : (
        <form onSubmit={plan} className="space-y-4" noValidate>
          <p className="text-sm text-slate-600">
            Puts today’s stops in the fastest driving order. It goes by driving time, not by due times.
          </p>
          <Select
            label="Driver"
            fullWidth
            value={driverId}
            onChange={(e) => pickDriver(e.target.value)}
            options={[
              { value: '', label: drivers ? 'Pick a driver' : 'Loading…' },
              ...(drivers ?? []).map((driver) => ({ value: driver.id, label: driver.label })),
            ]}
            error={fieldError('driverId')}
          />
          <Input
            label="Leaves from"
            fullWidth
            autoComplete="street-address"
            value={startAddress}
            onChange={(e) => setStartAddress(e.target.value)}
            placeholder="Street, city and postal code"
            helperText="The route also ends here. We remember it for next time."
            error={fieldError('startAddress')}
          />

          {error && !error.field && (
            <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
              {error.message}
            </p>
          )}
          {route?.drivingMinutes !== undefined && (
            <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              Done. About {drivingTime(route.drivingMinutes)} of driving, and {driverName || 'your driver'} sees this
              order now.
            </p>
          )}
          {route?.checkAddresses && route.checkAddresses.length > 0 && (
            <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Google wasn’t sure about the address for {route.checkAddresses.join(', ')}. Check that it has a city and
              postal code.
            </p>
          )}

          {route && route.stops.length > 0 && (
            <ol className="max-h-72 divide-y overflow-y-auto rounded-xl border border-slate-200">
              {route.stops.map((stop, index) => (
                <li key={stop.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="w-6 shrink-0 text-sm tabular-nums text-slate-500">{index + 1}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-900">{stop.customer}</span>
                    <span className="block truncate text-sm text-slate-600">{stop.address}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
          {route && route.stops.length === 0 && (
            <p className="text-sm text-slate-600">No stops for today. Give this driver a delivery first.</p>
          )}

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="submit" loading={busy} disabled={!route || route.stops.length < 2}>
              {planned ? 'Plan again' : 'Plan best route'}
            </Button>
            {planned && (
              <Button variant="ghost" onClick={undo} disabled={busy}>
                Undo
              </Button>
            )}
          </div>
        </form>
      )}
    </FormModal>
  )
}
