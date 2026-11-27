import React from 'react'
import { MemoryRouter } from 'react-router'
import { render, screen, fireEvent } from '@testing-library/react'

const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})

jest.mock('@Hooks', () => ({
  __esModule: true,
  useBtcWalletInfo: () => ({
    balance: '0',
    fetchingBalances: false,
    btcApiAvailable: true,
    transactions: [],
  }),
  useMlWalletInfo: () => ({
    balance: '100',
    tokenBalances: {},
    fetchingBalances: false,
    fetchingTokens: false,
  }),
  useExchangeRates: () => ({ exchangeRate: 1 }),
  useOneDayAgoExchangeRates: () => ({ yesterdayExchangeRate: 1 }),
  useTokenPrices: () => ({ tokenPrices: {} }),
}))

jest.mock('src/hooks/UseOneDayAgoHist/useOneDayAgoHist', () => ({
  __esModule: true,
  default: () => ({ historyRates: [] }),
}))

jest.mock('@APIs', () => ({
  __esModule: true,
  PriceFeed: { toFeedTicker: () => null },
  // NFT images resolve through the gateway resolver — keep tests offline.
  Mintlayer: { resolveNftImage: jest.fn(async () => null) },
}))

jest.mock('@ComposedComponents', () => ({
  __esModule: true,
  AccountHeader: jest.requireActual(
    '../../components/composed/AccountHeader/AccountHeader',
  ).default,
  BalanceSummary: jest.requireActual(
    '../../components/composed/BalanceSummary/BalanceSummary',
  ).default,
  PopUp: ({ children }) => <div>{children}</div>,
  AddWallet: () => null,
  TxRow: () => null,
  AssetRow: () => null,
  BeSheet: ({ children }) => <div>{children}</div>,
}))

jest.mock('@Contexts', () => {
  const React = require('react')
  const makeCtx = (value) => React.createContext(value)
  return {
    __esModule: true,
    AccountContext: makeCtx({
      addresses: [],
      accountName: 'Test',
      accountID: 'acc1',
    }),
    SettingsContext: makeCtx({ networkType: 'mainnet' }),
    BitcoinContext: makeCtx({}),
    TransactionContext: makeCtx({}),
    MintlayerContext: makeCtx({
      transactions: [],
      tokenMap: {},
      nftData: [
        {
          token_id: 'tmltk1nft1',
          data: {
            name: { string: 'Dashboard NFT' },
            ticker: { string: 'DNFT' },
          },
        },
      ],
      fetchingNft: false,
    }),
  }
})

const renderPage = () =>
  render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>,
  )

// Required after the jest.mock hoisting block.
// eslint-disable-next-line import/first
const DashboardPage = require('./Dashboard').default

describe('Dashboard — NFTs tab', () => {
  beforeEach(() => localStorage.clear())

  afterAll(() => {
    errorSpy.mockRestore()
    warnSpy.mockRestore()
  })

  it('keeps NFT content out of the Assets tab', () => {
    renderPage()

    // NFT content is not rendered until the NFTs tab is selected
    expect(screen.queryByText('Dashboard NFT')).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Assets' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  it('shows the mobile header, balance and actions', () => {
    renderPage()

    expect(screen.getByText('Test')).toBeInTheDocument()
    expect(screen.getByTestId('balance-summary')).toBeInTheDocument()
    for (const label of ['Send', 'Receive', 'Swap', 'Stake']) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
    expect(screen.getByRole('tab', { name: 'Activity' })).toBeInTheDocument()
  })

  it('shows no fiat balance on testnet', () => {
    const { SettingsContext } = require('@Contexts')
    render(
      <MemoryRouter>
        <SettingsContext.Provider value={{ networkType: 'testnet' }}>
          <DashboardPage />
        </SettingsContext.Provider>
      </MemoryRouter>,
    )

    expect(screen.getByTestId('balance-amount')).toHaveTextContent('—')
    expect(screen.queryByTestId('balance-change')).not.toBeInTheDocument()
    expect(screen.getByTestId('network-badge')).toBeInTheDocument()
  })

  it('does not link the wallet name anywhere', () => {
    renderPage()

    expect(screen.getByTestId('account-name')).toHaveTextContent('Test')
    expect(
      screen.queryByRole('button', { name: /Test/ }),
    ).not.toBeInTheDocument()
  })

  it('masks the balance from the header eye', () => {
    renderPage()

    fireEvent.click(screen.getByTestId('toggle-hidden'))
    expect(screen.getByTestId('balance-amount')).toHaveTextContent('••••••')
  })

  it('renders real NFT tiles from the provider data', () => {
    renderPage()

    fireEvent.click(screen.getByText('NFTs'))

    expect(screen.getByTestId('nft-tile')).toBeInTheDocument()
    expect(screen.getByText('Dashboard NFT')).toBeInTheDocument()
    expect(screen.getByText('DNFT')).toBeInTheDocument()
    expect(
      screen.queryByText(/No NFTs in this wallet/i),
    ).not.toBeInTheDocument()
  })

  it('opens a chain chooser for Send instead of hardcoding the ML flow', () => {
    renderPage()

    fireEvent.click(screen.getByTestId('quick-send'))

    // both chains are offered; picking one closes the sheet (the choice
    // navigates to the per-chain send flow)
    expect(screen.getByText('Mintlayer')).toBeInTheDocument()
    expect(screen.getByText('Bitcoin')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Mintlayer'))
    expect(screen.queryAllByText('Send').length).toBeGreaterThan(0)
  })

  it('links to the full activity page from the Activity tab', () => {
    renderPage()

    fireEvent.click(screen.getByRole('tab', { name: 'Activity' }))
    expect(screen.getByTestId('activity-see-all')).toBeInTheDocument()
    expect(screen.getByText('No activity yet')).toBeInTheDocument()
  })

  it('links to the full NFT page from the NFTs tab', () => {
    renderPage()

    expect(screen.queryByTestId('nft-see-all')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('NFTs'))

    expect(screen.getByTestId('nft-see-all')).toBeInTheDocument()
  })
})
