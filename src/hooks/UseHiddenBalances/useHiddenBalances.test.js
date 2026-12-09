import { act, renderHook } from '@testing-library/react'

import useHiddenBalances from './useHiddenBalances'

beforeEach(() => {
  localStorage.clear()
})

test('shows balances until asked to hide them', () => {
  const { result } = renderHook(() => useHiddenBalances())

  expect(result.current.hidden).toBe(false)
})

test('remembers balances hidden earlier', () => {
  localStorage.setItem('hideBalances', 'true')

  const { result } = renderHook(() => useHiddenBalances())

  expect(result.current.hidden).toBe(true)
})

test('hides and shows balances, and keeps the choice', () => {
  const { result } = renderHook(() => useHiddenBalances())

  act(() => result.current.setHidden(true))
  expect(result.current.hidden).toBe(true)
  expect(localStorage.getItem('hideBalances')).toBe('true')

  act(() => result.current.setHidden(false))
  expect(result.current.hidden).toBe(false)
  expect(localStorage.getItem('hideBalances')).toBe('false')
})
