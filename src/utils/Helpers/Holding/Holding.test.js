import { coinOf, holdingDetail } from './Holding'

const TOKEN_ID = 'tmltk1006rkwqzvasjd5npxyqpfwpy3'
const token = (ticker, decimals = 2) => ({
  balance: 10,
  token_info: {
    token_ticker: { string: ticker },
    number_of_decimals: decimals,
  },
})

test('knows the two coins and nothing else by name', () => {
  expect(coinOf('Bitcoin')).toMatchObject({ symbol: 'BTC', places: 8 })
  expect(coinOf('Mintlayer')).toMatchObject({ symbol: 'ML', places: 11 })
  expect(coinOf('constructor')).toBeNull()
  expect(coinOf(TOKEN_ID)).toBeNull()
})

test('describes a priced coin on mainnet', () => {
  expect(
    holdingDetail({
      id: 'Bitcoin',
      amount: 0.5,
      price: 60000,
      yesterdayPrice: 50000,
      isTestnet: false,
    }),
  ).toEqual({
    name: 'Bitcoin',
    symbol: 'BTC',
    type: 'coin',
    chain: 'Bitcoin',
    balance: '0.5',
    worth: '$30,000.00',
    change: { text: '+20.00%', tone: 'up' },
    price: '$60,000.00',
    network: 'Bitcoin',
    identity: { label: 'Asset', value: 'BTC · native' },
  })
})

test('shows a falling coin and no change without yesterday', () => {
  const falling = holdingDetail({
    id: 'Mintlayer',
    amount: 162.596,
    price: 0.0027,
    yesterdayPrice: 0.003,
    isTestnet: false,
  })
  expect(falling.change).toEqual({ text: '-10.00%', tone: 'down' })
  expect(falling.balance).toBe('162.596')
  expect(falling.price).toBe('$0.0027')
  expect(falling.identity).toEqual({ label: 'Asset', value: 'ML · native' })

  expect(
    holdingDetail({
      id: 'Mintlayer',
      amount: 1,
      price: 0.0027,
      yesterdayPrice: 0,
      isTestnet: false,
    }).change,
  ).toBeNull()
  expect(
    holdingDetail({ id: 'Mintlayer', amount: 1, price: 0.0027 }).change,
  ).toBeNull()
})

test('leaves money out of a testnet holding', () => {
  const detail = holdingDetail({
    id: 'Mintlayer',
    amount: 1,
    price: 0.0027,
    yesterdayPrice: 0.003,
    isTestnet: true,
  })
  expect(detail).toMatchObject({
    worth: null,
    change: null,
    price: '—',
    network: 'Mintlayer Testnet',
  })
})

test('leaves money out of a coin nobody quotes', () => {
  expect(
    holdingDetail({ id: 'Bitcoin', amount: 1, isTestnet: false }),
  ).toMatchObject({ worth: null, change: null, price: '—' })
})

test('describes a token by its ticker and id, never as a coin', () => {
  const detail = holdingDetail({
    id: TOKEN_ID,
    amount: 10.256,
    token: token('ML'),
    isTestnet: true,
  })
  expect(detail).toEqual({
    name: 'ML',
    symbol: 'ML',
    type: 'token',
    chain: 'Mintlayer',
    balance: '10.25',
    worth: null,
    change: null,
    price: '—',
    network: 'Mintlayer Testnet',
    identity: { label: 'Token ID', value: TOKEN_ID },
  })
})

test('prices a quoted token but gives it no day change', () => {
  const detail = holdingDetail({
    id: TOKEN_ID,
    amount: 3,
    token: token('mlUSDT', 6),
    price: 1,
    yesterdayPrice: 0.5,
    isTestnet: false,
  })
  expect(detail).toMatchObject({
    worth: '$3.00',
    price: '$1.00',
    change: null,
    network: 'Mintlayer',
  })
})

test('keeps every place of a token whose decimals are unknown', () => {
  const unknown = {
    token_info: { token_ticker: { string: 'TKN' } },
  }
  expect(
    holdingDetail({ id: TOKEN_ID, amount: 0.00000000001, token: unknown })
      .balance,
  ).toBe('0.00000000001')
})

test('has nothing to say about a token the wallet does not hold', () => {
  expect(holdingDetail({ id: TOKEN_ID, amount: 0, token: null })).toBeNull()
  expect(
    holdingDetail({ id: TOKEN_ID, amount: 0, token: { balance: 1 } }),
  ).toBeNull()
  expect(
    holdingDetail({ id: TOKEN_ID, amount: 0, token: { token_info: {} } }),
  ).toBeNull()
})
