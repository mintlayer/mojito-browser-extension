import { renderHook } from '@testing-library/react'

import usePageLeaving from './usePageLeaving'

test('knows the page is staying until it is hidden for good', () => {
  const { result } = renderHook(() => usePageLeaving())
  expect(result.current.current).toBe(false)

  window.dispatchEvent(new Event('pagehide'))
  expect(result.current.current).toBe(true)
})

test('stops listening once it is gone', () => {
  const { result, unmount } = renderHook(() => usePageLeaving())
  const leaving = result.current
  unmount()

  window.dispatchEvent(new Event('pagehide'))
  expect(leaving.current).toBe(false)
})
