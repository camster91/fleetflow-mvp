import { useEffect, useRef, useState } from 'react'

interface ClipProps {
  src: string
  /** A smaller, upright cut for phones. */
  phoneSrc?: string
  /** Play one time when it comes into view and rest on the last picture, instead of going round. */
  once?: boolean
  className: string
}

/**
 * A short silent clip that fades in over its still picture once it is ready.
 * People who asked for less motion or less data keep the picture, and so does everyone if the clip fails.
 *
 * The file is loaded whole and played from memory: Safari only plays a video from a server that can send
 * it in parts, and Cloudflare's static files are always sent whole.
 */
export function Clip({ src, phoneSrc, once = false, className }: ClipProps) {
  const spot = useRef<HTMLDivElement>(null)
  const [video, setVideo] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
    const lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!spot.current || !('IntersectionObserver' in window) || lessMotion || connection?.saveData) return

    const stop = new AbortController()
    let url: string | null = null
    const load = async () => {
      const file = phoneSrc && window.matchMedia('(max-width: 767px)').matches ? phoneSrc : src
      try {
        const response = await fetch(file, { signal: stop.signal })
        if (!response.ok) return
        const clip = await response.blob()
        if (stop.signal.aborted) return
        url = URL.createObjectURL(clip)
        setVideo(url)
      } catch {
        // The still picture stays.
      }
    }
    const watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        watcher.disconnect()
        void load()
      },
      once ? { threshold: 0.4 } : { rootMargin: '400px' }
    )
    watcher.observe(spot.current)

    return () => {
      watcher.disconnect()
      stop.abort()
      if (url) URL.revokeObjectURL(url)
      setVideo(null)
      setPlaying(false)
    }
  }, [src, phoneSrc, once])

  return (
    <div ref={spot} className="absolute inset-0" aria-hidden="true">
      {video && (
        <video
          src={video}
          className={`${className} transition-opacity duration-700 ${playing ? '' : 'opacity-0'}`}
          onPlaying={() => setPlaying(true)}
          autoPlay
          muted
          loop={!once}
          playsInline
        />
      )}
    </div>
  )
}
