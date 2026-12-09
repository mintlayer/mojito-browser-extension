import { useEffect, useRef, useState } from 'react'

import useDepsChanged from '../UseDepsChanged/useDepsChanged'

const useUnlockRoute = ({ lockedAt, location, navigate, onLock }) => {
  const [nextAfterUnlock, setNextAfterUnlock] = useState(null)
  const handledRef = useRef(lockedAt)
  const lockChanged = useDepsChanged([lockedAt])
  const routeChanged = useDepsChanged([location.pathname])

  if (lockChanged && lockedAt && location.state?.request) {
    setNextAfterUnlock({ route: location.pathname, state: location.state })
  } else if (routeChanged && nextAfterUnlock?.route === location.pathname) {
    setNextAfterUnlock(null)
  }

  useEffect(() => {
    if (!lockedAt || handledRef.current === lockedAt) return
    handledRef.current = lockedAt
    onLock()
    navigate('/', { replace: true })
  }, [lockedAt, navigate, onLock])

  return [nextAfterUnlock, setNextAfterUnlock]
}

export default useUnlockRoute
