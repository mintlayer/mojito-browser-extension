import { createPendingRequests } from './pendingRequests'

test('a restored page may reuse a page ID without reviving its old approval or owning its callback', () => {
  jest.useFakeTimers()
  try {
    const pending = createPendingRequests()
    const first = pending.start(
      'same-id',
      setTimeout(() => {}, 1000),
      true,
    )
    expect(pending.ownsDelegation(first.token)).toBe(true)
    for (const entry of pending.currentDelegations()) pending.finish(entry)
    const restored = pending.start(
      'same-id',
      setTimeout(() => {}, 1000),
      true,
    )
    expect(restored.token).not.toBe(first.token)
    expect(pending.ownsDelegation(first.token)).toBe(false)
    expect(pending.finish(first)).toBe(false)
    expect(pending.ownsDelegation(restored.token)).toBe(true)
    expect(pending.finish(restored)).toBe(true)
    expect(pending.size()).toBe(0)
  } finally {
    jest.useRealTimers()
  }
})
