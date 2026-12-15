import { useCallback, useEffect, useState } from 'react'

const useVeil = () => {
  const [revealed, setRevealed] = useState(false)

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') setRevealed(false)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const reveal = useCallback(() => setRevealed(true), [])

  return { revealed, reveal }
}

export default useVeil
