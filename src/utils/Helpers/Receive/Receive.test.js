import {
  RECEIVE_CHAINS,
  addressLabel,
  chainName,
  chainOf,
  isOwnUnused,
  receiveAddress,
  receiveNote,
} from './Receive'

const OWN = ['addr0', 'addr1', 'addr2']

test('lists Bitcoin and Mintlayer in the order of the home screen', () => {
  expect(RECEIVE_CHAINS.map((chain) => chain.id)).toEqual([
    'Bitcoin',
    'Mintlayer',
  ])
})

test('opens on the chain asked for, or on Mintlayer', () => {
  expect(chainOf('Bitcoin')).toEqual({ id: 'Bitcoin', symbol: 'BTC' })
  expect(chainOf('Mintlayer')).toEqual({ id: 'Mintlayer', symbol: 'ML' })
  expect(chainOf('Ethereum')).toEqual({ id: 'Mintlayer', symbol: 'ML' })
  expect(chainOf(undefined).id).toBe('Mintlayer')
})

test('names the chain and its network', () => {
  expect(chainName('Mintlayer', false)).toBe('Mintlayer')
  expect(chainName('Bitcoin', true)).toBe('Bitcoin testnet')
  expect(addressLabel('Mintlayer', true)).toBe('Mintlayer testnet address')
  expect(addressLabel('Bitcoin', false)).toBe('Bitcoin address')
})

test('warns what the address takes', () => {
  expect(receiveNote('Mintlayer', false)).toBe(
    'Send only ML and other Mintlayer assets to this address. Anything else will be lost.',
  )
  expect(receiveNote('Bitcoin', true)).toBe(
    'Send only BTC on Bitcoin testnet to this address. Anything else will be lost.',
  )
})

test('gives the first unused address of the wallet itself', () => {
  expect(receiveAddress(OWN, 'addr2')).toBe('addr2')
  expect(isOwnUnused(OWN, 'addr2')).toBe(true)
})

test('never gives an address the wallet did not derive', () => {
  expect(receiveAddress(OWN, 'attacker')).toBe('addr0')
  expect(isOwnUnused(OWN, 'attacker')).toBe(false)
})

test('falls back to the first address until the unused one is known', () => {
  expect(receiveAddress(OWN, undefined)).toBe('addr0')
  expect(isOwnUnused(OWN, undefined)).toBe(false)
  expect(isOwnUnused(['', 'a'], '')).toBe(false)
})

test('has no address before the wallet has any', () => {
  expect(receiveAddress([], 'addr0')).toBeNull()
  expect(receiveAddress([], undefined)).toBeNull()
})
