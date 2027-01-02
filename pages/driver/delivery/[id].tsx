import { toast } from 'react-hot-toast'
import { useState, useCallback } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'
import { ArrowLeft, Check, Loader2, Navigation } from 'lucide-react'
import { DeliveryTimeline } from '../../../components/DeliveryTimeline'
import { useDataFetch } from '../../../hooks/useDataFetch'
import type { Delivery } from '../../../services/apiService'
import { promptAction } from '../../../services/notifications'
import { stopTime } from '../../../lib/stops'

function getGeoLocation(): Promise<{ latitude: number; longitude: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null)
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => resolve(null),
      { timeout: 10000, enableHighAccuracy: false }
    )
  })
}

export default function DriverDeliveryPage() {
  const router = useRouter()
  const { id } = router.query as { id: string }
  const [updating, setUpdating] = useState(false)

  const {
    data: delivery,
    loading,
    refetch,
  } = useDataFetch<Delivery | null>(
    async () => {
      if (!id) return null
      const res = await fetch(`/api/deliveries/${id}`)
      if (!res.ok) throw new Error('Failed to load delivery')
      return res.json()
    },
    null,
    [id]
  )

  const updateStatus = useCallback(
    async (status: string, notes?: string) => {
      if (!id || updating) return
      setUpdating(true)
      try {
        const geo = await getGeoLocation()
        const res = await fetch(`/api/deliveries/${id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status, notes, ...geo }),
        })
        if (!res.ok) {
          const err = await res.json()
          throw new Error(err.error || 'Failed to update')
        }
        await refetch()
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : 'Failed to update delivery')
      } finally {
        setUpdating(false)
      }
    },
    [id, updating, refetch]
  )

  const finished = !!delivery && ['delivered', 'failed', 'cancelled'].includes(delivery.status)
  const big =
    'flex min-h-16 w-full items-center justify-center gap-2.5 rounded-full text-xl font-semibold disabled:opacity-60'
  const due = delivery && stopTime(delivery.scheduledTime || delivery.estimatedArrival)
  const facts: [string, string][] = delivery
    ? [
        ['Bring', `${delivery.items} ${delivery.items === 1 ? 'item' : 'items'}`],
        ...(delivery.dropoffInstructions ? [['At the door', delivery.dropoffInstructions] as [string, string]] : []),
        ...(delivery.parkingInstructions ? [['Parking', delivery.parkingInstructions] as [string, string]] : []),
        ...(delivery.notes ? [['Notes', delivery.notes] as [string, string]] : []),
      ]
    : []

  return (
    <>
      <Head>
        <title>{delivery ? `${delivery.customer} | Stopline` : 'Stop | Stopline'}</title>
      </Head>
      <div className="min-h-dvh bg-deep text-white">
        <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-5 pb-8 pt-3">
          <button
            onClick={() => router.push('/dashboard')}
            className="-ml-1 flex min-h-12 items-center gap-2 self-start text-lg font-medium text-blue-200"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            Your stops
          </button>

          {(loading || !id) && !delivery ? (
            <div className="grid flex-1 place-items-center" role="status" aria-label="Loading this stop">
              <Loader2 className="h-8 w-8 animate-spin text-go" />
            </div>
          ) : !delivery ? (
            <div className="mt-10">
              <h1 className="text-4xl font-bold leading-none tracking-[-0.04em]">
                This stop isn&apos;t yours any more
              </h1>
              <p className="mt-3 text-lg text-blue-200">
                It may have gone to another driver, or the page didn&apos;t load. Go back to see your stops.
              </p>
            </div>
          ) : (
            <>
              <div className="mt-5">
                {due && !finished && <p className="text-lg text-blue-200">By {due}</p>}
                <h1 className="mb-3 mt-1.5 text-balance break-words text-[2.75rem] font-bold leading-[0.98] tracking-[-0.045em]">
                  {delivery.customer}
                </h1>
                <p className="text-[1.4rem] leading-snug tracking-[-0.015em]">{delivery.address}</p>
              </div>
              <dl className="my-7 grid gap-4">
                {facts.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-blue-300">{label}</dt>
                    <dd className="whitespace-pre-line text-xl font-medium leading-snug">{value}</dd>
                  </div>
                ))}
              </dl>
              <details className="mb-7">
                <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">
                  History
                </summary>
                <div className="mt-2 rounded-2xl bg-white p-5 text-slate-900">
                  <DeliveryTimeline key={delivery.status} deliveryId={delivery.id} />
                </div>
              </details>

              <div className="mt-auto grid gap-3">
                {finished ? (
                  <>
                    <p className="flex items-center gap-3 text-2xl font-bold" role="status">
                      {delivery.status === 'delivered' && <Check className="h-7 w-7 text-go" aria-hidden="true" />}
                      {delivery.status === 'delivered'
                        ? `Delivered${stopTime(delivery.completedTime) ? ` at ${stopTime(delivery.completedTime)}` : ''}`
                        : delivery.status === 'cancelled'
                          ? 'This stop was cancelled'
                          : 'The office knows about the problem'}
                    </p>
                    <button onClick={() => router.push('/dashboard')} className={`${big} bg-go text-deep`}>
                      Next stop
                    </button>
                  </>
                ) : (
                  <>
                    <a
                      href={`https://maps.google.com/?q=${encodeURIComponent(delivery.address)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${big} bg-deep-2`}
                    >
                      <Navigation className="h-5 w-5" aria-hidden="true" />
                      Directions
                    </a>
                    {delivery.status === 'pending' ? (
                      <button
                        onClick={() => updateStatus('picked-up')}
                        disabled={updating}
                        className={`${big} bg-go text-deep`}
                      >
                        {updating && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
                        Picked up
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={() => updateStatus('delivered')}
                          disabled={updating}
                          className={`${big} bg-go text-deep`}
                        >
                          {updating && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
                          Delivered
                        </button>
                        <button
                          onClick={async () => {
                            const notes = await promptAction('Tell the office in a few words.', '', 'What went wrong?')
                            if (notes) updateStatus('failed', notes)
                          }}
                          disabled={updating}
                          className="mx-auto min-h-12 px-4 text-lg font-semibold text-[#f2b8b1] underline underline-offset-4 disabled:opacity-60"
                        >
                          Something is wrong
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
