import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

export interface ShareLink {
  kind: 'invite' | 'reset'
  email: string
  path: string
}

/** Links the owner sends by hand, by text or chat. */
export function ShareLinks({ links }: { links: ShareLink[] }) {
  const [copied, setCopied] = useState('')
  return (
    <section className="mb-8 rounded-[22px] bg-tint p-5 sm:p-7">
      <h2 className="text-2xl font-bold tracking-tight text-slate-900">
        Send {links.length === 1 ? 'this link' : 'these links'}
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Text or message each link to that person only. Anyone with the link can set the password.
      </p>
      <ul className="mt-4 space-y-4">
        {links.map((link) => {
          const url = window.location.origin + link.path
          return (
            <li key={link.email}>
              <p className="text-sm font-medium text-slate-700">
                {link.kind === 'reset' ? 'Password reset' : 'Invitation'} for {link.email}
              </p>
              <div className="mt-1 flex gap-2">
                <input
                  readOnly
                  value={url}
                  aria-label={`Link for ${link.email}`}
                  onFocus={(event) => event.target.select()}
                  className="min-w-0 flex-1 min-h-12 rounded-[14px] border-2 border-slate-300 bg-white px-3 text-base text-slate-700"
                />
                <button
                  type="button"
                  aria-label={`Copy link for ${link.email}`}
                  onClick={() =>
                    navigator.clipboard.writeText(url).then(
                      () => setCopied(link.path),
                      () => undefined
                    )
                  }
                  className="inline-flex min-h-12 items-center gap-2 rounded-full bg-go px-5 font-semibold text-deep hover:bg-go-strong"
                >
                  {copied === link.path ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied === link.path ? 'Copied' : 'Copy'}
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
