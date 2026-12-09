export const FEE_FAILED = 'Fee calculation failed'
export const INSUFFICIENT_BALANCE = 'Insufficient balance'

const KNOWN_ERRORS = [
  ['Not enough coin UTXOs', INSUFFICIENT_BALANCE],
  ['Not enough token UTXOs', 'Insufficient token balance'],
  [
    'DelegationWithdraw amount is smaller than the transaction fee',
    'Amount is too small to cover the network fee',
  ],
]

export const messageOf = (error, fallback) => {
  const message = typeof error === 'string' ? error : error?.message
  const known = KNOWN_ERRORS.find(([sdkMessage]) =>
    message?.includes(sdkMessage),
  )
  return known ? known[1] : message || fallback
}
