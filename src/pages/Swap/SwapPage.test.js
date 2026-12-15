import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import Decimal from 'decimal.js'

import { MintlayerContext, SettingsContext } from '@Contexts'
import { Mintlayer } from '@APIs'

import SwapPage from './SwapPage'

const PATH = '/wallet/Mintlayer/order-swap'
const MUSD = 'tmltk1qtm8jt02s66q27allg9wf4t4g4nq6lrn05y0zvqv200t6saynedsj7mwvj'
const BTKN = 'tmltk1btknbtknbtknbtknbtknbtknbtknbtknbtkn5555'
const HELD = 'tmltk1heldheldheldheldheldheldheldheldheld1abcd'
const COIN = { type: 'Coin' }
const tokenOf = (id) => ({ type: 'Token', token_id: id })

const mockHooks = {}

jest.mock('@Hooks', () => ({
  useFeeQuote: (args) => {
    mockHooks.feeArgs = args
    return mockHooks.fee
  },
  useFillOrder: () => mockHooks.fill,
  useHiddenBalances: () => ({ hidden: mockHooks.hidden }),
  useToast: jest.requireActual('../../hooks/UseToast/useToast').default,
  useExchangeRates: () => ({ exchangeRate: mockHooks.mlRate }),
  useTokenPrices: () => ({ tokenPrices: mockHooks.prices }),
}))

jest.mock('@APIs', () => ({
  Mintlayer: { getOrdersListByPair: jest.fn(), getTokenById: jest.fn() },
  PriceFeed: { toFeedTicker: (ticker) => ticker },
}))

const quantity = (decimal, decimals) => ({
  decimal: String(decimal),
  atoms: new Decimal(decimal).times(new Decimal(10).pow(decimals)).toFixed(0),
})

const order = ({
  id,
  ask = COIN,
  give = tokenOf(MUSD),
  asked,
  given,
  askLeft = asked,
  giveLeft = given,
  askDecimals = 11,
  giveDecimals = 8,
  nonce = 0,
}) => ({
  order_id: id,
  ask_currency: ask,
  give_currency: give,
  initially_asked: quantity(asked, askDecimals),
  initially_given: quantity(given, giveDecimals),
  ask_balance: quantity(askLeft, askDecimals),
  give_balance: quantity(giveLeft, giveDecimals),
  nonce,
  conclude_destination: 'tmt1owner',
})

const BEST = order({ id: 'best', asked: 10, given: 2 })
const SMALL = order({ id: 'small', asked: 1, given: 0.1 })
const MID = order({
  id: 'mid',
  asked: 200,
  given: 30,
  askLeft: 100,
  giveLeft: 15,
})
const FILLED = order({
  id: 'filled',
  asked: 5,
  given: 5,
  askLeft: 0,
  giveLeft: 0,
})
const REVERSE = order({
  id: 'reverse',
  ask: tokenOf(MUSD),
  give: COIN,
  asked: 1,
  given: 4,
  askDecimals: 8,
  giveDecimals: 11,
  nonce: 1,
})

const DEX = [
  { token_id: MUSD, symbol: 'MUSD', number_of_decimals: 8 },
  { token_id: BTKN, symbol: 'BTKN', number_of_decimals: 6 },
]
const BALANCES = {
  [MUSD]: { balance: '7', token_info: { number_of_decimals: 8 } },
}
const UTXOS = [
  { utxo: { value: { type: 'Coin' } } },
  { utxo: { value: { type: 'TokenV1' } } },
]

let pairs
let location
const Where = () => {
  location = useLocation()
  return null
}

const renderPage = ({ state, network = 'testnet', mintlayer = {} } = {}) => {
  const client = { buildTransaction: jest.fn().mockResolvedValue({}) }
  render(
    <SettingsContext.Provider value={{ networkType: network }}>
      <MintlayerContext.Provider
        value={{
          client,
          utxos: UTXOS,
          unusedAddresses: { receive: 'tmt1receive' },
          balance: '100',
          tokenBalances: BALANCES,
          dexTokensData: DEX,
          ...mintlayer,
        }}
      >
        <MemoryRouter initialEntries={[{ pathname: PATH, state }]}>
          <Routes>
            <Route
              path="/wallet/:coinType/order-swap"
              element={
                <>
                  <SwapPage />
                  <Where />
                </>
              }
            />
          </Routes>
        </MemoryRouter>
      </MintlayerContext.Provider>
    </SettingsContext.Provider>,
  )
  return { client }
}

const caption = () => screen.getByTestId('swap-orders-caption')
const loaded = () =>
  waitFor(() => expect(caption()).not.toHaveTextContent('Looking up'))
const cards = () => screen.queryAllByTestId('order-card')
const RATES = {
  best: '0.2 MUSD',
  mid: '0.15 MUSD',
  small: '0.1 MUSD',
  held: '3 ',
  reverse: '4 TML',
}
const cardOf = (id) =>
  cards().find((card) => card.textContent.startsWith(RATES[id]))
const typeAmount = (value) =>
  fireEvent.change(screen.getByTestId('swap-pay-amount'), {
    target: { value },
  })
const errorText = () => screen.getByTestId('swap-error').textContent
const review = () => screen.getByTestId('swap-review')
const pickToken = (side, name) => {
  fireEvent.click(screen.getByTestId(`swap-${side}-token`))
  const row = screen
    .getAllByTestId('swap-token-row')
    .find((item) => item.querySelector('.symbol').textContent === name)
  fireEvent.click(row)
}

beforeEach(() => {
  pairs = {
    [`TML_${MUSD}`]: [BEST, REVERSE, SMALL, MID, FILLED],
  }
  Mintlayer.getOrdersListByPair.mockReset()
  Mintlayer.getOrdersListByPair.mockImplementation((pair) =>
    Promise.resolve(pairs[pair] ?? []),
  )
  mockHooks.fee = { fee: '0.5', loading: false, error: '' }
  mockHooks.fill = jest.fn().mockResolvedValue(undefined)
  mockHooks.hidden = false
  mockHooks.mlRate = 0.05
  mockHooks.prices = { MUSD: 1.25 }
  mockHooks.feeArgs = null
  location = null
})

describe('the start', () => {
  test('opens on ML for the first listed token', async () => {
    renderPage()

    expect(
      screen.getByRole('progressbar', { name: 'Step 1 of 2' }),
    ).toHaveAttribute('aria-valuenow', '1')
    expect(screen.getByRole('heading', { name: 'Swap' })).toBeInTheDocument()
    expect(screen.getByTestId('swap-pay-token')).toHaveTextContent('TML')
    expect(screen.getByTestId('swap-get-token')).toHaveTextContent('MUSD')
    expect(screen.getByTestId('swap-pay-note')).toHaveTextContent(
      'Balance 100 TML',
    )
    expect(caption()).toHaveTextContent('Looking up orders…')
    expect(screen.getByTestId('swap-rate')).toHaveTextContent('')
    expect(Mintlayer.getOrdersListByPair).toHaveBeenCalledWith(
      `TML_${MUSD}`,
      expect.any(AbortSignal),
    )

    await loaded()
  })

  test('keeps the title above the trade so the wide view can row it with the steps', async () => {
    renderPage()
    await loaded()

    const title = screen.getByRole('heading', { name: 'Swap' })
    const trade = screen.getByTestId('swap-pay-box').parentElement
    expect(trade).toHaveClass('trade')
    expect(title.nextElementSibling).toBe(trade)
    expect(trade).not.toContainElement(title)
  })

  test('lists the open orders of the pair, best rate first', async () => {
    renderPage()
    await loaded()

    expect(caption()).toHaveTextContent('3 open · MUSD for TML')
    expect(cards()).toHaveLength(3)
    expect(cards()[0]).toHaveTextContent('0.2 MUSD per TMLBest')
    expect(cards()[0]).toHaveAttribute('aria-pressed', 'true')
    expect(cards()[1]).toHaveTextContent('0.15 MUSD per TML')
    expect(cards()[2]).toHaveTextContent('0.1 MUSD per TML')
    expect(screen.getByTestId('swap-rate')).toHaveTextContent(
      '1 TML = 0.2 MUSDBest rate',
    )
    expect(screen.getByTestId('swap-get-amount')).toHaveTextContent('0')
    expect(screen.getByTestId('swap-get-note')).toHaveTextContent('')
    expect(review()).toBeDisabled()
  })

  test('names the pair with the coin ticker of mainnet', async () => {
    pairs[`ML_${MUSD}`] = [BEST]
    renderPage({ network: 'mainnet' })
    await loaded()

    expect(Mintlayer.getOrdersListByPair).toHaveBeenCalledWith(
      `ML_${MUSD}`,
      expect.any(AbortSignal),
    )
    expect(cards()).toHaveLength(1)
  })

  test('restores what was entered before review', async () => {
    renderPage({
      state: {
        pay: 'ML',
        get: MUSD,
        entered: '5',
        picked: 'mid',
        sort: 'size',
      },
    })
    await loaded()

    expect(screen.getByTestId('swap-pay-amount')).toHaveValue('5')
    expect(cardOf('mid')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Size' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByTestId('swap-rate')).toHaveTextContent(
      '1 TML = 0.15 MUSDSelected order',
    )
  })

  test('falls back to the coin for a token it no longer knows', async () => {
    renderPage({ state: { pay: 'tmltk1gone' } })
    await loaded()

    expect(screen.getByTestId('swap-pay-token')).toHaveTextContent('TML')
  })

  test('waits for a token to swap into', () => {
    renderPage({ mintlayer: { dexTokensData: [], tokenBalances: {} } })

    expect(screen.getByTestId('swap-get-token')).toHaveTextContent('Select')
    expect(screen.getByTestId('swap-flip')).toBeDisabled()
    expect(screen.queryByTestId('swap-orders')).not.toBeInTheDocument()
    expect(screen.getByTestId('swap-get-note')).toHaveTextContent('')
    expect(Mintlayer.getOrdersListByPair).not.toHaveBeenCalled()
    expect(mockHooks.feeArgs.enabled).toBe(false)
  })

  test('does not put the coin on both sides while nothing is received', () => {
    renderPage({ mintlayer: { dexTokensData: [], tokenBalances: {} } })

    pickToken('get', 'TML')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('swap-pay-token')).toHaveTextContent('TML')
    expect(screen.getByTestId('swap-get-token')).toHaveTextContent('Select')
    expect(Mintlayer.getOrdersListByPair).not.toHaveBeenCalled()
  })

  test('hides the balance when balances are hidden', async () => {
    mockHooks.hidden = true
    renderPage()
    await loaded()

    expect(screen.getByTestId('swap-pay-note')).toHaveTextContent(
      'Balance •••••• TML',
    )
  })

  test('has no Max without a balance', async () => {
    renderPage({ mintlayer: { balance: '0' } })
    await loaded()

    expect(screen.getByTestId('swap-pay-note')).toHaveTextContent('No balance')
    expect(screen.queryByTestId('swap-pay-max')).not.toBeInTheDocument()
  })
})

describe('the amount', () => {
  test('cleans what is typed and works out the return', async () => {
    renderPage()
    await loaded()

    typeAmount('5,0')

    expect(screen.getByTestId('swap-pay-amount')).toHaveValue('5.0')
    expect(screen.getByTestId('swap-get-amount')).toHaveTextContent('1')
    expect(screen.getByTestId('swap-get-note')).toHaveTextContent(
      'No price data',
    )
    expect(caption()).toHaveTextContent('2 of 3 can fill 5 TML')
    expect(cardOf('small')).toHaveTextContent('Too small for 5 TML · max 1')
    expect(errorText()).toBe('')
    expect(review()).toBeEnabled()
  })

  test('prices the return on mainnet', async () => {
    pairs[`ML_${MUSD}`] = [BEST]
    renderPage({ network: 'mainnet' })
    await loaded()

    typeAmount('5')

    expect(screen.getByTestId('swap-get-note')).toHaveTextContent('≈ $1.25')
  })

  test('refuses more than the balance', async () => {
    renderPage()
    await loaded()

    typeAmount('200')

    expect(errorText()).toBe('Not enough TML — you have 100')
    expect(review()).toBeDisabled()
  })

  test('keeps the balance out of the error when balances are hidden', async () => {
    mockHooks.hidden = true
    renderPage()
    await loaded()

    typeAmount('200')

    expect(errorText()).toBe('Not enough TML — you have ••••••')
  })

  test('refuses an amount too small to get anything back', async () => {
    renderPage()
    await loaded()

    typeAmount('0.00000001')

    expect(screen.getByTestId('swap-get-amount')).toHaveTextContent('0')
    expect(errorText()).toBe(
      'Too small for this order — pay at least 0.00000005 TML',
    )
    expect(review()).toBeDisabled()

    typeAmount('0.00000005')

    expect(errorText()).toBe('')
    expect(review()).toBeEnabled()
  })

  test('keeps the network fee back', async () => {
    renderPage()
    await loaded()

    typeAmount('99.8')

    expect(errorText()).toBe('Leave 0.5 TML for the network fee')
  })

  test('fills the most the balance and the orders allow', async () => {
    renderPage()
    await loaded()
    fireEvent.click(cardOf('mid'))

    fireEvent.click(screen.getByTestId('swap-pay-max'))

    expect(screen.getByTestId('swap-pay-amount')).toHaveValue('99.5')
    expect(cardOf('best')).toHaveAttribute('aria-pressed', 'false')
    expect(cardOf('mid')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('swap-rate')).toHaveTextContent('Best rate')
  })

  test('holds Max back until the fee is known', async () => {
    mockHooks.fee = { fee: null, loading: true, error: '' }
    renderPage()
    await loaded()

    expect(screen.getByTestId('swap-pay-max')).toBeDisabled()
    typeAmount('5')
    expect(review()).toBeDisabled()
    expect(errorText()).toBe('')
  })

  test('says when ML is short for the fee', async () => {
    mockHooks.fee = { fee: null, loading: false, error: 'Insufficient balance' }
    renderPage()
    await loaded()

    expect(errorText()).toBe('')
    typeAmount('5')
    expect(errorText()).toBe('You need TML for the network fee')
    expect(review()).toBeDisabled()
  })

  test('passes on other fee failures', async () => {
    mockHooks.fee = {
      fee: null,
      loading: false,
      error: 'Could not work out the network fee for this swap',
    }
    renderPage()
    await loaded()

    typeAmount('5')

    expect(errorText()).toBe('Could not work out the network fee for this swap')
  })

  test('does not blame the fee when no order can fill', async () => {
    mockHooks.fee = { fee: null, loading: false, error: 'Insufficient balance' }
    pairs[`TML_${MUSD}`] = [SMALL]
    renderPage()
    await loaded()

    typeAmount('5')

    expect(errorText()).toBe(
      'No single order takes 5 TML. Largest takes 1 TML.',
    )
  })
})

describe('the fee quote', () => {
  test('quotes the smallest fill of an order with every coin input', async () => {
    const { client } = renderPage()
    await loaded()

    expect(mockHooks.feeArgs).toMatchObject({
      enabled: true,
      request: `TML_${MUSD}:best:2`,
      fallback: 'Could not work out the network fee for this swap',
    })
    await mockHooks.feeArgs.quote()
    expect(client.buildTransaction).toHaveBeenCalledWith({
      type: 'FillOrder',
      params: {
        order_id: 'best',
        amount: '0.00000005',
        destination: 'tmt1receive',
        order_details: BEST,
        ask_token_details: null,
        give_token_details: { number_of_decimals: 8 },
      },
      opts: { withUTXO: UTXOS, forceSpendUtxo: [UTXOS[0]] },
    })
  })

  test('describes a token paid in', async () => {
    const { client } = renderPage()
    await loaded()
    fireEvent.click(screen.getByTestId('swap-flip'))
    await loaded()

    await mockHooks.feeArgs.quote()
    expect(client.buildTransaction).toHaveBeenLastCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          order_id: 'reverse',
          ask_token_details: { number_of_decimals: 8 },
          give_token_details: null,
        }),
      }),
    )
  })

  test.each([
    ['no coins', { utxos: [] }],
    ['no coins loaded', { utxos: undefined }],
    ['no receive address', { unusedAddresses: undefined }],
    ['no client', { client: undefined }],
  ])('waits with %s', async (_, mintlayer) => {
    renderPage({ mintlayer })
    await loaded()

    expect(mockHooks.feeArgs.enabled).toBe(false)
  })

  test('waits for an order', async () => {
    pairs[`TML_${MUSD}`] = []
    renderPage()
    await loaded()

    expect(mockHooks.feeArgs.enabled).toBe(false)
  })
})

describe('flipping and picking tokens', () => {
  test('flips the pair and clears the amount', async () => {
    renderPage()
    await loaded()
    typeAmount('5')

    fireEvent.click(screen.getByTestId('swap-flip'))
    await loaded()

    expect(screen.getByTestId('swap-pay-token')).toHaveTextContent('MUSD')
    expect(screen.getByTestId('swap-get-token')).toHaveTextContent('TML')
    expect(screen.getByTestId('swap-pay-amount')).toHaveValue('')
    expect(screen.getByTestId('swap-pay-note')).toHaveTextContent(
      'Balance 7 MUSD',
    )
    expect(Mintlayer.getOrdersListByPair).toHaveBeenCalledTimes(1)
    expect(caption()).toHaveTextContent('1 open · TML for MUSD')
    expect(screen.getByTestId('swap-rate')).toHaveTextContent(
      '1 MUSD = 4 TMLBest rate',
    )
  })

  test('lets a token be paid without waiting for the fee', async () => {
    mockHooks.fee = { fee: null, loading: true, error: '' }
    renderPage()
    await loaded()
    fireEvent.click(screen.getByTestId('swap-flip'))
    await loaded()

    expect(screen.getByTestId('swap-pay-max')).toBeEnabled()
    fireEvent.click(screen.getByTestId('swap-pay-max'))
    expect(screen.getByTestId('swap-pay-amount')).toHaveValue('1')
  })

  test('lists the tokens to pay with', async () => {
    renderPage()
    await loaded()

    fireEvent.click(screen.getByTestId('swap-pay-token'))

    const sheet = screen.getByRole('dialog', { name: 'You pay' })
    expect(within(sheet).getByText('In your wallet')).toBeInTheDocument()
    const rows = within(sheet).getAllByTestId('swap-token-row')
    expect(rows.map((row) => row.getAttribute('aria-pressed'))).toEqual([
      'true',
      'false',
      'false',
    ])
    expect(rows[0]).toHaveTextContent('Coin · 11 decimals100')
    expect(rows[1]).toHaveTextContent('7Other side')
    expect(rows[2]).toHaveTextContent('BTKN')
  })

  test('masks the balances in the list', async () => {
    mockHooks.hidden = true
    renderPage()
    await loaded()

    fireEvent.click(screen.getByTestId('swap-pay-token'))

    expect(screen.getAllByTestId('swap-token-row')[0]).toHaveTextContent(
      '••••••',
    )
  })

  test('keeps things as they are when the same token is picked', async () => {
    renderPage()
    await loaded()
    typeAmount('5')

    pickToken('pay', 'TML')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('swap-pay-amount')).toHaveValue('5')
    expect(screen.getByTestId('swap-pay-token')).toHaveTextContent('TML')
  })

  test('flips when the other side is picked', async () => {
    renderPage()
    await loaded()

    pickToken('pay', 'MUSD')

    expect(screen.getByTestId('swap-pay-token')).toHaveTextContent('MUSD')
    expect(screen.getByTestId('swap-get-token')).toHaveTextContent('TML')
  })

  test('pays with another token and keeps what is received', async () => {
    renderPage()
    await loaded()
    typeAmount('5')

    pickToken('pay', 'BTKN')

    expect(screen.getByTestId('swap-pay-token')).toHaveTextContent('BTKN')
    expect(screen.getByTestId('swap-get-token')).toHaveTextContent('MUSD')
    expect(screen.getByTestId('swap-pay-amount')).toHaveValue('')
    expect(Mintlayer.getOrdersListByPair).toHaveBeenLastCalledWith(
      `${BTKN}_${MUSD}`,
      expect.any(AbortSignal),
    )
  })

  test('receives another token and keeps the amount', async () => {
    renderPage()
    await loaded()
    typeAmount('5')

    pickToken('get', 'BTKN')

    expect(screen.getByTestId('swap-get-token')).toHaveTextContent('BTKN')
    expect(screen.getByTestId('swap-pay-amount')).toHaveValue('5')
    expect(Mintlayer.getOrdersListByPair).toHaveBeenLastCalledWith(
      `TML_${BTKN}`,
      expect.any(AbortSignal),
    )
  })

  test('searches and says when nothing matches', async () => {
    renderPage()
    await loaded()
    fireEvent.click(screen.getByTestId('swap-get-token'))

    fireEvent.change(screen.getByTestId('swap-token-search'), {
      target: { value: 'zzz' },
    })

    expect(screen.getByRole('dialog', { name: 'You receive' })).toBeVisible()
    expect(screen.getByTestId('swap-token-empty')).toHaveTextContent(
      'Search by symbol or paste a full token ID (tmltk1…).',
    )
  })

  test('starts each search afresh and closes on Escape', async () => {
    renderPage()
    await loaded()
    fireEvent.click(screen.getByTestId('swap-get-token'))
    fireEvent.change(screen.getByTestId('swap-token-search'), {
      target: { value: 'zzz' },
    })

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('swap-get-token'))
    expect(screen.getByTestId('swap-token-search')).toHaveValue('')
  })
})

describe('choosing an order', () => {
  test('takes the order that is clicked', async () => {
    renderPage()
    await loaded()

    fireEvent.click(cardOf('mid'))

    expect(cardOf('mid')).toHaveAttribute('aria-pressed', 'true')
    expect(cardOf('best')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByTestId('swap-rate')).toHaveTextContent(
      '1 TML = 0.15 MUSDSelected order',
    )
  })

  test('says an order is too small instead of taking it', async () => {
    renderPage()
    await loaded()
    typeAmount('5')

    fireEvent.click(cardOf('small'))

    expect(screen.getByTestId('toast')).toHaveTextContent(
      'This order is too small for 5 TML',
    )
    expect(cardOf('small')).toHaveAttribute('aria-pressed', 'false')
  })

  test('sorts by size', async () => {
    renderPage()
    await loaded()

    fireEvent.click(screen.getByRole('button', { name: 'Size' }))

    expect(cards()[0]).toHaveTextContent('15 MUSD available')
    expect(cards()[1]).toHaveTextContent('2 MUSD available')
  })

  test('shows twenty orders at a time', async () => {
    pairs[`TML_${MUSD}`] = Array.from({ length: 45 }, (_, index) =>
      order({ id: `o${String(index).padStart(4, '0')}`, asked: 10, given: 1 }),
    )
    renderPage()
    await loaded()

    expect(cards()).toHaveLength(20)
    fireEvent.click(screen.getByTestId('swap-orders-more'))
    expect(cards()).toHaveLength(40)
    expect(screen.getByTestId('swap-orders-more')).toHaveTextContent(
      'Show 5 more',
    )
    fireEvent.click(screen.getByTestId('swap-orders-more'))
    expect(cards()).toHaveLength(45)
    expect(screen.queryByTestId('swap-orders-more')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Size' }))
    expect(cards()).toHaveLength(20)
    expect(screen.getByTestId('swap-orders-more')).toHaveTextContent(
      'Show 20 more',
    )
  })

  test('hides the sort for a single order', async () => {
    pairs[`TML_${MUSD}`] = [BEST]
    renderPage()
    await loaded()

    expect(
      screen.getByRole('button', { name: 'Size' }).closest('.sort'),
    ).toHaveClass('hidden')
  })
})

describe('the order details', () => {
  const openInfo = (id) =>
    fireEvent.click(within(cardOf(id)).getByTestId('order-card-info'))

  test('shows everything about the order', async () => {
    renderPage()
    await loaded()

    openInfo('best')

    const sheet = screen.getByTestId('order-sheet')
    expect(sheet).toHaveTextContent('MUSD for TML')
    expect(sheet).toHaveTextContent('0.2 MUSD per TML')
    expect(sheet).toHaveTextContent('1 MUSD = 5 TML')
    expect(sheet).toHaveTextContent('Filled 0%')
    expect(sheet).toHaveTextContent('2 of 2 MUSD left')
    expect(sheet).not.toHaveTextContent('not in the Mintlayer token list')
    expect(screen.getByTestId('order-sheet-details')).toHaveTextContent(
      [
        'Gives2 MUSDof 2 initially',
        'Asks10 TML',
        `Give currencyToken · MUSD${MUSD}`,
        'Ask currencyCoin · TML',
        'Ownertmt1owner',
        'Nonce0 · 0 fills',
        'Order IDbest',
      ].join(''),
    )
    expect(screen.getByTestId('order-sheet-use')).toHaveTextContent(
      'Use this order',
    )
  })

  test('counts a single fill', async () => {
    renderPage()
    await loaded()
    fireEvent.click(screen.getByTestId('swap-flip'))
    await loaded()

    openInfo('reverse')

    expect(screen.getByTestId('order-sheet-details')).toHaveTextContent(
      'Nonce1 · 1 fill',
    )
    expect(screen.getByTestId('order-sheet-details')).toHaveTextContent(
      `Ask currencyToken · MUSD${MUSD}`,
    )
  })

  test('uses the order and closes', async () => {
    renderPage()
    await loaded()
    openInfo('mid')

    fireEvent.click(screen.getByTestId('order-sheet-use'))

    expect(screen.queryByTestId('order-sheet')).not.toBeInTheDocument()
    expect(cardOf('mid')).toHaveAttribute('aria-pressed', 'true')
  })

  test('will not use an order too small for the amount', async () => {
    renderPage()
    await loaded()
    typeAmount('5')

    openInfo('small')

    expect(screen.getByTestId('order-sheet-use')).toHaveTextContent('Too small')
    expect(screen.getByTestId('order-sheet-use')).toBeDisabled()
  })

  test('copies the order id', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    renderPage()
    await loaded()
    openInfo('best')

    await act(async () => {
      fireEvent.click(screen.getByTestId('order-sheet-copy'))
    })

    expect(writeText).toHaveBeenCalledWith('best')
    expect(screen.getByTestId('toast')).toHaveTextContent('Order ID copied')
  })

  test('stays quiet when copying fails', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: jest.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    })
    renderPage()
    await loaded()
    openInfo('best')

    await act(async () => {
      fireEvent.click(screen.getByTestId('order-sheet-copy'))
    })

    expect(screen.queryByTestId('toast')).not.toBeInTheDocument()
  })

  test('copes without a clipboard', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    })
    renderPage()
    await loaded()
    openInfo('best')

    fireEvent.click(screen.getByTestId('order-sheet-copy'))

    expect(screen.queryByTestId('toast')).not.toBeInTheDocument()
  })

  test('closes on Escape', async () => {
    renderPage()
    await loaded()
    openInfo('best')

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByTestId('order-sheet')).not.toBeInTheDocument()
  })

  test('warns about a token outside the list', async () => {
    pairs[`TML_${HELD}`] = [
      order({ id: 'held', give: tokenOf(HELD), asked: 1, given: 3 }),
    ]
    renderPage({
      state: { get: HELD },
      mintlayer: {
        tokenBalances: {
          [HELD]: { balance: '1', token_info: { number_of_decimals: 8 } },
        },
      },
    })
    await loaded()

    expect(cardOf('held')).toHaveTextContent('Unlisted')
    openInfo('held')
    expect(screen.getByTestId('order-sheet')).toHaveTextContent(
      'not in the Mintlayer token list',
    )
  })
})

describe('empty and failed lists', () => {
  test('offers the reverse direction when nobody offers the pair', async () => {
    pairs[`TML_${MUSD}`] = [REVERSE]
    renderPage()
    await loaded()

    expect(caption()).toHaveTextContent('None for TML → MUSD')
    expect(screen.getByTestId('swap-no-orders')).toHaveTextContent(
      'Nobody is offering MUSD for TML right now. Try the reverse direction or another token.',
    )
    expect(screen.getByTestId('swap-rate')).toHaveTextContent('')

    expect(screen.getByTestId('swap-flip-empty')).toHaveTextContent(
      'Flip to MUSD → TML',
    )
    fireEvent.click(screen.getByTestId('swap-flip-empty'))
    await loaded()

    expect(screen.getByTestId('swap-pay-token')).toHaveTextContent('MUSD')
    expect(cards()).toHaveLength(1)
  })

  test('says the orders did not load and tries again', async () => {
    Mintlayer.getOrdersListByPair.mockRejectedValueOnce(new Error('down'))
    renderPage()
    await loaded()

    expect(screen.getByTestId('swap-orders-failed')).toHaveTextContent(
      'Orders did not load',
    )
    fireEvent.click(screen.getByTestId('swap-retry'))
    await waitFor(() => expect(cards()).toHaveLength(3))
    expect(Mintlayer.getOrdersListByPair).toHaveBeenCalledTimes(2)
  })
})

describe('review', () => {
  test('keeps the entry and hands the order to the review screen', async () => {
    let finish
    mockHooks.fill.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    renderPage()
    await loaded()
    typeAmount('5')

    fireEvent.click(review())

    expect(location.state).toEqual({
      pay: 'ML',
      get: MUSD,
      entered: '5',
      picked: null,
      sort: 'rate',
    })
    expect(location.pathname).toBe(PATH)
    expect(mockHooks.fill).toHaveBeenCalledWith({
      order_id: 'best',
      amount: '5',
      destination: 'tmt1receive',
    })
    expect(review()).toHaveTextContent('Preparing…')
    expect(review()).toBeDisabled()

    await act(async () => finish())
    expect(review()).toHaveTextContent('Review swap')
    expect(review()).toBeEnabled()
  })

  test('says why the swap could not be prepared until the entry changes', async () => {
    mockHooks.fill.mockRejectedValue(new Error('Not enough coin UTXOs'))
    renderPage()
    await loaded()
    typeAmount('5')

    await act(async () => {
      fireEvent.click(review())
    })

    expect(errorText()).toBe('Insufficient balance')
    expect(review()).toBeDisabled()
    typeAmount('6')
    expect(errorText()).toBe('')
    expect(review()).toBeEnabled()
  })

  test('falls back to a plain message', async () => {
    mockHooks.fill.mockRejectedValue({})
    renderPage()
    await loaded()
    typeAmount('5')

    await act(async () => {
      fireEvent.click(review())
    })

    expect(errorText()).toBe('Could not prepare this swap')
  })

  test('needs an address to receive on', async () => {
    renderPage({ mintlayer: { unusedAddresses: {} } })
    await loaded()

    typeAmount('5')

    expect(review()).toBeDisabled()
  })
})
