import { useEffect, useState } from 'react'
import { Route } from 'lucide-react'
import BestRouteModal from './BestRouteModal'
import { Button } from './ui/Button'

/** Opens Best route. Shows only once the Stopline owner has saved a Google Maps key. */
export default function BestRouteButton() {
  const [ready, setReady] = useState(false)
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    fetch('/api/routes')
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setReady(data?.ready === true))
      .catch(() => setReady(false))
  }, [])

  if (!ready) return null
  return (
    <>
      <Button variant="outline" size="sm" iconLeft={<Route className="h-4 w-4" />} onClick={() => setIsOpen(true)}>
        Best route
      </Button>
      {isOpen && <BestRouteModal onClose={() => setIsOpen(false)} />}
    </>
  )
}
