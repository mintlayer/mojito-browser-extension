import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'

import { MintlayerContext, SettingsContext } from '@Contexts'

import TransactionPage from './TransactionPage'

const DATE = new Date(2026, 8, 12, 14, 32).getTime() / 1000
const mockState = {}

jest.mock('@Hooks', () => ({
  useHiddenBalances: jest.requireActual(
    '../../hooks/UseHiddenBalances/useHiddenBalances',
  ).default,
  useCopyFeedback: jest.requireActual(
    '../../hooks/UseCopyFeedback/useCopyFeedback',
  ).default,
  useBtcWalletInfo: () => mockState.btc,
  useExchangeRates: (coin) => ({ exchangeRate: mockState.rates[coin] }),
}))

const mlTx = {
  txid: 'mltx',
  kind: 'sent',
  direction: 'out',
  value: 11,
  fee: '0.25',
  counterparty: 'mtc1payee',
  date: DATE,
  isConfirmed: true,
  confirmations: 42456,
}

const renderAt = (path, { network = 'mainnet', mintlayer = {} } = {}) =>
  render(
    <SettingsContext.Provider value={{ networkType: network }}>
      <MintlayerContext.Provider
        value={{
          transactions: [mlTx],
          tokenBalances: {},
          tokenMap: { tkn: 'TKN' },
          fetchingTransactions: false,
          ...mintlayer,
        }}
      >
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route
              path="/transaction/:chain/:txid"
              element={<TransactionPage />}
            />
          </Routes>
        </MemoryRouter>
      </MintlayerContext.Provider>
    </SettingsContext.Provider>,
  )

const value = (label) =>
  within(screen.getByTestId('detail-card')).getByText(label).nextElementSibling

beforeEach(() => {
  localStorage.clear()
  mockState.btc = {
    transactions: [
      {
        txid: 'btctx',
        kind: 'received',
        direction: 'in',
        value: 0.5,
        fee: 0.0001,
        counterparty: 'bc1payer',
        date: DATE,
        blockHeight: 900000,
      },
    ],
    currentBlockHeight: 900009,
    fetchingTransactions: false,
  }
  mockState.rates = { btc: 60000, ml: 2 }
  Object.assign(navigator, {
    clipboard: { writeText: jest.fn().mockResolvedValue(undefined) },
  })
})

afterEach(() => {
  jest.useRealTimers()
})

test('shows a Mintlayer payment the way the mobile wallet does', () => {
  renderAt('/transaction/Mintlayer/mltx')

  expect(screen.getByRole('heading', { level: 1, name: 'Sent' })).toBeVisible()
  expect(screen.getByRole('status')).toHaveTextContent('Confirmed')
  expect(screen.getByTestId('transaction-amount')).toHaveTextContent('-11 ML')
  expect(screen.getByTestId('transaction-fiat')).toHaveTextContent('≈ $22.00')
  expect(
    screen.queryByTestId('transaction-swapped-for'),
  ).not.toBeInTheDocument()
  expect(value('To')).toHaveTextContent('mtc1payee')
  expect(value('To')).toHaveClass('valueMono')
  expect(value('Network')).toHaveTextContent('Mintlayer')
  expect(value('Network fee')).toHaveTextContent('0.25 ML')
  expect(value('Date')).toHaveTextContent('12 Sep 2026, 14:32')
  expect(value('Confirmations')).toHaveTextContent('42,456')
  expect(value('TX ID')).toHaveTextContent('mltx')
  expect(screen.getByTestId('transaction-explorer')).toHaveAttribute(
    'href',
    'https://explorer.mintlayer.org/tx/mltx',
  )
  expect(
    screen.getByText('This transaction is final and recorded on-chain.'),
  ).toBeInTheDocument()
})

test('shows a Bitcoin receipt with its confirmations', () => {
  renderAt('/transaction/Bitcoin/btctx', { network: 'testnet' })

  expect(screen.getByRole('heading', { name: 'Received' })).toBeVisible()
  expect(screen.getByTestId('transaction-amount')).toHaveTextContent('+0.5 BTC')
  expect(screen.queryByTestId('transaction-fiat')).not.toBeInTheDocument()
  expect(value('From')).toHaveTextContent('bc1payer')
  expect(value('Network')).toHaveTextContent('Bitcoin Testnet')
  expect(screen.queryByText('Network fee')).not.toBeInTheDocument()
  expect(value('Confirmations')).toHaveTextContent('10')
  expect(screen.getByTestId('transaction-explorer')).toHaveAttribute(
    'href',
    expect.stringContaining('btctx'),
  )
})

test('shows both legs of a token swap', () => {
  renderAt('/transaction/Mintlayer/swap', {
    mintlayer: {
      transactions: [
        {
          txid: 'swap',
          kind: 'swap',
          direction: 'out',
          token_id: 'tkn',
          value: {
            from: { Coin: 'Coin', amount: '1.5' },
            to: { token_id: 'tkn', amount: '250' },
          },
          isConfirmed: false,
        },
      ],
    },
  })

  expect(screen.getByRole('status')).toHaveTextContent('Pending')
  expect(screen.getByTestId('transaction-amount')).toHaveTextContent('-1.5 ML')
  expect(screen.getByTestId('transaction-swapped-for')).toHaveTextContent(
    '+250 TKN',
  )
  expect(screen.queryByText('To')).not.toBeInTheDocument()
  expect(value('Confirmations')).toHaveTextContent('0 of 1')
})

test('reads a token amount to its own decimals', () => {
  renderAt('/transaction/Mintlayer/tok', {
    mintlayer: {
      tokenBalances: {
        tkn: {
          token_info: {
            token_ticker: { string: 'TKN' },
            number_of_decimals: 2,
          },
        },
      },
      transactions: [
        {
          txid: 'tok',
          kind: 'received',
          direction: 'in',
          token_id: 'tkn',
          value: 10.256,
          date: DATE,
          isConfirmed: true,
        },
      ],
    },
  })

  expect(screen.getByTestId('transaction-amount')).toHaveTextContent(
    '+10.25 TKN',
  )
  expect(screen.queryByTestId('transaction-fiat')).not.toBeInTheDocument()
})

test('masks the figures when amounts are hidden', () => {
  localStorage.setItem('hideBalances', 'true')
  renderAt('/transaction/Mintlayer/swap', {
    mintlayer: {
      transactions: [
        {
          ...mlTx,
          txid: 'swap',
          kind: 'swap',
          value: {
            from: { amount: '1' },
            to: { token_id: 'tkn', amount: '2' },
          },
        },
      ],
    },
  })

  expect(screen.getByTestId('transaction-amount')).toHaveTextContent('••••••')
  expect(screen.getByTestId('transaction-swapped-for')).toHaveTextContent(
    '••••••',
  )
  expect(value('Network fee')).toHaveTextContent('•••')
})

test('masks the worth when amounts are hidden', () => {
  localStorage.setItem('hideBalances', 'true')
  renderAt('/transaction/Mintlayer/mltx')

  expect(screen.getByTestId('transaction-fiat')).toHaveTextContent('•••')
})

test('copies the id and says so for a moment', async () => {
  jest.useFakeTimers()
  renderAt('/transaction/Mintlayer/mltx')

  await act(async () => {
    fireEvent.click(screen.getByTestId('transaction-copy'))
  })
  expect(navigator.clipboard.writeText).toHaveBeenCalledWith('mltx')
  expect(screen.getByTestId('transaction-copy')).toHaveTextContent('Copied')

  await act(async () => {
    fireEvent.click(screen.getByTestId('transaction-copy'))
  })
  act(() => {
    jest.advanceTimersByTime(1500)
  })
  expect(screen.getByTestId('transaction-copy')).toHaveTextContent('Copy TX ID')
})

test('never says it copied what the clipboard refused', async () => {
  navigator.clipboard.writeText.mockRejectedValueOnce(new Error('denied'))
  renderAt('/transaction/Mintlayer/mltx')

  await act(async () => {
    fireEvent.click(screen.getByTestId('transaction-copy'))
  })
  expect(screen.getByTestId('transaction-copy')).toHaveTextContent('Copy TX ID')
})

test('says it is looking while the history loads, and then that it is gone', () => {
  mockState.btc.fetchingTransactions = true
  const { unmount } = renderAt('/transaction/Bitcoin/missing')
  expect(screen.getByRole('heading', { name: 'Transaction' })).toBeVisible()
  expect(screen.getByTestId('transaction-missing')).toHaveTextContent(
    'Looking up your wallet…',
  )
  unmount()

  const { unmount: again } = renderAt('/transaction/Mintlayer/missing', {
    mintlayer: { fetchingTransactions: true },
  })
  expect(screen.getByTestId('transaction-missing')).toHaveTextContent(
    'Looking up your wallet…',
  )
  again()

  renderAt('/transaction/Mintlayer/missing', {
    mintlayer: { transactions: undefined },
  })
  expect(screen.getByTestId('transaction-missing')).toHaveTextContent(
    'This transaction is no longer in your wallet’s history.',
  )
})

test('knows no transaction on a chain it does not have', () => {
  renderAt('/transaction/Ethereum/mltx', {
    mintlayer: { fetchingTransactions: true },
  })
  expect(screen.getByTestId('transaction-missing')).toHaveTextContent(
    'This transaction is no longer in your wallet’s history.',
  )
})

test('copes with a Bitcoin history that has not loaded', () => {
  mockState.btc = { transactions: undefined }
  renderAt('/transaction/Bitcoin/btctx')
  expect(screen.getByTestId('transaction-missing')).toBeInTheDocument()
})
