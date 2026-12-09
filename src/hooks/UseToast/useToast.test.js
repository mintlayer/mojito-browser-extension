import { act, renderHook } from '@testing-library/react'

import useToast, { TOAST_HOLD_MS } from './useToast'

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.useRealTimers()
})

test('holds a toast for a short while', () => {
  const { result } = renderHook(() => useToast())
  expect(result.current.toast).toBeNull()

  act(() => result.current.show('Copied'))
  expect(result.current.toast).toEqual({ message: 'Copied', key: 1 })

  act(() => jest.advanceTimersByTime(TOAST_HOLD_MS - 1))
  expect(result.current.toast).toEqual({ message: 'Copied', key: 1 })

  act(() => jest.advanceTimersByTime(1))
  expect(result.current.toast).toBeNull()
})

test('starts the hold again for a new toast', () => {
  const { result } = renderHook(() => useToast())

  act(() => result.current.show('One'))
  act(() => jest.advanceTimersByTime(TOAST_HOLD_MS - 100))
  act(() => result.current.show('Two'))
  expect(result.current.toast).toEqual({ message: 'Two', key: 2 })

  act(() => jest.advanceTimersByTime(TOAST_HOLD_MS - 1))
  expect(result.current.toast).toEqual({ message: 'Two', key: 2 })

  act(() => jest.advanceTimersByTime(1))
  expect(result.current.toast).toBeNull()
})

test('keeps the same show function between renders', () => {
  const { result, rerender } = renderHook(() => useToast())
  const first = result.current.show

  rerender()

  expect(result.current.show).toBe(first)
  expect(TOAST_HOLD_MS).toBe(1800)
})
