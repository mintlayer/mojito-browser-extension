import { useCallback, useEffect, useState } from 'react'

const TOAST_HOLD_MS = 1800

const useToast = () => {
  const [toast, setToast] = useState(null)

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(null), TOAST_HOLD_MS)
    return () => clearTimeout(timer)
  }, [toast])

  const show = useCallback(
    (message) => setToast((last) => ({ message, key: (last?.key ?? 0) + 1 })),
    [],
  )

  return { toast, show }
}

export { TOAST_HOLD_MS }
export default useToast
