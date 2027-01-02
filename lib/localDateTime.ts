const two = (value: number) => String(value).padStart(2, '0')

/** A saved moment as the date and time boxes show it, in this person's own time zone. */
export function toDateAndTime(value?: string | null): { date: string; time: string } {
  const at = value ? new Date(value) : null
  if (!at || Number.isNaN(at.getTime())) return { date: '', time: '' }
  return {
    date: `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`,
    time: `${two(at.getHours())}:${two(at.getMinutes())}`,
  }
}

/**
 * The boxes back to an exact moment. The server runs on UTC, so sending "15:00" without a zone would move the
 * stop by several hours.
 */
export function fromDateAndTime(date: string, time: string): string {
  if (!date || !time) return ''
  const at = new Date(`${date}T${time}`)
  return Number.isNaN(at.getTime()) ? '' : at.toISOString()
}
