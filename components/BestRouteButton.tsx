import { useEffect, useState } from 'react'
import { Route } from 'lucide-react'
import BestRouteModal from './BestRouteModal'
import { menuItemClass } from './MoreMenu'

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
      <button type="button" className={menuItemClass} onClick={() => setIsOpen(true)}>
        <Route className="h-5 w-5" aria-hidden="true" />
        Best route
      </button>
      {isOpen && <BestRouteModal onClose={() => setIsOpen(false)} />}
    </>
  )
}
