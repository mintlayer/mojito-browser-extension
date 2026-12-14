import { act, renderHook } from '@testing-library/react'

import { Account } from '@Entities'
import useHasPasskey from './useHasPasskey'

jest.mock('@Entities', () => ({
  __esModule: true,
  Account: { hasPasskey: jest.fn() },
}))

beforeEach(() => {
  jest.clearAllMocks()
})

test('tells whether the wallet has a passkey', async () => {
  Account.hasPasskey.mockResolvedValue(true)
  const { result } = renderHook(() => useHasPasskey(7))

  expect(result.current).toBe(false)
  await act(async () => {})

  expect(Account.hasPasskey).toHaveBeenCalledWith(7)
  expect(result.current).toBe(true)
})

test('says no for a wallet without one', async () => {
  Account.hasPasskey.mockResolvedValue(false)
  const { result } = renderHook(() => useHasPasskey(7))
  await act(async () => {})

  expect(result.current).toBe(false)
})

test('says no when the wallet cannot be read', async () => {
  Account.hasPasskey.mockRejectedValue(new Error('IndexedDB closed'))
  const { result } = renderHook(() => useHasPasskey(7))
  await act(async () => {})

  expect(result.current).toBe(false)
})

test('forgets a failed read that comes after it left', async () => {
  let fail
  Account.hasPasskey.mockReturnValue(
    new Promise((resolve, reject) => (fail = reject)),
  )
  const { result, unmount } = renderHook(() => useHasPasskey(7))
  unmount()
  await act(async () => fail(new Error('gone')))

  expect(result.current).toBe(false)
})

test.each([null, undefined])(
  'asks nothing without a wallet: %p',
  async (accountID) => {
    const { result } = renderHook(() => useHasPasskey(accountID))
    await act(async () => {})

    expect(Account.hasPasskey).not.toHaveBeenCalled()
    expect(result.current).toBe(false)
  },
)

test('keeps the answer of the wallet it shows when an older one comes late', async () => {
  let answerFirst
  Account.hasPasskey
    .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)))
    .mockResolvedValueOnce(true)
  const { result, rerender } = renderHook(({ id }) => useHasPasskey(id), {
    initialProps: { id: 7 },
  })
  rerender({ id: 8 })
  await act(async () => {})
  expect(result.current).toBe(true)

  await act(async () => answerFirst(false))

  expect(result.current).toBe(true)
})

test('does not trust an earlier answer once a later read fails', async () => {
  Account.hasPasskey
    .mockResolvedValueOnce(true)
    .mockReturnValueOnce(new Promise(() => {}))
    .mockRejectedValueOnce(new Error('IndexedDB closed'))
  const { result, rerender } = renderHook(({ id }) => useHasPasskey(id), {
    initialProps: { id: 7 },
  })
  await act(async () => {})
  expect(result.current).toBe(true)

  rerender({ id: 8 })
  rerender({ id: 7 })
  await act(async () => {})

  expect(result.current).toBe(false)
})

test('does not lend one wallet passkey to the next', async () => {
  let answerSecond
  Account.hasPasskey
    .mockResolvedValueOnce(true)
    .mockReturnValueOnce(new Promise((resolve) => (answerSecond = resolve)))
  const { result, rerender } = renderHook(({ id }) => useHasPasskey(id), {
    initialProps: { id: 7 },
  })
  await act(async () => {})
  expect(result.current).toBe(true)

  rerender({ id: 8 })
  expect(result.current).toBe(false)

  await act(async () => answerSecond(false))
  expect(result.current).toBe(false)

  rerender({ id: null })
  expect(result.current).toBe(false)
})

test('forgets an answer that comes after it left', async () => {
  let answer
  Account.hasPasskey.mockReturnValue(
    new Promise((resolve) => (answer = resolve)),
  )
  const { result, unmount } = renderHook(() => useHasPasskey(7))
  unmount()
  await act(async () => answer(true))

  expect(result.current).toBe(false)
})

test('ignores the answer for a wallet it has moved away from', async () => {
  let answerFirst
  Account.hasPasskey
    .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)))
    .mockResolvedValueOnce(false)
  const { result, rerender } = renderHook(({ id }) => useHasPasskey(id), {
    initialProps: { id: 7 },
  })
  rerender({ id: 8 })
  await act(async () => {})
  await act(async () => answerFirst(true))

  expect(result.current).toBe(false)
})
