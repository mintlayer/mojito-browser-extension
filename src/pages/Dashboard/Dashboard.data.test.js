import React from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { act, fireEvent, render, screen, within } from '@testing-library/react'

const mockState = {}

const resetState = () => {
  Object.assign(mockState, {
    btc: {
      balance: '1',
      fetchingBalances: false,
      btcApiAvailable: true,
      transactions: [],
    },
    ml: {
      balance: '10',
      tokenBalances: {},
      fetchingBalances: false,
      fetchingTokens: false,
    },
    rates: { btc: 2, ml: 3 },
    yesterday: { btc: 1, ml: 3 },
    tokenPrices: {},
    feed: {},
  })
}

jest.mock('@Hooks', () => ({
  __esModule: true,
  useHiddenBalances: jest.requireActual(
    '../../hooks/UseHiddenBalances/useHiddenBalances',
  ).default,
  useBtcWalletInfo: () => mockState.btc,
  useMlWalletInfo: () => mockState.ml,
  useExchangeRates: (coin) => ({ exchangeRate: mockState.rates[coin] }),
  useOneDayAgoExchangeRates: (coin) => ({
    yesterdayExchangeRate: mockState.yesterday[coin],
  }),
  useTokenPrices: () => ({ tokenPrices: mockState.tokenPrices }),
}))

jest.mock('@APIs', () => ({
  __esModule: true,
  PriceFeed: { toFeedTicker: (ticker) => mockState.feed[ticker] ?? null },
}))

jest.mock('@Entities', () => ({
  __esModule: true,
  Account: { getAccount: jest.fn() },
}))

jest.mock('@ContainerComponents', () => ({
  __esModule: true,
  Wallet: { NftList: () => <div data-testid="nft-list" /> },
}))

jest.mock('@ComposedComponents', () => ({
  __esModule: true,
  AccountHeader: jest.requireActual(
    '../../components/composed/AccountHeader/AccountHeader',
  ).default,
  BalanceSummary: jest.requireActual(
    '../../components/composed/BalanceSummary/BalanceSummary',
  ).default,
  PopUp: ({ children, allowClosing, setOpen }) => (
    <div
      data-testid="popup"
      data-closable={String(allowClosing)}
    >
      <button
        data-testid="popup-close"
        onClick={() => setOpen(false)}
      />
      {children}
    </div>
  ),
  AddWallet: ({ account, walletType, setAllowClosing }) => (
    <div data-testid="add-wallet">
      <span data-testid="add-wallet-type">{walletType.name}</span>
      <span data-testid="add-wallet-account">{account?.id ?? 'none'}</span>
      <button
        data-testid="lock-popup"
        onClick={() => setAllowClosing(false)}
      />
    </div>
  ),
  TxRow: ({ t }) => (
    <div
      data-testid="tx"
      data-type={t.kind}
      data-sym={t.sym}
      data-chain={t.chain}
      data-amount={String(t.amount)}
      data-hidden={String(t.hidden)}
      onClick={t.onClick}
    />
  ),
  AssetRow: ({ a }) => (
    <button
      data-testid="asset"
      data-asset={JSON.stringify(a)}
      onClick={a.onClick}
      disabled={!a.onClick}
    >
      {a.name}
    </button>
  ),
  BeSheet: ({ open, onClose, title, children }) =>
    open ? (
      <div data-testid="sheet">
        <span>{title}</span>
        <button
          data-testid="sheet-close"
          onClick={onClose}
        />
        {children}
      </div>
    ) : null,
  UpdateButton: () => <span data-testid="update-button" />,
}))

// eslint-disable-next-line import/first
import { AccountContext, MintlayerContext, SettingsContext } from '@Contexts'
// eslint-disable-next-line import/first
import { Account } from '@Entities'
// eslint-disable-next-line import/first
import { BTC } from '@Helpers'
// eslint-disable-next-line import/first
import DashboardPage from './Dashboard'

const ADDRESSES = {
  btcAddresses: { btcReceivingAddresses: [{ bc1qaddress: {} }] },
  mlAddresses: { mlReceivingAddresses: ['mtc1address'] },
}

let location

const Where = () => {
  location = useLocation()
  return null
}

const renderDashboard = ({
  addresses = ADDRESSES,
  networkType = 'mainnet',
  transactions = [],
  tokenMap = {},
  accountID = 'acc1',
} = {}) =>
  render(
    <AccountContext.Provider
      value={{ addresses, accountName: 'Main wallet', accountID }}
    >
      <SettingsContext.Provider value={{ networkType }}>
        <MintlayerContext.Provider value={{ transactions, tokenMap }}>
          <MemoryRouter initialEntries={['/dashboard']}>
            <Routes>
              <Route
                path="*"
                element={
                  <>
                    <Where />
                    <DashboardPage />
                  </>
                }
              />
            </Routes>
          </MemoryRouter>
        </MintlayerContext.Provider>
      </SettingsContext.Provider>
    </AccountContext.Provider>,
  )

const assets = () =>
  screen.queryAllByTestId('asset').map((row) => JSON.parse(row.dataset.asset))

const token = (ticker, balance, decimals = 2) => ({
  balance,
  token_info: {
    token_ticker: { string: ticker },
    number_of_decimals: decimals,
  },
})

beforeEach(() => {
  resetState()
  localStorage.clear()
  Account.getAccount.mockReset()
  Account.getAccount.mockResolvedValue({ id: 'acc1' })
})

describe('assets', () => {
  test('lists both coins with their worth and day change on mainnet', async () => {
    renderDashboard()
    await act(async () => {})

    expect(assets()).toEqual([
      {
        id: 'Bitcoin',
        name: 'Bitcoin',
        symbol: 'BTC',
        type: 'coin',
        chain: 'Bitcoin',
        amount: 1,
        price: 2,
        change24h: 100,
        testnet: false,
        hidden: false,
        disabled: false,
      },
      {
        id: 'Mintlayer',
        name: 'Mintlayer',
        symbol: 'ML',
        type: 'coin',
        chain: 'Mintlayer',
        amount: 10,
        price: 3,
        change24h: 0,
        testnet: false,
        hidden: false,
        disabled: false,
      },
    ])
    expect(screen.getByTestId('balance-amount')).toHaveTextContent('$32.00')
    expect(screen.getByTestId('balance-change')).toHaveTextContent('+')
    expect(screen.queryByTestId('connect-item')).not.toBeInTheDocument()
    expect(screen.queryByText('No assets yet')).not.toBeInTheDocument()
  })

  test('opens a coin page from its row', () => {
    renderDashboard()

    fireEvent.click(screen.getByText('Mintlayer'))

    expect(location.pathname).toBe('/asset/Mintlayer')
  })

  test('greys out Bitcoin while its API is down', () => {
    mockState.btc.btcApiAvailable = false
    renderDashboard()

    const [bitcoin] = assets()
    expect(bitcoin.disabled).toBe(true)
    expect(screen.getByText('Bitcoin')).toBeDisabled()
  })

  test('shows no day change when yesterday is unknown', () => {
    mockState.yesterday = { btc: null, ml: null }
    renderDashboard()

    expect(assets().map((asset) => asset.change24h)).toEqual([0, 0])
    expect(screen.getByTestId('balance-change')).toHaveTextContent('+0.00%')
  })

  test('counts a missing balance as zero and hides the change', () => {
    mockState.btc.balance = ''
    mockState.ml.balance = ''
    renderDashboard()

    expect(assets().map((asset) => asset.amount)).toEqual([0, 0])
    expect(screen.getByTestId('balance-amount')).toHaveTextContent('$0.00')
    expect(screen.queryByTestId('balance-change')).not.toBeInTheDocument()
  })

  test('drops every fiat figure on testnet', () => {
    mockState.ml.tokenBalances = { t1: token('MTK', '5') }
    renderDashboard({ networkType: 'testnet' })

    assets().forEach((asset) => {
      expect(asset.price).toBeUndefined()
      expect(asset.testnet).toBe(true)
    })
    expect(assets()[0].change24h).toBeUndefined()
    expect(screen.getByTestId('balance-amount')).toHaveTextContent('—')
    expect(screen.queryByTestId('balance-change')).not.toBeInTheDocument()
  })

  test('adds tokens after the coins, priced when the feed knows them', () => {
    mockState.feed = { mlUSDT: 'USDT' }
    mockState.tokenPrices = { USDT: 1 }
    mockState.ml.tokenBalances = {
      tUsdt: token('mlUSDT', '4', 6),
      tOther: token('OHF', '7'),
    }
    renderDashboard()

    const [, , usdt, other] = assets()
    expect(usdt).toEqual({
      id: 'tUsdt',
      name: 'mlUSDT',
      symbol: 'mlUSDT',
      type: 'token',
      chain: 'Mintlayer',
      amount: 4,
      price: 1,
      decimals: 6,
      testnet: false,
      hidden: false,
    })
    expect(other.price).toBeUndefined()
    expect(other.decimals).toBe(2)
    expect(screen.getByTestId('balance-amount')).toHaveTextContent('$36.00')

    fireEvent.click(screen.getByText('OHF'))
    expect(location.pathname).toBe('/asset/tOther')
  })

  test('copes with no token data at all', () => {
    mockState.ml.tokenBalances = undefined
    renderDashboard()
    expect(assets().map((asset) => asset.name)).toEqual([
      'Bitcoin',
      'Mintlayer',
    ])
  })

  test('shows a token with no balance as zero', () => {
    mockState.ml.tokenBalances = { t1: token('MTK', '') }
    renderDashboard()
    expect(assets()[2].amount).toBe(0)
  })

  test('does not list the loading placeholder as a token', () => {
    mockState.ml.fetchingTokens = true
    renderDashboard()

    expect(assets().map((asset) => asset.name)).toEqual([
      'Bitcoin',
      'Mintlayer',
    ])
  })

  test('offers to add wallets that are missing', async () => {
    renderDashboard({ addresses: null })
    await act(async () => {})

    expect(assets()).toEqual([])
    expect(screen.getByText('No assets yet')).toBeInTheDocument()
    const rows = screen.getAllByTestId('connect-item')
    expect(rows.map((row) => row.textContent)).toEqual([
      'Add Bitcoin walletConnect it to this account',
      'Add Mintlayer walletConnect it to this account',
    ])

    fireEvent.click(rows[1])
    expect(screen.getByTestId('add-wallet-type')).toHaveTextContent('Mintlayer')
    expect(screen.getByTestId('add-wallet-account')).toHaveTextContent('acc1')
    expect(screen.getByTestId('popup')).toHaveAttribute('data-closable', 'true')

    fireEvent.click(screen.getByTestId('lock-popup'))
    expect(screen.getByTestId('popup')).toHaveAttribute(
      'data-closable',
      'false',
    )

    fireEvent.click(screen.getByTestId('popup-close'))
    expect(screen.queryByTestId('popup')).not.toBeInTheDocument()

    fireEvent.click(rows[0])
    expect(screen.getByTestId('popup')).toHaveAttribute('data-closable', 'true')
  })

  test('offers Bitcoin when only Mintlayer is connected', () => {
    renderDashboard({ addresses: { mlAddresses: ADDRESSES.mlAddresses } })

    expect(assets().map((asset) => asset.name)).toEqual(['Mintlayer'])
    expect(screen.getByTestId('connect-item')).toHaveTextContent(
      'Add Bitcoin wallet',
    )
  })

  test.each([
    ['no receiving list', { mlAddresses: {} }],
    ['an empty receiving list', { mlAddresses: { mlReceivingAddresses: [] } }],
    ['an empty BTC entry', { btcAddresses: { btcReceivingAddresses: [null] } }],
  ])('skips a coin with %s', (_, addresses) => {
    renderDashboard({ addresses })
    expect(assets()).toEqual([])
    expect(screen.getAllByTestId('connect-item')).toHaveLength(2)
  })
})

describe('account', () => {
  test('does not load an account into a page that is gone', async () => {
    let resolve
    Account.getAccount.mockReturnValue(new Promise((r) => (resolve = r)))
    const { unmount } = renderDashboard()

    unmount()
    await act(async () => resolve({ id: 'late' }))

    expect(Account.getAccount).toHaveBeenCalledWith('acc1')
  })

  test('logs an account that cannot be loaded', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {})
    Account.getAccount.mockRejectedValue(new Error('db'))
    renderDashboard({ addresses: null })
    await act(async () => {})

    fireEvent.click(screen.getAllByTestId('connect-item')[0])
    expect(screen.getByTestId('add-wallet-account')).toHaveTextContent('none')
    expect(consoleError).toHaveBeenCalledWith(
      'Failed to load current account:',
      expect.any(Error),
    )
    consoleError.mockRestore()
  })
})

describe('balance privacy', () => {
  test('starts hidden when it was hidden last time and remembers a change', () => {
    localStorage.setItem('hideBalances', 'true')
    renderDashboard()

    expect(assets()[0].hidden).toBe(true)
    expect(screen.getByTestId('balance-amount')).toHaveTextContent('••••••')

    fireEvent.click(screen.getByTestId('toggle-hidden'))
    expect(assets()[0].hidden).toBe(false)
    expect(localStorage.getItem('hideBalances')).toBe('false')
  })
})

describe('activity', () => {
  test('merges both chains newest first, what waits for a block on top, and resolves token tickers', () => {
    mockState.btc.transactions = [
      { txid: 'b1', date: 20, direction: 'in', value: 1 },
    ]
    mockState.ml.tokenBalances = { tk: token('MTK', '1') }
    renderDashboard({
      transactions: [
        { txid: 'm1', date: 30, direction: 'out', value: 2 },
        { txid: 'm2', direction: 'in', value: 3, token_id: 'tk' },
        { txid: 'm3', date: 10, direction: 'in', value: 4, token_id: 'other' },
      ],
      tokenMap: { other: 'OTH' },
    })
    fireEvent.click(screen.getByRole('tab', { name: 'Activity' }))

    const rows = screen.getAllByTestId('tx')
    expect(rows.map((row) => row.dataset.sym)).toEqual([
      'MTK',
      'ML',
      'BTC',
      'OTH',
    ])
    expect(rows.map((row) => row.dataset.chain)).toEqual([
      'Mintlayer',
      'Mintlayer',
      'Bitcoin',
      'Mintlayer',
    ])
    expect(rows.map((row) => row.dataset.type)).toEqual([
      'received',
      'sent',
      'received',
      'received',
    ])
    expect(screen.queryByText('No activity yet')).not.toBeInTheDocument()
  })

  test('orders undated Bitcoin activity first and masks it when hidden', () => {
    localStorage.setItem('hideBalances', 'true')
    mockState.btc.transactions = [
      { txid: 'b0', direction: 'in', value: 1 },
      { txid: 'b1', date: 5, direction: 'out', value: 1 },
    ]
    renderDashboard()
    fireEvent.click(screen.getByRole('tab', { name: 'Activity' }))

    const rows = screen.getAllByTestId('tx')
    expect(rows.map((row) => row.dataset.type)).toEqual(['received', 'sent'])
    rows.forEach((row) => expect(row.dataset.hidden).toBe('true'))
  })

  test('shows only the latest ten and leaves the rest to the activity page', () => {
    mockState.btc.transactions = []
    renderDashboard({
      transactions: Array.from({ length: 12 }, (_, i) => ({
        txid: `m${i}`,
        date: i + 1,
        direction: 'in',
        value: i + 1,
      })),
    })
    fireEvent.click(screen.getByRole('tab', { name: 'Activity' }))

    expect(
      screen.getAllByTestId('tx').map((row) => row.dataset.amount),
    ).toEqual(['12', '11', '10', '9', '8', '7', '6', '5', '4', '3'])
  })

  test('opens a transaction on its own screen', () => {
    mockState.btc.transactions = [
      { txid: 'b1', date: 20, direction: 'in', value: 1 },
      { date: 10, direction: 'in', value: 1 },
    ]
    renderDashboard({ transactions: [] })
    fireEvent.click(screen.getByRole('tab', { name: 'Activity' }))

    const [withId, withoutId] = screen.getAllByTestId('tx')
    fireEvent.click(withoutId)
    expect(location.pathname).toBe('/dashboard')
    fireEvent.click(withId)
    expect(location.pathname).toBe('/transaction/Bitcoin/b1')
  })

  test('copes with no transaction lists at all', () => {
    mockState.btc.transactions = undefined
    renderDashboard({ transactions: null })
    fireEvent.click(screen.getByRole('tab', { name: 'Activity' }))

    expect(screen.getByText('No activity yet')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('activity-see-all'))
    expect(location.pathname).toBe('/activity')
  })
})

describe('navigation', () => {
  test('the quick actions lead to their flows', () => {
    renderDashboard()

    fireEvent.click(screen.getByText('Receive'))
    expect(location.pathname).toBe('/receive')
    fireEvent.click(screen.getByText('Swap'))
    expect(location.pathname).toBe('/wallet/Mintlayer/order-swap')
    fireEvent.click(screen.getByText('Stake'))
    expect(location.pathname).toBe('/staking')
  })

  test('Send starts the send flow, where the asset is chosen', () => {
    renderDashboard({ addresses: null })

    fireEvent.click(screen.getByTestId('quick-send'))

    expect(location.pathname).toBe('/send')
    expect(screen.queryByTestId('sheet')).not.toBeInTheDocument()
  })

  test('the NFTs tab lists NFTs and links to all of them', () => {
    renderDashboard()

    fireEvent.click(screen.getByRole('tab', { name: 'NFTs' }))
    expect(screen.getByTestId('nft-list')).toBeInTheDocument()
    expect(screen.queryAllByTestId('asset')).toHaveLength(0)

    fireEvent.click(screen.getByTestId('nft-see-all'))
    expect(location.pathname).toBe('/wallet/Mintlayer/nft')
  })
})

test('treats a missing day statistic as no change', () => {
  const getStats = jest.spyOn(BTC, 'getStats').mockReturnValue([])
  renderDashboard()

  expect(screen.getByTestId('balance-change')).toHaveTextContent('+0.00%')
  getStats.mockRestore()
})

describe('wide view side', () => {
  test('splits the worth across the holdings', () => {
    renderDashboard()

    expect(
      within(screen.getByTestId('allocation'))
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['ML94%', 'BTC6%'])
  })

  test('shows no split on testnet, where nothing has a price', () => {
    renderDashboard({ networkType: 'testnet' })

    expect(screen.queryByTestId('allocation')).not.toBeInTheDocument()
    expect(screen.getByTestId('side-staking')).toBeInTheDocument()
  })

  test('sums up staking and locked coins of a Mintlayer wallet', () => {
    renderDashboard()

    expect(screen.getByTestId('side-staking')).toHaveTextContent('0 ML')
    expect(screen.getByTestId('side-locked')).toHaveTextContent('0 ML')
  })

  test('offers no Mintlayer summary to a Bitcoin-only account', () => {
    renderDashboard({ addresses: { btcAddresses: ADDRESSES.btcAddresses } })

    expect(screen.queryByTestId('side-staking')).not.toBeInTheDocument()
    expect(screen.queryByTestId('side-locked')).not.toBeInTheDocument()
  })

  test('puts the refresh control in the wallet header', () => {
    renderDashboard()

    expect(
      within(screen.getByTestId('account-header')).getByTestId('update-button'),
    ).toBeInTheDocument()
  })
})
