import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { BuildError } from '@Helpers'

const QUOTE_DELAY_MS = 400

const mintlayerFeeOf = (transaction) =>
  transaction.JSONRepresentation.fee.decimal

const useFeeQuote = ({
  enabled,
  request,
  quote,
  fallback,
  feeOf = mintlayerFeeOf,
}) => {
  const quoteRef = useRef(quote)
  const feeOfRef = useRef(feeOf)
  const [settled, setSettled] = useState({})

  useLayoutEffect(() => {
    quoteRef.current = quote
    feeOfRef.current = feeOf
  })

  useEffect(() => {
    if (!enabled) return undefined
    let current = true
    const timer = setTimeout(async () => {
      try {
        const transaction = await quoteRef.current()
        if (!current) return
        setSettled({
          request,
          fee: feeOfRef.current(transaction),
          error: '',
        })
      } catch (error) {
        if (!current) return
        console.error('Fee calculation failed:', error)
        setSettled({
          request,
          fee: null,
          error: BuildError.messageOf(error, fallback),
        })
      }
    }, QUOTE_DELAY_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [enabled, request, fallback])

  const answered = enabled && settled.request === request
  return {
    fee: answered ? settled.fee : null,
    loading: enabled && !answered,
    error: answered ? settled.error : '',
  }
}

export default useFeeQuote
