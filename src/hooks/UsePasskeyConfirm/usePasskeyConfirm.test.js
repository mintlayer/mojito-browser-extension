import { act, renderHook } from '@testing-library/react'

import { Account } from '@Entities'
import usePasskeyConfirm, { PASSKEY_FAILED } from './usePasskeyConfirm'

jest.mock('@Entities', () => ({
  __esModule: true,
  Account: { hasPasskey: jest.fn() },
}))

const renderConfirm = async (has) => {
  Account.hasPasskey.mockResolvedValue(has)
  const hook = renderHook(() => usePasskeyConfirm(7))
  await act(async () => {})
  return hook
}

test('confirms with the device when the wallet has a passkey', async () => {
  const { result } = await renderConfirm(true)
  expect(result.current.passkeyMode).toBe(true)
})

test('keeps to the password for a wallet without one', async () => {
  const { result } = await renderConfirm(false)
  expect(result.current.passkeyMode).toBe(false)

  act(() => result.current.toPasskey())
  expect(result.current.passkeyMode).toBe(false)
})

test('switches to the password and back to the device', async () => {
  const { result } = await renderConfirm(true)

  act(() => result.current.toPassword())
  expect(result.current.passkeyMode).toBe(false)

  act(() => result.current.toPasskey())
  expect(result.current.passkeyMode).toBe(true)
})

test('keeps the password choice to the wallet it was made for', async () => {
  Account.hasPasskey.mockResolvedValue(true)
  const { result, rerender } = renderHook(({ id }) => usePasskeyConfirm(id), {
    initialProps: { id: 7 },
  })
  await act(async () => {})
  act(() => result.current.toPassword())
  expect(result.current.passkeyMode).toBe(false)

  rerender({ id: 8 })
  await act(async () => {})

  expect(result.current.passkeyMode).toBe(true)
})

test('tells the user to fall back to the password', () => {
  expect(PASSKEY_FAILED).toBe(
    'Passkey unlock failed — use your password instead.',
  )
})
