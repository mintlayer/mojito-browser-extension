import { act, renderHook } from '@testing-library/react'

import useVeil from './useVeil'

const setVisibility = (state) => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state,
  })
  document.dispatchEvent(new Event('visibilitychange'))
}

afterEach(() => setVisibility('visible'))

test('starts veiled, reveals on request and veils again when hidden', () => {
  const { result } = renderHook(() => useVeil())
  expect(result.current.revealed).toBe(false)

  act(() => result.current.reveal())
  expect(result.current.revealed).toBe(true)

  act(() => setVisibility('visible'))
  expect(result.current.revealed).toBe(true)

  act(() => setVisibility('hidden'))
  expect(result.current.revealed).toBe(false)
})

test('stops listening when it goes away', () => {
  const add = jest.spyOn(document, 'addEventListener')
  const remove = jest.spyOn(document, 'removeEventListener')
  const { unmount } = renderHook(() => useVeil())
  const [, listener] = add.mock.calls.find(
    ([type]) => type === 'visibilitychange',
  )

  unmount()

  expect(remove).toHaveBeenCalledWith('visibilitychange', listener)
  add.mockRestore()
  remove.mockRestore()
})
