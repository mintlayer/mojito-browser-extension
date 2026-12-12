export function createPendingRequests() {
  const requests = new Map()
  const delegations = new Map()
  return {
    has: (pageId) => requests.has(pageId),
    size: () => requests.size,
    start(pageId, timeout, delegation) {
      const token = delegation ? globalThis.crypto.randomUUID() : null
      const entry = Object.freeze({ pageId, timeout, token })
      requests.set(pageId, entry)
      if (token) delegations.set(token, entry)
      return entry
    },
    finish(entry) {
      if (requests.get(entry.pageId) !== entry) return false
      clearTimeout(entry.timeout)
      requests.delete(entry.pageId)
      if (entry.token) delegations.delete(entry.token)
      return true
    },
    currentDelegations: () => Array.from(delegations.values()),
    ownsDelegation: (token) => delegations.has(token),
  }
}
