import { act, fireEvent, render } from '@testing-library/react'
import { Clip } from '../../components/marketing/Clip'

const clip = <Clip src="/site/load.mp4" phoneSrc="/site/load-phone.mp4" className="cover" />
const original = {
  fetch: global.fetch,
  matchMedia: window.matchMedia,
  observer: window.IntersectionObserver,
  create: URL.createObjectURL,
  revoke: URL.revokeObjectURL,
}
let comeCloser: () => void
const fetchClip = jest.fn()

/** Answers media queries: only the ones that contain one of these words are true. */
const screenIs = (...words: string[]) => {
  window.matchMedia = ((query: string) => ({ matches: words.some((word) => query.includes(word)) })) as never
}

beforeEach(() => {
  screenIs()
  fetchClip.mockReset().mockResolvedValue({ ok: true, blob: async () => new Blob(['clip']) })
  global.fetch = fetchClip
  URL.createObjectURL = () => 'blob:clip'
  URL.revokeObjectURL = jest.fn()
  comeCloser = () => {
    throw new Error('Nothing is being watched')
  }
  window.IntersectionObserver = class {
    constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
      comeCloser = () => callback([{ isIntersecting: true }])
    }
    observe() {}
    disconnect() {}
  } as never
})

afterAll(() => {
  global.fetch = original.fetch
  window.matchMedia = original.matchMedia
  window.IntersectionObserver = original.observer
  URL.createObjectURL = original.create
  URL.revokeObjectURL = original.revoke
})

test('loads the clip once it is close to the screen and shows it once it plays', async () => {
  const { container, unmount } = render(clip)
  expect(fetchClip).not.toHaveBeenCalled()

  await act(async () => comeCloser())
  expect(fetchClip.mock.calls[0][0]).toBe('/site/load.mp4')
  const video = container.querySelector('video')!
  expect(video).toHaveAttribute('src', 'blob:clip')
  expect(video).toHaveAttribute('loop')
  expect(video).toHaveClass('opacity-0')
  fireEvent.playing(video)
  expect(video).not.toHaveClass('opacity-0')

  unmount()
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:clip')
})

test('a clip that plays once does not go round', async () => {
  const { container } = render(<Clip src="/site/door.mp4" once className="cover" />)
  await act(async () => comeCloser())
  expect(container.querySelector('video')).not.toHaveAttribute('loop')
})

test('phones get the smaller clip', async () => {
  screenIs('max-width: 767px')
  render(clip)
  await act(async () => comeCloser())
  expect(fetchClip.mock.calls[0][0]).toBe('/site/load-phone.mp4')
})

test('the still picture stays for people who asked for less motion', () => {
  screenIs('prefers-reduced-motion')
  render(clip)
  expect(() => comeCloser()).toThrow('Nothing is being watched')
  expect(fetchClip).not.toHaveBeenCalled()
})

test.each([
  ['is missing', () => fetchClip.mockResolvedValue({ ok: false })],
  ['does not load', () => fetchClip.mockRejectedValue(new Error('offline'))],
])('the still picture stays when the clip %s', async (_name, arrange) => {
  arrange()
  const { container } = render(clip)
  await act(async () => comeCloser())
  expect(container.querySelector('video')).toBeNull()
})
