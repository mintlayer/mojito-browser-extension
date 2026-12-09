import { act, renderHook } from '@testing-library/react'

import useUnlockRoute from './useUnlockRoute'

const dashboard = { pathname: '/dashboard', state: null }
const login = { pathname: '/', state: null }
const approval = {
  pathname: '/wallet/Mintlayer/sign-challenge',
  state: { action: 'signChallenge', request: { requestId: 'r1' } },
}

const setup = (initialProps) => {
  const navigate = jest.fn()
  const onLock = jest.fn()
  const hook = renderHook(
    (props) => useUnlockRoute({ navigate, onLock, ...props }),
    { initialProps },
  )
  const nextAfterUnlock = () => hook.result.current[0]
  return { ...hook, navigate, onLock, nextAfterUnlock }
}

test('stays where it is while the wallet has not locked', () => {
  const { navigate, onLock, nextAfterUnlock } = setup({
    lockedAt: null,
    location: dashboard,
  })

  expect(navigate).not.toHaveBeenCalled()
  expect(onLock).not.toHaveBeenCalled()
  expect(nextAfterUnlock()).toBeNull()
})

test('goes to the login screen once the wallet locks', () => {
  const { rerender, navigate, onLock, nextAfterUnlock } = setup({
    lockedAt: null,
    location: dashboard,
  })

  rerender({ lockedAt: 1000, location: dashboard })

  expect(onLock).toHaveBeenCalledTimes(1)
  expect(navigate).toHaveBeenCalledTimes(1)
  expect(navigate).toHaveBeenCalledWith('/', { replace: true })
  expect(nextAfterUnlock()).toBeNull()
})

test('comes back to the approval it was showing once unlocked', () => {
  const { rerender, navigate, nextAfterUnlock } = setup({
    lockedAt: null,
    location: approval,
  })

  rerender({ lockedAt: 1000, location: approval })

  expect(navigate).toHaveBeenCalledWith('/', { replace: true })
  expect(nextAfterUnlock()).toEqual({
    route: approval.pathname,
    state: approval.state,
  })

  rerender({ lockedAt: 1000, location: login })
  expect(nextAfterUnlock()).not.toBeNull()

  rerender({ lockedAt: 1000, location: approval })
  expect(nextAfterUnlock()).toBeNull()
})

test('forgets a route it was given once that route opens', () => {
  const { rerender, result, nextAfterUnlock } = setup({
    lockedAt: null,
    location: login,
  })
  const target = { route: '/connect', state: { action: 'connect' } }

  act(() => {
    result.current[1](target)
  })
  expect(nextAfterUnlock()).toBe(target)

  rerender({ lockedAt: null, location: { pathname: '/connect', state: {} } })
  expect(nextAfterUnlock()).toBeNull()
})

test('goes to the login screen once per lock, and again on the next lock', () => {
  const { rerender, navigate, onLock } = setup({
    lockedAt: null,
    location: dashboard,
  })

  rerender({ lockedAt: 1000, location: dashboard })
  rerender({ lockedAt: 1000, location: login })
  expect(navigate).toHaveBeenCalledTimes(1)

  rerender({ lockedAt: 2000, location: dashboard })
  expect(navigate).toHaveBeenCalledTimes(2)
  expect(onLock).toHaveBeenCalledTimes(2)
})

test('a page that mounts after a lock does not move', () => {
  const { navigate, onLock, nextAfterUnlock } = setup({
    lockedAt: 1000,
    location: approval,
  })

  expect(navigate).not.toHaveBeenCalled()
  expect(onLock).not.toHaveBeenCalled()
  expect(nextAfterUnlock()).toBeNull()
})

test('keeps a route it was given while another route opens', () => {
  const { rerender, result, nextAfterUnlock } = setup({
    lockedAt: null,
    location: login,
  })
  const target = { route: '/connect', state: { action: 'connect' } }

  act(() => {
    result.current[1](target)
  })
  rerender({
    lockedAt: null,
    location: { pathname: '/set-account-password', state: null },
  })

  expect(nextAfterUnlock()).toBe(target)
})
