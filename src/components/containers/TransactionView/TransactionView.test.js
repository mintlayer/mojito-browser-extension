import { render, screen } from '@testing-library/react'

import { MintlayerContext, SettingsContext } from '@Contexts'

import TransactionView from './TransactionView'

const mockState = {}

jest.mock('@Hooks', () => ({
  useHiddenBalances: () => ({ hidden: false }),
  useCopyFeedback: () => ({ copied: false, copy: jest.fn() }),
  useBtcWalletInfo: () => mockState.btc,
  useExchangeRates: () => ({ exchangeRate: 2 }),
}))

const renderView = (props) =>
  render(
    <SettingsContext.Provider value={{ networkType: 'mainnet' }}>
      <MintlayerContext.Provider
        value={{
          transactions: [
            {
              txid: 'mltx',
              kind: 'received',
              direction: 'in',
              value: 4,
              date: 1757680320,
            },
          ],
          tokenBalances: {},
          tokenMap: {},
          fetchingTransactions: false,
        }}
      >
        <TransactionView {...props} />
      </MintlayerContext.Provider>
    </SettingsContext.Provider>,
  )

beforeEach(() => {
  mockState.btc = { transactions: [], fetchingTransactions: false }
})

test('shows the transaction it is given, with no route of its own', () => {
  renderView({ chain: 'Mintlayer', txid: 'mltx' })

  expect(screen.getByRole('heading', { name: 'Received' })).toBeVisible()
  expect(screen.getByTestId('transaction-amount')).toHaveTextContent('+4 ML')
})

test('says so when the transaction it is given is gone', () => {
  renderView({ chain: 'Bitcoin', txid: 'missing' })

  expect(screen.getByTestId('transaction-missing')).toHaveTextContent(
    'This transaction is no longer in your wallet’s history.',
  )
})
