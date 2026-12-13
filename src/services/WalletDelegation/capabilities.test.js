import { describeWalletDelegation } from './capabilities'

const genesisId =
  'acf37a3f1745238c45db2e4a6e0f087989e4bfcc1c431dbe31028299f485cd97'
const origin = 'https://explorer.mintlayer.org'
const grant = {
  origin,
  accountId: 'wallet-account',
  network: 'testnet',
  genesisId,
  live: true,
}
const wallet = {
  accountId: 'wallet-account',
  network: 'testnet',
  verifiedGenesisId: genesisId,
  unlocked: true,
}
const context = { enabled: { testnet: true }, origin, grant, wallet }

test('describes only the enabled v1 Babbage capability and omits all session/account fields', () => {
  expect(describeWalletDelegation(context)).toEqual({
    walletDelegation: {
      version: 1,
      method: 'delegate',
      amountUnit: 'atoms',
      chains: { testnet: { genesisId } },
    },
  })
})

test.each([
  { enabled: false },
  { enabled: 'true' },
  { enabled: true },
  { enabled: { mainnet: true } },
  { origin: 'https://different.example' },
  { grant: null },
  { grant: { ...grant, accountId: 'different-wallet' } },
  { grant: { ...grant, live: false } },
  { grant: { ...grant, genesisId: undefined } },
  { wallet: { ...wallet, unlocked: false } },
  { wallet: { ...wallet, network: 'mainnet' } },
  { wallet: { ...wallet, verifiedGenesisId: 'a'.repeat(64) } },
])(
  'advertises nothing unless the flag, session, account and Babbage identity all match',
  (delta) => {
    expect(describeWalletDelegation({ ...context, ...delta })).toEqual({})
  },
)
