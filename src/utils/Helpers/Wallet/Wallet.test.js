import { UNNAMED_WALLET, walletName } from './Wallet'

test('shows the wallet name, or a stand-in when it has none', () => {
  expect(walletName({ name: 'Main' })).toBe('Main')
  expect(UNNAMED_WALLET).toBe('Unnamed wallet')
  expect(walletName({ name: '' })).toBe(UNNAMED_WALLET)
  expect(walletName({})).toBe(UNNAMED_WALLET)
  expect(walletName(undefined)).toBe(UNNAMED_WALLET)
})
