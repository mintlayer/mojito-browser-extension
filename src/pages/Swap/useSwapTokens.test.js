import { act, renderHook, waitFor } from '@testing-library/react'

import { MintlayerContext, SettingsContext } from '@Contexts'
import { Mintlayer } from '@APIs'

import useSwapTokens from './useSwapTokens'

const MUSD = 'tmltk1qtm8jt02s66q27allg9wf4t4g4nq6lrn05y0zvqv200t6saynedsj7mwvj'
const HELD = 'tmltk1heldheldheldheldheldheldheldheldheldheld1abcd'
const LOOKED =
  'tmltk1llqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqw8zh5k'

const mockPrices = { rates: {}, tokenPrices: {} }

jest.mock('@Hooks', () => ({
  useExchangeRates: (coin) => ({ exchangeRate: mockPrices.rates[coin] }),
  useTokenPrices: () => ({ tokenPrices: mockPrices.tokenPrices }),
}))

jest.mock('@APIs', () => ({
  Mintlayer: { getTokenById: jest.fn() },
  PriceFeed: { toFeedTicker: (ticker) => `feed:${ticker}` },
}))

const DEX = [
  { token_id: MUSD, symbol: 'MUSD', number_of_decimals: 8 },
  { token_id: 'tmltk1nosymbol', symbol: '', number_of_decimals: 6 },
  { token_id: 'tmltk1wide', symbol: 'WIDE', number_of_decimals: 19 },
]

const BALANCES = {
  [MUSD]: { balance: '12.5', token_info: { number_of_decimals: 8 } },
  [HELD]: { balance: '3', token_info: { number_of_decimals: 4 } },
  tmltk1broken: { balance: '1', token_info: { number_of_decimals: '4' } },
  tmltk1huge: { balance: '1', token_info: { number_of_decimals: 19 } },
  tmltk1empty: null,
}

const renderTokens = ({
  network = 'mainnet',
  mintlayer = {},
  query = '',
} = {}) => {
  const wrapper = ({ children }) => (
    <SettingsContext.Provider value={{ networkType: network }}>
      <MintlayerContext.Provider
        value={{
          balance: '159.67',
          tokenBalances: BALANCES,
          dexTokensData: DEX,
          ...mintlayer,
        }}
      >
        {children}
      </MintlayerContext.Provider>
    </SettingsContext.Provider>
  )
  return renderHook(({ text }) => useSwapTokens(text), {
    wrapper,
    initialProps: { text: query },
  })
}

beforeEach(() => {
  mockPrices.rates = { ml: 0.05 }
  mockPrices.tokenPrices = { 'feed:MUSD': '1.01' }
  Mintlayer.getTokenById.mockReset()
})

test('puts the coin first, then the list, then what the wallet holds', () => {
  const { result } = renderTokens()

  expect(result.current.isTestnet).toBe(false)
  expect(result.current.tokens.map((token) => token.key)).toEqual([
    'ML',
    MUSD,
    'tmltk1nosymbol',
    HELD,
  ])
})

test('describes the coin', () => {
  const { result } = renderTokens()

  expect(result.current.tokens[0]).toEqual({
    key: 'ML',
    id: null,
    symbol: 'ML',
    decimals: 11,
    balance: 159.67,
    price: 0.05,
    name: 'ML',
    unlisted: false,
    badge: expect.objectContaining({ mark: true }),
  })
})

test('describes a listed token with its balance and price', () => {
  const { result } = renderTokens()

  expect(result.current.tokenOf(MUSD)).toEqual({
    key: MUSD,
    id: MUSD,
    symbol: 'MUSD',
    decimals: 8,
    balance: 12.5,
    price: 1.01,
    name: 'MUSD',
    unlisted: false,
    badge: expect.objectContaining({ label: 'MUS' }),
  })
})

test('treats a listed token without a symbol as unlisted', () => {
  const { result } = renderTokens()

  expect(result.current.tokenOf('tmltk1nosymbol')).toMatchObject({
    symbol: null,
    decimals: 6,
    balance: 0,
    price: 0,
    unlisted: true,
  })
})

test('adds a held token outside the list by its id', () => {
  const { result } = renderTokens()

  expect(result.current.tokenOf(HELD)).toMatchObject({
    symbol: null,
    decimals: 4,
    balance: 3,
    price: 0,
    name: 'held…abcd',
    unlisted: true,
  })
  expect(result.current.tokenOf('tmltk1broken')).toBeNull()
  expect(result.current.tokenOf('tmltk1empty')).toBeNull()
  expect(result.current.tokenOf('tmltk1huge')).toBeNull()
  expect(result.current.tokenOf('tmltk1wide')).toBeNull()
})

test('shows no prices on testnet', () => {
  const { result } = renderTokens({ network: 'testnet' })

  expect(result.current.isTestnet).toBe(true)
  expect(result.current.tokens[0]).toMatchObject({ symbol: 'TML', name: 'TML' })
  expect(result.current.tokens[0].price).toBe(0)
  expect(result.current.tokenOf(MUSD).price).toBe(0)
})

test('reads a missing price as zero', () => {
  mockPrices.rates = {}
  mockPrices.tokenPrices = undefined
  const { result } = renderTokens()

  expect(result.current.tokens[0].price).toBe(0)
  expect(result.current.tokenOf(MUSD).price).toBe(0)
})

test('copes with a wallet that has not loaded', () => {
  const { result } = renderTokens({
    mintlayer: {
      balance: undefined,
      tokenBalances: undefined,
      dexTokensData: undefined,
    },
  })

  expect(result.current.tokens).toHaveLength(1)
  expect(result.current.tokens[0].balance).toBe(0)
})

test('looks up a pasted token id that is not known', async () => {
  Mintlayer.getTokenById.mockResolvedValue({ number_of_decimals: 5 })
  const { result } = renderTokens({ query: ` ${LOOKED} `, network: 'testnet' })

  await waitFor(() => expect(result.current.tokenOf(LOOKED)).not.toBeNull())
  expect(Mintlayer.getTokenById).toHaveBeenCalledWith(LOOKED)
  expect(Mintlayer.getTokenById).toHaveBeenCalledTimes(1)
  expect(result.current.tokenOf(LOOKED)).toMatchObject({
    symbol: null,
    decimals: 5,
    unlisted: true,
  })
  expect(result.current.tokens.at(-1).key).toBe(LOOKED)
})

test('does not look up a token it already knows', () => {
  renderTokens({ query: MUSD, network: 'testnet' })

  expect(Mintlayer.getTokenById).not.toHaveBeenCalled()
})

test('does not look up text that is not a token id', () => {
  renderTokens({ query: 'musd', network: 'testnet' })

  expect(Mintlayer.getTokenById).not.toHaveBeenCalled()
})

test('drops a looked-up token that has no usable decimals', async () => {
  Mintlayer.getTokenById.mockResolvedValue({ number_of_decimals: 19 })
  const { result } = renderTokens({ query: LOOKED, network: 'testnet' })

  await act(async () => {})
  expect(Mintlayer.getTokenById).toHaveBeenCalledTimes(1)
  expect(result.current.tokenOf(LOOKED)).toBeNull()
})

test('does not look up a token id with a typo in it', () => {
  renderTokens({ query: `${LOOKED.slice(0, -1)}q`, network: 'testnet' })

  expect(Mintlayer.getTokenById).not.toHaveBeenCalled()
})

test('drops a failed look-up', async () => {
  Mintlayer.getTokenById.mockRejectedValue(new Error('404'))
  const { result } = renderTokens({ query: LOOKED, network: 'testnet' })

  await act(async () => {})
  expect(Mintlayer.getTokenById).toHaveBeenCalledTimes(1)
  expect(result.current.tokenOf(LOOKED)).toBeNull()
})

test('does not look up a token id of the other network', () => {
  renderTokens({ query: LOOKED })

  expect(Mintlayer.getTokenById).not.toHaveBeenCalled()
})

test('drops a look-up that comes back after the search moved on', async () => {
  let answer
  Mintlayer.getTokenById.mockReturnValue(
    new Promise((resolve) => {
      answer = resolve
    }),
  )
  const { result, rerender } = renderTokens({
    query: LOOKED,
    network: 'testnet',
  })

  rerender({ text: '' })
  await act(async () => answer({ number_of_decimals: 5 }))

  expect(Mintlayer.getTokenById).toHaveBeenCalledTimes(1)
  expect(result.current.tokenOf(LOOKED)).toBeNull()
})

test('keeps one entry when a looked-up token is also held', async () => {
  Mintlayer.getTokenById.mockResolvedValue({ number_of_decimals: 4 })
  const { result } = renderTokens({
    query: LOOKED,
    network: 'testnet',
    mintlayer: {
      tokenBalances: {
        [LOOKED]: { balance: '2', token_info: { number_of_decimals: 4 } },
      },
    },
  })

  await act(async () => {})
  expect(Mintlayer.getTokenById).not.toHaveBeenCalled()
  expect(
    result.current.tokens.filter((token) => token.key === LOOKED),
  ).toHaveLength(1)
})
