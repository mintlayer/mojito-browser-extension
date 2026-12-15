import { messageOf } from './BuildError'

const FALLBACK = 'Fee calculation failed'

describe('messageOf', () => {
  test.each([
    [
      'Not enough coin UTXOs: required 10000000000000000 atoms (outputs + fee), selected 26330000000000',
      'Insufficient balance',
    ],
    ['Not enough coin UTXOs', 'Insufficient balance'],
    [
      'Not enough token UTXOs for tmltk1une5v627lk0cln0y4g8cxxvk62rye9qaqp97h2m5r5puljyqzgrqrq5530: required 10000000 atoms, selected 50000',
      'Insufficient token balance',
    ],
    [
      'DelegationWithdraw amount is smaller than the transaction fee',
      'Amount is too small to cover the network fee',
    ],
  ])('turns the SDK message "%s" into "%s"', (sdkMessage, shown) => {
    expect(messageOf(new Error(sdkMessage), FALLBACK)).toBe(shown)
    expect(messageOf(sdkMessage, FALLBACK)).toBe(shown)
  })

  test('keeps a message it does not know', () => {
    expect(messageOf(new Error('Order not found'), FALLBACK)).toBe(
      'Order not found',
    )
    expect(messageOf('Order not found', FALLBACK)).toBe('Order not found')
  })

  test('uses the fallback when there is nothing to show', () => {
    expect(messageOf(new Error(''), FALLBACK)).toBe(FALLBACK)
    expect(messageOf('', FALLBACK)).toBe(FALLBACK)
    expect(messageOf(undefined, FALLBACK)).toBe(FALLBACK)
    expect(messageOf({}, FALLBACK)).toBe(FALLBACK)
  })
})
