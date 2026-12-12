import { rejectedDelegation, unavailableDelegation } from './outcomes'

const reasons = [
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
]

test.each(reasons)(
  'serializes only the definitive pre-send fields for %s',
  (code) => {
    expect(unavailableDelegation(code)).toEqual({
      status: 'unavailable',
      phase: null,
      code,
    })
  },
)

test('keeps rejection distinct from unavailable without exposing network or transaction fields', () => {
  expect(rejectedDelegation()).toEqual({
    status: 'rejected',
    phase: null,
    code: 'USER_REJECTED',
  })
})

test.each([
  undefined,
  'UNKNOWN_ERROR',
  'TIMEOUT',
  'DELEGATION_SUBMISSION_UNCERTAIN',
  'USER_REJECTED',
])('does not classify %s as a pre-send unavailable result', (code) => {
  expect(() => unavailableDelegation(code)).toThrow(
    'Invalid definitive delegation refusal',
  )
})
