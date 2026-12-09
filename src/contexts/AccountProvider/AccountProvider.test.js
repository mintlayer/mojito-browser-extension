/**
 * Tests for the AccountProvider lock lifecycle: every lock path (manual
 * logout, 30-minute auto-lock expiry on a reopened page, and the in-page
 * inactivity interval for an OPEN page) clears the unlockedAccount registry
 * and revokes no dApp grant, while an unlock or a resumed session publishes
 * the wallet it opens to the background (which cannot read this
 * localStorage).
 *
 * jest.isolateModules gives each test a fresh provider module. The render
 * harness (react, the test renderer, the provider) is required INSIDE the
 * sandbox so hooks see a single react copy. RTL registers jest hooks at
 * require time — legal at module scope, but this sandbox require happens
 * inside a running test (jest-circus rejects hooks there) — so this copy
 * skips auto-cleanup (RTL_SKIP_AUTO_CLEANUP, deleted right after the require
 * so the flag cannot leak to other test files), and the module below hand-
 * manages the unmount and IS_REACT_ACT_ENVIRONMENT (what RTL's skipped
 * beforeAll would have set).
 */
const mockStampWalletAccount = jest.fn()
const mockGetItem = jest.fn()
const mockSetItem = jest.fn()
const mockRemoveItem = jest.fn()

jest.mock('@Browser', () => ({
  stampWalletAccount: (...args) => mockStampWalletAccount(...args),
}))

jest.mock('@Storage', () => ({
  LocalStorageService: {
    getItem: (...args) => mockGetItem(...args),
    setItem: (...args) => mockSetItem(...args),
    removeItem: (...args) => mockRemoveItem(...args),
  },
}))

// what RTL's skipped beforeAll would have set — React 19 needs it for act()
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let mountedCleanup = null
afterEach(() => {
  if (mountedCleanup) {
    mountedCleanup()
    mountedCleanup = null
  }
})

const loadAccountProvider = () => {
  let harness
  jest.isolateModules(() => {
    process.env.RTL_SKIP_AUTO_CLEANUP = 'true'
    const react = require('react')
    const { render, act, cleanup } = require('@testing-library/react')
    delete process.env.RTL_SKIP_AUTO_CLEANUP

    const { AccountContext, AccountProvider } = require('./AccountProvider')

    // Mounts the provider and captures its context value through a probe
    // child — the lock/logout functions are closures created inside the
    // component, so exercising them needs a real render.
    const captureContextValue = () => {
      let captured
      const Probe = () => {
        captured = react.useContext(AccountContext)
        return null
      }
      render(
        react.createElement(AccountProvider, null, react.createElement(Probe)),
      )
      return captured
    }

    // Same probe, but returns a LIVE accessor: captureContextValue returns
    // the mount-time snapshot, while this re-reads after act() has let the
    // provider re-render (needed for interval-driven state changes).
    const captureLiveContextValue = () => {
      let captured
      const Probe = () => {
        captured = react.useContext(AccountContext)
        return null
      }
      render(
        react.createElement(AccountProvider, null, react.createElement(Probe)),
      )
      return () => captured
    }

    mountedCleanup = cleanup
    const { LOGIN_TIMEOUT_MINUTES } = require('@Constants')
    harness = {
      captureContextValue,
      captureLiveContextValue,
      act,
      loginTimeoutMinutes: LOGIN_TIMEOUT_MINUTES,
    }
  })
  return harness
}

const unlockedAccount = (logoutDate) => ({
  addresses: 'addr',
  id: 'acc-1',
  name: 'Main',
  ...(logoutDate == null ? {} : { logoutDate }),
})

describe('AccountProvider lock and unlock', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('logout clears the registry and revokes nothing', () => {
    const { captureContextValue, act } = loadAccountProvider()
    const value = captureContextValue()

    act(() => {
      value.logout()
    })

    expect(mockRemoveItem).toHaveBeenCalledWith('unlockedAccount')
    expect(mockStampWalletAccount).not.toHaveBeenCalled()
  })

  it('an expired registry locks', () => {
    mockGetItem.mockReturnValue(unlockedAccount(Date.now() - 31 * 60 * 1000))
    const { captureContextValue, act } = loadAccountProvider()
    const value = captureContextValue()

    let unlocked
    act(() => {
      unlocked = value.isAccountUnlocked(false)
    })

    expect(unlocked).toBe(false)
    expect(mockRemoveItem).toHaveBeenCalledWith('unlockedAccount')
    expect(mockStampWalletAccount).not.toHaveBeenCalled()
  })

  it('a registry inside the timeout resumes and publishes its wallet again', () => {
    mockGetItem.mockReturnValue(unlockedAccount(Date.now() - 5 * 60 * 1000))
    const { captureContextValue, act } = loadAccountProvider()
    const value = captureContextValue()

    let unlocked
    act(() => {
      unlocked = value.isAccountUnlocked(false)
    })

    expect(unlocked).toBe(true)
    expect(mockRemoveItem).not.toHaveBeenCalled()
    expect(mockStampWalletAccount).toHaveBeenCalledWith('acc-1')
  })

  it('a registry without an idle clock fails closed and locks', () => {
    mockGetItem.mockReturnValue(unlockedAccount())
    const { captureContextValue, act } = loadAccountProvider()
    const value = captureContextValue()

    let unlocked
    act(() => {
      unlocked = value.isAccountUnlocked(false)
    })

    expect(unlocked).toBe(false)
    expect(mockRemoveItem).toHaveBeenCalledWith('unlockedAccount')
    expect(mockStampWalletAccount).not.toHaveBeenCalled()
  })

  it('unlocking stamps the idle clock and publishes the wallet', () => {
    const { captureContextValue, act } = loadAccountProvider()
    const value = captureContextValue()

    act(() => {
      value.setWalletInfo(['addr'], 'acc-1', 'Main')
    })

    const [registryKey, stored] = mockSetItem.mock.calls[0]
    expect(registryKey).toBe('unlockedAccount')
    expect(stored.logoutDate).toEqual(expect.any(Number))
    expect(mockStampWalletAccount).toHaveBeenCalledWith('acc-1')
  })

  it('pagehide stamps the idle clock', () => {
    mockGetItem.mockReturnValue(unlockedAccount())
    const { captureContextValue, act } = loadAccountProvider()
    captureContextValue()

    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })

    const [, stored] = mockSetItem.mock.calls.at(-1)
    expect(stored.logoutDate).toEqual(expect.any(Number))
  })

  it('pagehide without a session writes nothing', () => {
    mockGetItem.mockReturnValue(null)
    const { captureContextValue, act } = loadAccountProvider()
    captureContextValue()

    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })

    expect(mockSetItem).not.toHaveBeenCalled()
  })
})

// The in-page inactivity auto-lock: an OPEN page never fires pagehide, so a
// 30-second interval watches the idle clock and locks when it expires.
describe('AccountProvider open-page inactivity auto-lock', () => {
  const registryKey = 'unlockedAccount'
  let registryStore

  const seedRegistry = (logoutDate) =>
    registryStore.set(registryKey, unlockedAccount(logoutDate))

  beforeEach(() => {
    jest.resetAllMocks()
    jest.useFakeTimers()
    registryStore = new Map()
    mockGetItem.mockImplementation((key) => registryStore.get(key) ?? null)
    mockSetItem.mockImplementation((key, val) => registryStore.set(key, val))
    mockRemoveItem.mockImplementation((key) => registryStore.delete(key))
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('an open page auto-locks after 30 minutes without activity', () => {
    seedRegistry(Date.now() - 5 * 60 * 1000)
    const { captureLiveContextValue, act } = loadAccountProvider()
    const getValue = captureLiveContextValue()

    act(() => {
      jest.advanceTimersByTime(26 * 60 * 1000)
    })

    expect(mockRemoveItem).toHaveBeenCalledWith('unlockedAccount')
    expect(getValue().addresses).toBe('')
    expect(getValue().accountID).toBe('')
    expect(getValue().accountName).toBe('')
    expect(getValue().lockedAt).toBeNull()
  })

  it('user activity inside the window resets the timer: no lock until idle again', () => {
    const mountTime = Date.now()
    seedRegistry(mountTime)
    const { captureLiveContextValue, act } = loadAccountProvider()
    captureLiveContextValue()

    act(() => {
      jest.advanceTimersByTime(29 * 60 * 1000)
    })
    expect(mockRemoveItem).not.toHaveBeenCalled()

    act(() => {
      window.dispatchEvent(new Event('pointerdown'))
    })
    const [, stored] = mockSetItem.mock.calls.at(-1)
    expect(stored.logoutDate).toBe(mountTime + 29 * 60 * 1000)

    act(() => {
      jest.advanceTimersByTime(29 * 60 * 1000)
    })
    expect(mockRemoveItem).not.toHaveBeenCalled()

    act(() => {
      jest.advanceTimersByTime(29 * 60 * 1000 + 30 * 1000)
    })
    expect(mockRemoveItem).toHaveBeenCalledWith('unlockedAccount')
  })

  it('a page killed before any pagehide locks on reopen once its clock expires', () => {
    seedRegistry(Date.now() - 31 * 60 * 1000)
    const { captureLiveContextValue, act } = loadAccountProvider()
    const getValue = captureLiveContextValue()

    act(() => {
      jest.advanceTimersByTime(30 * 1000)
    })

    expect(mockRemoveItem).toHaveBeenCalledWith('unlockedAccount')
    expect(getValue().addresses).toBe('')
  })

  it('a locked page keeps ticking without locking again', () => {
    const { captureLiveContextValue, act } = loadAccountProvider()
    captureLiveContextValue()

    act(() => {
      jest.advanceTimersByTime(60 * 1000)
    })

    expect(mockRemoveItem).not.toHaveBeenCalled()
  })

  it('a reopen inside the timeout resumes and keeps its accrued idle clock', () => {
    seedRegistry(Date.now() - 20 * 60 * 1000)
    const { captureLiveContextValue, act } = loadAccountProvider()
    const getValue = captureLiveContextValue()

    let unlocked
    act(() => {
      unlocked = getValue().isAccountUnlocked(false)
    })
    expect(unlocked).toBe(true)

    act(() => {
      jest.advanceTimersByTime(9 * 60 * 1000)
    })
    expect(mockRemoveItem).not.toHaveBeenCalled()

    act(() => {
      jest.advanceTimersByTime(10 * 60 * 1000)
    })
    expect(mockRemoveItem).toHaveBeenCalledWith('unlockedAccount')
  })

  it('activity persist is throttled; pointerdown, keydown and wheel all refresh the clock', () => {
    const mountTime = Date.now()
    seedRegistry(mountTime)
    const { captureLiveContextValue, act } = loadAccountProvider()
    captureLiveContextValue()

    act(() => {
      jest.advanceTimersByTime(61 * 1000)
    })
    act(() => {
      window.dispatchEvent(new Event('pointerdown'))
    })
    expect(mockSetItem).toHaveBeenCalledTimes(1)
    expect(registryStore.get(registryKey).logoutDate).toBe(
      mountTime + 61 * 1000,
    )

    act(() => {
      jest.advanceTimersByTime(1000)
    })
    act(() => {
      window.dispatchEvent(new Event('keydown'))
    })
    expect(mockSetItem).toHaveBeenCalledTimes(1)

    act(() => {
      jest.advanceTimersByTime(61 * 1000)
    })
    act(() => {
      window.dispatchEvent(new Event('wheel'))
    })
    expect(mockSetItem).toHaveBeenCalledTimes(2)
    expect(registryStore.get(registryKey).logoutDate).toBe(
      mountTime + 123 * 1000,
    )
    expect(mockRemoveItem).not.toHaveBeenCalled()
  })

  const resumeSession = (getValue, act) =>
    act(() => {
      getValue().isAccountUnlocked(true)
    })

  const lockElsewhere = (act, key = registryKey) => {
    registryStore.delete(registryKey)
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }))
    })
  }

  it('an open session that auto-locks tells the app to leave it', () => {
    seedRegistry(Date.now() - 5 * 60 * 1000)
    const { captureLiveContextValue, act } = loadAccountProvider()
    const getValue = captureLiveContextValue()
    resumeSession(getValue, act)
    expect(getValue().addresses).toBe('addr')

    act(() => {
      jest.advanceTimersByTime(26 * 60 * 1000)
    })

    expect(getValue().addresses).toBe('')
    const { lockedAt } = getValue()
    expect(lockedAt).toEqual(expect.any(Number))

    act(() => {
      jest.advanceTimersByTime(60 * 1000)
    })
    expect(getValue().lockedAt).toBe(lockedAt)
  })

  it('leaves a registry without an idle clock to the unlock check', () => {
    seedRegistry()
    const { captureLiveContextValue, act } = loadAccountProvider()
    captureLiveContextValue()

    act(() => {
      jest.advanceTimersByTime(60 * 1000)
    })

    expect(mockRemoveItem).not.toHaveBeenCalled()
  })

  it.each([
    ['the wallet is locked', registryKey],
    ['every stored value is cleared', null],
  ])('a session ends at once when, in another window, %s', (_case, key) => {
    seedRegistry(Date.now())
    const { captureLiveContextValue, act } = loadAccountProvider()
    const getValue = captureLiveContextValue()
    resumeSession(getValue, act)

    lockElsewhere(act, key)

    expect(getValue().addresses).toBe('')
    expect(getValue().accountID).toBe('')
    expect(getValue().accountName).toBe('')
    expect(getValue().lockedAt).toBe(Date.now())
  })

  it('a session unlocked on this page ends when another window locks the wallet', () => {
    const { captureLiveContextValue, act } = loadAccountProvider()
    const getValue = captureLiveContextValue()
    act(() => {
      getValue().setWalletInfo('addr', 'acc-1', 'Main')
    })

    lockElsewhere(act)

    expect(getValue().lockedAt).toBe(Date.now())
  })

  it('another window writing the wallet or anything else leaves the session alone', () => {
    seedRegistry(Date.now())
    const { captureLiveContextValue, act } = loadAccountProvider()
    const getValue = captureLiveContextValue()
    resumeSession(getValue, act)

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: registryKey, newValue: '{}' }),
      )
    })
    lockElsewhere(act, 'theme')

    expect(getValue().addresses).toBe('addr')
    expect(getValue().lockedAt).toBeNull()
  })

  it('a session locked on this page some other way ends by the next check', () => {
    seedRegistry(Date.now())
    const { captureLiveContextValue, act } = loadAccountProvider()
    const getValue = captureLiveContextValue()
    resumeSession(getValue, act)
    registryStore.delete(registryKey)

    act(() => {
      jest.advanceTimersByTime(30 * 1000)
    })

    expect(getValue().addresses).toBe('')
    expect(getValue().lockedAt).toBe(Date.now())
  })

  it('locking from this page leaves the move to the page that locked', () => {
    seedRegistry(Date.now())
    const { captureLiveContextValue, act } = loadAccountProvider()
    const getValue = captureLiveContextValue()
    resumeSession(getValue, act)

    act(() => {
      getValue().logout()
    })
    act(() => {
      jest.advanceTimersByTime(30 * 1000)
    })

    expect(getValue().addresses).toBe('')
    expect(getValue().lockedAt).toBeNull()
  })

  it('a page without a session is told nothing when the wallet locks elsewhere', () => {
    const { captureLiveContextValue, act } = loadAccountProvider()
    const getValue = captureLiveContextValue()

    lockElsewhere(act)

    expect(getValue().lockedAt).toBeNull()
  })

  it('stops listening once unmounted', () => {
    seedRegistry(Date.now())
    const { captureLiveContextValue, act } = loadAccountProvider()
    const getValue = captureLiveContextValue()
    resumeSession(getValue, act)
    const removed = jest.spyOn(window, 'removeEventListener')

    mountedCleanup()
    mountedCleanup = null

    expect(removed).toHaveBeenCalledWith('storage', expect.any(Function))
    removed.mockRestore()
  })
})
