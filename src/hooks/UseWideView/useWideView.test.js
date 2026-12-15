import { act, renderHook } from '@testing-library/react'

import useWideView from './useWideView'

const original = window.matchMedia

const fakeMedia = (matches) => {
  const listeners = new Set()
  const media = {
    matches,
    addEventListener: jest.fn((type, listener) => listeners.add(listener)),
    removeEventListener: jest.fn((type, listener) =>
      listeners.delete(listener),
    ),
  }
  window.matchMedia = jest.fn(() => media)
  const flip = (next) => {
    media.matches = next
    listeners.forEach((listener) => listener())
  }
  return { media, flip }
}

afterEach(() => {
  window.matchMedia = original
})

test('asks for the wide view and follows it as the window resizes', () => {
  const { media, flip } = fakeMedia(false)
  const { result, unmount } = renderHook(() => useWideView())

  expect(window.matchMedia).toHaveBeenCalledWith(
    'screen and (min-width: 901px)',
  )
  expect(result.current).toBe(false)

  act(() => flip(true))
  expect(result.current).toBe(true)

  unmount()
  expect(media.removeEventListener).toHaveBeenCalledWith(
    'change',
    media.addEventListener.mock.calls[0][1],
  )
})

test('stays narrow where the browser cannot answer', () => {
  window.matchMedia = undefined
  const { result, unmount } = renderHook(() => useWideView())

  expect(result.current).toBe(false)
  unmount()
})
