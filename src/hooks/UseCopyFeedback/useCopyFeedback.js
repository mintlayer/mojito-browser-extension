import { useEffect, useRef, useState } from 'react'

const useCopyFeedback = (ms) => {
  const [copied, setCopied] = useState(false)
  const timer = useRef(null)

  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = (text) =>
    navigator.clipboard
      .writeText(text)
      .then(() => {
        clearTimeout(timer.current)
        setCopied(true)
        timer.current = setTimeout(() => setCopied(false), ms)
      })
      .catch(() => {})

  return { copied, copy }
}

export default useCopyFeedback
