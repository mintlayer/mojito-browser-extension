const UNAVAILABLE_CODES = new Set([
  'DELEGATION_UNSUPPORTED',
  'INVALID_DELEGATION_INTENT',
  'NETWORK_MISMATCH',
  'SESSION_MISMATCH',
  'WALLET_LOCKED',
  'DELEGATION_BUSY',
  'DELEGATION_POOL_NOT_FOUND',
  'DELEGATION_POOL_INACTIVE',
  'DELEGATION_CHAIN_UNAVAILABLE',
  'DELEGATION_OWNERSHIP_UNVERIFIED',
  'DELEGATION_INSUFFICIENT_FUNDS',
  'DELEGATION_BUILD_UNVERIFIED',
])

/** Only use while the wallet knows no stage of this intent was sent. */
export function unavailableDelegation(code) {
  if (!UNAVAILABLE_CODES.has(code)) {
    throw new Error('Invalid definitive delegation refusal')
  }
  return { status: 'unavailable', phase: null, code }
}

export const rejectedDelegation = () => ({
  status: 'rejected',
  phase: null,
  code: 'USER_REJECTED',
})
