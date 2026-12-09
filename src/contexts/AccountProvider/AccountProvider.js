import React, { createContext, useEffect, useRef, useState } from 'react'
import { differenceInMinutes } from 'date-fns'
import { LocalStorageService } from '@Storage'
import { stampWalletAccount } from '@Browser'
import { AppInfo, LOGIN_TIMEOUT_MINUTES } from '@Constants'

const AccountContext = createContext()

// How often an OPEN page re-checks its inactivity clock against the
// 30-minute auto-lock: the lock fires within one tick of the boundary.
const LOCK_CHECK_INTERVAL_MS = 30 * 1000
// User activity refreshes the registry's persisted idle clock at most this
// often, so a page killed uncleanly reopens with a clock at most this stale.
const ACTIVITY_PERSIST_INTERVAL_MS = 60 * 1000

const AccountProvider = ({ value: propValue, children }) => {
  const [addresses, setAddresses] = useState('')
  const [accountID, setAccountID] = useState('')
  const [accountName, setAccountName] = useState('')
  const [accounts, setAccounts] = useState(null)
  const [deletingAccount, setDeletingAccount] = useState(undefined)
  const [removeAccountPopupOpen, setRemoveAccountPopupOpen] = useState(false)
  const [sliderMenuOpen, setSliderMenuOpen] = useState(false)
  const [customBackAction, setCustomBackAction] = useState(null)
  const [lockedAt, setLockedAt] = useState(null)
  const isExtended = window.location.href.includes('wallet.html')

  const accountRegistryName = 'unlockedAccount'
  const loginTimeoutInMinutes = LOGIN_TIMEOUT_MINUTES

  // Persist-throttle watermark: the registry's `logoutDate` is THE idle
  // clock — stamped at unlock, refreshed here (throttled) on user activity
  // and stamped on pagehide — and the lock decision keys on it everywhere.
  // It must never be per-surface memory: a popup left open must not lock a
  // wallet the user is actively using in another surface.
  const lastPersistedActivityRef = useRef(0)
  const sessionOpenRef = useRef(false)

  const setId = (id) => id && setAccountID(id)
  const setName = (name) => name && setAccountName(name)
  const unlockAccount = (addresses, id, name) => {
    const logoutDate = Date.now()
    stampWalletAccount(id)
    const account = {
      addresses,
      id,
      name,
      // The idle clock starts at unlock: an open page auto-locks after 30
      // minutes WITHOUT activity, and a page killed before any pagehide
      // still ages out — here and on reopen.
      logoutDate,
    }
    LocalStorageService.setItem(accountRegistryName, account)
    return logoutDate
  }

  const unlockAccountAndSaveParams = (addresses, id, name) => {
    const logoutDate = unlockAccount(addresses, id, name)
    // A fresh unlock starts a full inactivity window.
    lastPersistedActivityRef.current = logoutDate
    sessionOpenRef.current = true
    setAddresses(addresses)
    setName(name)
    setId(id)
  }

  const lockWallet = () => {
    LocalStorageService.removeItem(accountRegistryName)
  }

  const endSession = () => {
    setAddresses('')
    setAccountID('')
    setAccountName('')
    if (!sessionOpenRef.current) return
    sessionOpenRef.current = false
    setLockedAt(Date.now())
  }

  const checkAccountLockState = (updateState = false) => {
    const registry = LocalStorageService.getItem(accountRegistryName)
    if (!registry) return false

    const account = registry
    const { logoutDate } = account

    if (!logoutDate) {
      // No stamped idle clock: only reachable for a registry written by a
      // pre-fix build (unlock now always stamps it). The session's age is
      // unknown — fail closed.
      lockWallet()
      return false
    }

    const timeSinceClosed = differenceInMinutes(
      new Date(),
      new Date(logoutDate),
      { roundingMethod: 'ceil' },
    )
    const isUnlocked = timeSinceClosed < loginTimeoutInMinutes

    if (!isUnlocked) {
      lockWallet()
    } else {
      stampWalletAccount(account.id)
      if (updateState) {
        sessionOpenRef.current = true
        setAddresses(account.addresses)
        setId(account.id)
        setName(account.name)
      }
    }

    return isUnlocked
  }

  const setLoginTimeoutLimit = () => {
    const registry = LocalStorageService.getItem(accountRegistryName)
    if (!registry) return false

    const account = registry
    account.logoutDate = new Date().getTime()
    LocalStorageService.setItem(accountRegistryName, account)
  }

  const verifyAccountsExistence = async () => {
    const accountsPresent = await AppInfo.appAccounts()
    setAccounts(
      accountsPresent.map((item) => ({ name: item.name, id: item.id })),
    )
  }

  const logout = () => {
    sessionOpenRef.current = false
    lockWallet()
  }

  // User activity refreshes the SHARED persisted clock (the registry write
  // is throttled to at most one per persist interval, so a page killed
  // uncleanly reopens with a clock at most ACTIVITY_PERSIST_INTERVAL_MS
  // stale — and every other open surface sees the refresh too).
  const markUserActivity = () => {
    const now = Date.now()
    if (now - lastPersistedActivityRef.current < ACTIVITY_PERSIST_INTERVAL_MS)
      return
    const registry = LocalStorageService.getItem(accountRegistryName)
    if (!registry) return
    // Cross-surface race guard: a lock in ANOTHER surface can clear (or
    // re-stamp) the registry between the read above and the write below.
    // Re-verify against a fresh read and abandon the persist if the session
    // vanished or the clock moved underneath us — never resurrect a
    // just-locked wallet as unlocked.
    // The residual window shrinks to the adjacent-statement gap; a skipped
    // persist just leaves the clock to the other surface's write.
    const fresh = LocalStorageService.getItem(accountRegistryName)
    if (!fresh || fresh.logoutDate !== registry.logoutDate) return
    LocalStorageService.setItem(accountRegistryName, {
      ...fresh,
      logoutDate: now,
    })
    lastPersistedActivityRef.current = now
  }

  const value = {
    addresses,
    accountName,
    setWalletInfo: unlockAccountAndSaveParams,
    isAccountUnlocked: checkAccountLockState,
    logout,
    accountID,
    isExtended,
    verifyAccountsExistence,
    accounts,
    deletingAccount,
    setDeletingAccount,
    removeAccountPopupOpen,
    setRemoveAccountPopupOpen,
    sliderMenuOpen,
    setSliderMenuOpen,
    customBackAction,
    setCustomBackAction,
    lockedAt,
  }

  useEffect(() => {
    // Seed the persist throttle from the persisted clock: the first
    // activity after mount only rewrites the registry once the stored
    // clock is more than one persist interval stale.
    lastPersistedActivityRef.current =
      LocalStorageService.getItem(accountRegistryName)?.logoutDate ?? 0

    // OPEN pages never fire pagehide, so the 30-minute auto-lock must also
    // be enforced here. The lock decision keys on the SHARED persisted
    // clock (registry.logoutDate), never on this surface's own activity:
    // every surface's throttled persist refreshes it, so a surface idle in
    // its own right cannot lock a wallet the user is actively using in
    // another one. Same rounded-whole-minutes rule as checkAccountLockState;
    // a stampless legacy registry locks through checkAccountLockState's
    // fail-closed path instead.
    const lockCheckInterval = setInterval(() => {
      const registry = LocalStorageService.getItem(accountRegistryName)
      if (!registry) {
        endSession()
        return
      }
      if (!registry.logoutDate) return
      const idleMinutes = differenceInMinutes(
        new Date(),
        new Date(registry.logoutDate),
        { roundingMethod: 'ceil' },
      )
      if (idleMinutes < LOGIN_TIMEOUT_MINUTES) return
      lockWallet()
      endSession()
    }, LOCK_CHECK_INTERVAL_MS)

    const endSessionLockedElsewhere = (event) => {
      if (event.key !== null && event.key !== accountRegistryName) return
      if (LocalStorageService.getItem(accountRegistryName)) return
      endSession()
    }

    window.addEventListener('storage', endSessionLockedElsewhere)
    window.addEventListener('pagehide', setLoginTimeoutLimit)
    window.addEventListener('pointerdown', markUserActivity)
    window.addEventListener('keydown', markUserActivity)
    window.addEventListener('wheel', markUserActivity)

    return () => {
      clearInterval(lockCheckInterval)
      window.removeEventListener('storage', endSessionLockedElsewhere)
      window.removeEventListener('pagehide', setLoginTimeoutLimit)
      window.removeEventListener('pointerdown', markUserActivity)
      window.removeEventListener('keydown', markUserActivity)
      window.removeEventListener('wheel', markUserActivity)
    }
  }, [])

  return (
    <AccountContext.Provider value={propValue || value}>
      {children}
    </AccountContext.Provider>
  )
}

export { AccountContext, AccountProvider }
