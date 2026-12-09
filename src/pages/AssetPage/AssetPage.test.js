import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import { MintlayerContext, SettingsContext } from '@Contexts'

import AssetPage from './AssetPage'

const TOKEN_ID = 'tmltk1q2c7d9a4hm3'
const TRUNCATED_TOKEN_ID = 'tmltk1q2c7d9...1q2c7d9a4hm3'

const mockState = {}

jest.mock('@Hooks', () => ({
  useHiddenBalances: jest.requireActual(
    '../../hooks/UseHiddenBalances/useHiddenBalances',
  ).default,
  useCopyFeedback: jest.requireActual(
    '../../hooks/UseCopyFeedback/useCopyFeedback',
  ).default,
  useBtcWalletInfo: () => mockState.btc,
  useMlWalletInfo: (id) => mockState.ml(id),
  useExchangeRates: (coin) => ({ exchangeRate: mockState.rates[coin] }),
  useOneDayAgoExchangeRates: (coin) => ({
    yesterdayExchangeRate: mockState.yesterday[coin],
  }),
  useTokenPrices: () => ({ tokenPrices: mockState.tokenPrices }),
}))

jest.mock('@APIs', () => ({
  PriceFeed: { toFeedTicker: (ticker) => mockState.feed[ticker] },
}))

const token = (ticker, balance = 10) => ({
  balance,
  token_info: {
    token_id: TOKEN_ID,
    token_ticker: { string: ticker },
    number_of_decimals: 2,
  },
})

const lockedUtxo = (source, content) => ({
  outpoint: { source_id: source, index: 0 },
  utxo: {
    type: 'LockThenTransfer',
    lock: { type: 'UntilTime', content: { timestamp: String(content) } },
    value: { amount: { decimal: '1' } },
  },
})

let location
const Where = () => {
  location = useLocation()
  return null
}

const renderAt = (id, { network = 'mainnet', mintlayer = {} } = {}) =>
  render(
    <SettingsContext.Provider value={{ networkType: network }}>
      <MintlayerContext.Provider
        value={{
          tokenBalances: { [TOKEN_ID]: token('CBEAT') },
          lockedBalance: 0,
          lockedUtxos: [],
          transactions: [],
          currentHeight: 100,
          fetchingTokens: false,
          ...mintlayer,
        }}
      >
        <MemoryRouter initialEntries={[`/asset/${id}`]}>
          <Routes>
            <Route
              path="/asset/:id"
              element={
                <>
                  <Where />
                  <AssetPage />
                </>
              }
            />
            <Route
              path="*"
              element={<Where />}
            />
          </Routes>
        </MemoryRouter>
      </MintlayerContext.Provider>
    </SettingsContext.Provider>,
  )

const detail = () => screen.getByTestId('detail-card')
const detailValue = (label) =>
  within(detail()).getByText(label).nextElementSibling

beforeEach(() => {
  localStorage.clear()
  mockState.btc = {
    balance: '0.5',
    transactions: [{ direction: 'in', date: 1700000000, value: 1, txid: 'h1' }],
  }
  mockState.ml = (id) =>
    id === TOKEN_ID
      ? {
          balance: 10,
          transactions: [
            { direction: 'out', date: 1700000002, value: 2, txid: 'h4' },
          ],
        }
      : {
          balance: 162.596,
          transactions: [
            { direction: 'out', date: 1700000000, value: 5, txid: 'h2' },
            {
              direction: 'out',
              date: 1700000001,
              value: 0,
              fee: '0.5',
              kind: 'self',
              txid: 'h3',
            },
          ],
        }
  mockState.rates = { btc: 60000, ml: 0.0027 }
  mockState.yesterday = { btc: 50000, ml: 0.003 }
  mockState.tokenPrices = { usdt: 1 }
  mockState.feed = { mlUSDT: 'usdt' }
})

describe('a coin on mainnet', () => {
  test('shows Bitcoin the way the mobile wallet does', () => {
    renderAt('Bitcoin')

    expect(
      screen.getByRole('heading', { level: 1, name: 'Bitcoin' }),
    ).toBeInTheDocument()
    expect(screen.queryByTestId('network-badge')).not.toBeInTheDocument()
    expect(screen.queryByText('Token')).not.toBeInTheDocument()
    expect(screen.getByTestId('holding-balance')).toHaveTextContent('0.5 BTC')
    expect(screen.getByTestId('holding-worth')).toHaveTextContent('$30,000.00')
    expect(screen.getByTestId('change-chip')).toHaveTextContent('24h+20.00%')
    expect(detailValue('Price')).toHaveTextContent('$60,000.00')
    expect(detailValue('Network')).toHaveTextContent('Bitcoin')
    expect(detailValue('Asset')).toHaveTextContent('BTC · native')
    expect(screen.getByText('Received BTC')).toBeInTheDocument()
    expect(screen.queryByTestId('locked-entry')).not.toBeInTheDocument()
  })

  test('sends and receives Bitcoin', () => {
    renderAt('Bitcoin')

    fireEvent.click(screen.getByTestId('asset-send'))
    expect(location.pathname).toBe('/send')
    expect(location.state).toEqual({ asset: 'Bitcoin' })

    renderAt('Bitcoin')
    fireEvent.click(screen.getByTestId('asset-receive'))
    expect(location.pathname).toBe('/receive')
    expect(location.state).toEqual({ chain: 'Bitcoin' })
  })

  test('reads a balance written with separators, or none at all', () => {
    mockState.btc = { balance: '1 234.5', transactions: undefined }
    const { unmount } = renderAt('Bitcoin')
    expect(screen.getByTestId('holding-balance')).toHaveTextContent(
      '1,234.5 BTC',
    )
    expect(screen.getByText('No BTC transactions yet.')).toBeInTheDocument()
    unmount()

    mockState.btc = { balance: undefined, transactions: [] }
    renderAt('Bitcoin')
    expect(screen.getByTestId('holding-balance')).toHaveTextContent('0 BTC')
  })

  test('shows Mintlayer and calls a transfer to itself by its name', () => {
    renderAt('Mintlayer')

    expect(screen.getByTestId('holding-balance')).toHaveTextContent(
      '162.596 ML',
    )
    expect(screen.getByTestId('change-chip')).toHaveTextContent('-10.00%')
    expect(detailValue('Price')).toHaveTextContent('$0.0027')
    expect(detailValue('Asset')).toHaveTextContent('ML · native')
    expect(screen.getByText('Sent ML')).toBeInTheDocument()
    expect(screen.getByText('Sent to yourself')).toBeInTheDocument()
    expect(screen.getByText('-0.5 ML')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('asset-send'))
    expect(location.pathname).toBe('/send')
    expect(location.state).toEqual({ asset: 'Mintlayer' })
  })
})

describe('a coin on testnet', () => {
  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(1000 * 1000)
  })

  afterEach(() => {
    Date.now.mockRestore()
  })

  test('badges the network and leaves money out', () => {
    renderAt('Mintlayer', { network: 'testnet' })

    expect(screen.getByTestId('network-badge')).toHaveTextContent('Testnet')
    expect(screen.queryByTestId('holding-worth')).not.toBeInTheDocument()
    expect(screen.queryByTestId('change-chip')).not.toBeInTheDocument()
    expect(detailValue('Price')).toHaveTextContent('—')
    expect(detailValue('Network')).toHaveTextContent('Mintlayer Testnet')
  })

  test('leads to the locked coins with how many and how soon', () => {
    renderAt('Mintlayer', {
      network: 'testnet',
      mintlayer: {
        lockedBalance: 53.319,
        lockedUtxos: [lockedUtxo('a', 1000 + 90 * 60), lockedUtxo('b', 99999)],
      },
    })

    const entry = screen.getByTestId('locked-entry')
    expect(entry).toHaveTextContent('53.319 ML locked')
    expect(entry).toHaveTextContent('2 locks · next unlock in ~2 h')

    fireEvent.click(entry)
    expect(location.pathname).toBe('/wallet/Mintlayer/locked-balance')
  })

  test('counts a single lock as one', () => {
    renderAt('Mintlayer', {
      mintlayer: {
        lockedBalance: 1,
        lockedUtxos: [lockedUtxo('a', 1000 + 30 * 60)],
      },
    })

    expect(screen.getByTestId('locked-entry')).toHaveTextContent(
      '1 lock · next unlock in ~30 min',
    )
  })

  test('copes without locked coins or transactions loaded', () => {
    renderAt('Mintlayer', {
      mintlayer: { lockedUtxos: undefined, transactions: undefined },
    })

    expect(screen.queryByTestId('locked-entry')).not.toBeInTheDocument()
  })

  test('shows no locked coins for Bitcoin', () => {
    renderAt('Bitcoin', {
      mintlayer: {
        lockedBalance: 1,
        lockedUtxos: [lockedUtxo('a', 5000)],
      },
    })

    expect(screen.queryByTestId('locked-entry')).not.toBeInTheDocument()
  })
})

describe('a token', () => {
  test('is tagged a token, priced by nobody and named by its id', () => {
    const { container } = renderAt(TOKEN_ID)

    expect(
      screen.getByRole('heading', { level: 1, name: 'CBEAT' }),
    ).toBeInTheDocument()
    expect(
      within(screen.getByTestId('screen-title')).getByText('Token'),
    ).toBeInTheDocument()
    expect(screen.getByTestId('holding-balance')).toHaveTextContent('10 CBEAT')
    expect(screen.queryByTestId('holding-worth')).not.toBeInTheDocument()
    expect(screen.queryByTestId('change-chip')).not.toBeInTheDocument()
    expect(detailValue('Price')).toHaveTextContent('—')
    expect(detailValue('Token ID')).toHaveTextContent(TRUNCATED_TOKEN_ID)
    expect(
      within(detailValue('Token ID')).getByTestId('copy-btn'),
    ).toBeInTheDocument()
    expect(container.textContent).not.toContain(TOKEN_ID)
    expect(container.textContent).not.toContain('$')
    expect(screen.queryByTestId('token-icon-image')).not.toBeInTheDocument()
    expect(screen.getByText('Sent CBEAT')).toBeInTheDocument()
  })

  test('never wears the coin badge, whatever its ticker', () => {
    renderAt(TOKEN_ID, {
      mintlayer: { tokenBalances: { [TOKEN_ID]: token('ML') } },
    })

    expect(screen.getByTestId('token-badge')).toHaveTextContent('ML')
    expect(screen.getByText('Token')).toBeInTheDocument()
    expect(detailValue('Token ID')).toBeInTheDocument()
  })

  test('is priced when the feed quotes it, and is sent as ML tokens are', () => {
    renderAt(TOKEN_ID, {
      mintlayer: { tokenBalances: { [TOKEN_ID]: token('mlUSDT') } },
    })

    expect(screen.getByTestId('holding-worth')).toHaveTextContent('$10.00')
    expect(detailValue('Price')).toHaveTextContent('$1.00')

    fireEvent.click(screen.getByTestId('asset-send'))
    expect(location.pathname).toBe('/send')
    expect(location.state).toEqual({ asset: TOKEN_ID })
  })

  test('is received at the Mintlayer addresses', () => {
    renderAt(TOKEN_ID)

    fireEvent.click(screen.getByTestId('asset-receive'))
    expect(location.state).toEqual({ chain: 'Mintlayer' })
  })

  test('says it is looking while the tokens load, and then that it is gone', () => {
    const { unmount } = renderAt('tmltkdoesnotexist', {
      mintlayer: { fetchingTokens: true },
    })
    expect(screen.getByTestId('asset-missing')).toHaveTextContent(
      'Looking up your wallet…',
    )
    unmount()

    renderAt('tmltkdoesnotexist', { mintlayer: { tokenBalances: undefined } })
    expect(screen.getByTestId('asset-missing')).toHaveTextContent(
      'This wallet no longer holds it.',
    )
  })
})

test('opens a transaction on its own screen', () => {
  renderAt('Mintlayer')

  fireEvent.click(screen.getByText('Sent to yourself'))
  expect(location.pathname).toBe('/transaction/Mintlayer/h3')
})

test('leaves a transaction without an id where it is', () => {
  mockState.btc = {
    balance: '1',
    transactions: [{ direction: 'in', date: 1700000000, value: 1 }],
  }
  renderAt('Bitcoin')

  fireEvent.click(screen.getByText('Received BTC'))
  expect(location.pathname).toBe('/asset/Bitcoin')
})

test('masks every figure when amounts are hidden', () => {
  localStorage.setItem('hideBalances', 'true')
  renderAt('Mintlayer', {
    mintlayer: { lockedBalance: 2, lockedUtxos: [lockedUtxo('a', 9e12)] },
  })

  expect(screen.getByTestId('holding-balance')).toHaveTextContent('•••••• ML')
  expect(screen.getByTestId('holding-worth')).toHaveTextContent('•••')
  expect(screen.getByTestId('locked-entry')).toHaveTextContent(
    '•••••• ML locked',
  )
  screen
    .getAllByTestId('design-tx-row')
    .forEach((row) => expect(row).toHaveTextContent('••••••'))
})
