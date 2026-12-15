import { useEffect, useState } from 'react'

import { Mintlayer } from '@APIs'
import { Swap } from '@Helpers'

const useSwapOrders = (pair) => {
  const [attempt, setAttempt] = useState(0)
  const [settled, setSettled] = useState({
    key: null,
    openOrders: [],
    failed: false,
  })
  const key = pair && `${pair}#${attempt}`

  useEffect(() => {
    if (!key) return undefined
    const controller = new AbortController()
    const { signal } = controller
    Mintlayer.getOrdersListByPair(pair, signal)
      .then(Swap.openOrders)
      .then(
        (openOrders) => {
          if (!signal.aborted) setSettled({ key, openOrders, failed: false })
        },
        () => {
          if (!signal.aborted) {
            setSettled({ key, openOrders: [], failed: true })
          }
        },
      )
    return () => controller.abort()
  }, [key, pair])

  const loaded = settled.key === key
  return {
    openOrders: loaded ? settled.openOrders : [],
    loading: Boolean(key) && !loaded,
    failed: loaded && settled.failed,
    retry: () => setAttempt((count) => count + 1),
  }
}

export default useSwapOrders
