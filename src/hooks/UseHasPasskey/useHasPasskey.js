import { useEffect, useState } from 'react'

import { Account } from '@Entities'

const useHasPasskey = (accountID) => {
  const [known, setKnown] = useState({ id: null, has: false })

  useEffect(() => {
    if (!accountID) return
    let cancelled = false
    const settle = (has) => {
      if (!cancelled) setKnown({ id: accountID, has })
    }
    Account.hasPasskey(accountID).then(settle, () => settle(false))
    return () => {
      cancelled = true
    }
  }, [accountID])

  return known.id === accountID && known.has
}

export default useHasPasskey
