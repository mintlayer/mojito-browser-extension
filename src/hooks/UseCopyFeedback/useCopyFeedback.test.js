import { act, renderHook } from '@testing-library/react'

import useCopyFeedback from './useCopyFeedback'

const writeText = jest.fn()

beforeEach(() => {
  jest.useFakeTimers()
  writeText.mockReset().mockResolvedValue(undefined)
  Object.assign(navigator, { clipboard: { writeText } })
})

afterEach(() => {
  jest.useRealTimers()
})

test('copies the text and says so for a while', async () => {
  const { result } = renderHook(() => useCopyFeedback(1000))

  await act(() => result.current.copy('tmt1abc'))
  expect(writeText).toHaveBeenCalledWith('tmt1abc')
  expect(result.current.copied).toBe(true)

  act(() => jest.advanceTimersByTime(999))
  expect(result.current.copied).toBe(true)
  act(() => jest.advanceTimersByTime(1))
  expect(result.current.copied).toBe(false)
})

test('starts the wait over when copied again', async () => {
  const { result } = renderHook(() => useCopyFeedback(1000))

  await act(() => result.current.copy('a'))
  act(() => jest.advanceTimersByTime(600))
  await act(() => result.current.copy('b'))
  act(() => jest.advanceTimersByTime(600))

  expect(result.current.copied).toBe(true)
})

test('never claims a copy the clipboard refused', async () => {
  writeText.mockRejectedValue(new Error('denied'))
  const { result } = renderHook(() => useCopyFeedback(1000))

  await act(() => result.current.copy('a'))

  expect(result.current.copied).toBe(false)
})

test('leaves no timer behind once gone', async () => {
  const { result, unmount } = renderHook(() => useCopyFeedback(1000))
  await act(() => result.current.copy('a'))
  const waiting = jest.getTimerCount()

  unmount()

  expect(jest.getTimerCount()).toBe(waiting - 1)
})
