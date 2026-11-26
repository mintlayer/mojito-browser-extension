import { useEffect, useState } from 'react'

const useRouteUnlocked = (pathname, isAccountUnlocked) => {
  const [unlocked, setUnlocked] = useState(false)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUnlocked(isAccountUnlocked())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  return unlocked
}

export default useRouteUnlocked
