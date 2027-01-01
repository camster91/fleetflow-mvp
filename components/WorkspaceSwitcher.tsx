import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'

interface Workspace {
  id: string
  name: string
  role: string
}

export function WorkspaceSwitcher() {
  const router = useRouter()
  const [workspaces, setWorkspaces] = useState<Workspace[]>([])
  const [activeTeamId, setActiveTeamId] = useState('')
  const [loading, setLoading] = useState(true)
  const [switching, setSwitching] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/api/team/workspaces')
      .then(async (response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!active || !data) return
        setWorkspaces(data.workspaces || [])
        setActiveTeamId(data.activeTeamId || (data.workspaces?.length === 1 ? data.workspaces[0].id : ''))
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [])

  const selectWorkspace = async (teamId: string) => {
    setActiveTeamId(teamId)
    setSwitching(true)
    const response = await fetch('/api/team/workspaces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teamId }),
    })
    if (response.ok) router.reload()
    else setSwitching(false)
  }

  if (loading || workspaces.length === 0) return null

  // One business: its name is enough. The picker is for people who work with several.
  if (workspaces.length === 1)
    return <p className="truncate text-blue-200 lg:px-2.5 lg:text-base">{workspaces[0].name}</p>

  return (
    <select
      aria-label="Workspace"
      value={activeTeamId}
      disabled={switching}
      onChange={(event) => selectWorkspace(event.target.value)}
      className="min-h-11 w-full max-w-44 rounded-xl border-0 bg-white px-3 text-base text-slate-900 disabled:opacity-60 lg:max-w-none"
    >
      {!activeTeamId && <option value="">Select workspace</option>}
      {workspaces.map((workspace) => (
        <option key={workspace.id} value={workspace.id}>
          {workspace.name}
        </option>
      ))}
    </select>
  )
}
