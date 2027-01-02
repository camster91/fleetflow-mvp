import { dayInWords, groupStops, stopKind } from '../../lib/stops'
import { fromDateAndTime, toDateAndTime } from '../../lib/localDateTime'
import { daysOverdue, overdueTasks } from '../../lib/maintenanceDue'
import type { Delivery } from '../../lib/fleet'

const now = new Date('2027-01-05T10:00:00')
const at = (time: string) => new Date(`2027-01-05T${time}:00`).toISOString()
const stop = (id: string, more: Record<string, unknown> = {}) =>
  ({ id, customer: id, address: '', status: 'pending', driver: 'Sam', items: 1, progress: 0, ...more }) as Delivery

describe('stopKind', () => {
  it.each([
    ['planned', {}],
    ['open', { driver: '' }],
    ['road', { status: 'in-transit' }],
    ['road', { status: 'picked-up' }],
    ['late', { scheduledTime: at('09:30') }],
    ['late', { status: 'delayed' }],
    ['problem', { status: 'failed', driver: '' }],
    ['done', { status: 'delivered', scheduledTime: at('08:00') }],
    ['cancelled', { status: 'cancelled' }],
  ])('%s', (kind, more) => {
    expect(stopKind(stop('a', more), now.getTime())).toBe(kind)
  })

  it('gives a stop ten minutes before calling it late', () => {
    expect(stopKind(stop('a', { scheduledTime: at('09:52') }), now.getTime())).toBe('planned')
  })
})

it('groups the day with problems first, then late stops, then the ones without a driver', () => {
  const groups = groupStops(
    [
      stop('no driver', { driver: '' }),
      stop('late', { scheduledTime: at('09:00') }),
      stop('problem', { status: 'failed' }),
      stop('on the way', { status: 'in-transit' }),
      stop('this afternoon', { scheduledTime: at('15:00') }),
      stop('tomorrow', { scheduledTime: new Date('2027-01-06T09:00:00').toISOString() }),
    ],
    now
  )
  const ids = (list: Delivery[]) => list.map(({ id }) => id)
  expect(ids(groups.needsYou)).toEqual(['problem', 'late', 'no driver'])
  expect(ids(groups.onTheWay)).toEqual(['on the way'])
  expect(ids(groups.upNext)).toEqual(['this afternoon'])
  expect(ids(groups.later)).toEqual(['tomorrow'])
})

describe('dayInWords', () => {
  it.each([
    [
      'Two stops need a driver. One is running late.',
      [stop('a', { driver: '' }), stop('b', { driver: '' }), stop('c', { status: 'delayed' })],
      0,
    ],
    ['One stop is running late.', [stop('a', { status: 'delayed' })], 0],
    ['All good. One stop to go.', [stop('a')], 3],
    ['Everything is delivered.', [], 3],
    ['Nothing planned for today.', [], 0],
  ])('%s', (words, stops, done) => {
    expect(dayInWords(stops, done, now)).toBe(words)
  })
})

describe('local date and time', () => {
  it('survives a round trip, so editing a stop never moves it', () => {
    const saved = fromDateAndTime('2027-03-02', '15:00')
    expect(saved).toMatch(/Z$/)
    expect(toDateAndTime(saved)).toEqual({ date: '2027-03-02', time: '15:00' })
  })

  it('is empty for no time and for nonsense', () => {
    expect(fromDateAndTime('2027-03-02', '')).toBe('')
    expect(toDateAndTime(null)).toEqual({ date: '', time: '' })
    expect(toDateAndTime('soon')).toEqual({ date: '', time: '' })
  })
})

it('counts maintenance as overdue from the day after it was due', () => {
  const task = (dueDate: string, completed = false) =>
    ({ id: dueDate, vehicle: 'Van', type: 'Oil', priority: 'low', dueDate, completed }) as const
  const tasks = [task('2027-01-04'), task('2027-01-05'), task('2027-01-01', true)]
  expect(overdueTasks(tasks, '2027-01-05').map(({ id }) => id)).toEqual(['2027-01-04'])
  expect(daysOverdue(task('2027-01-02'), '2027-01-05')).toBe(3)
})
