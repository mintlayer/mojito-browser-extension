import { useEffect, useRef } from 'react'

const usePageLeaving = () => {
  const leaving = useRef(false)

  useEffect(() => {
    const leave = () => {
      leaving.current = true
    }
    window.addEventListener('pagehide', leave)
    return () => window.removeEventListener('pagehide', leave)
  }, [])

  return leaving
}

export default usePageLeaving
