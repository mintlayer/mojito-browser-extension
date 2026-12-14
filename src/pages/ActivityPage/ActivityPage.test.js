import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import { MintlayerContext, SettingsContext } from '@Contexts'

import ActivityPage from './ActivityPage'

const mockState = {}

jest.mock('@Hooks', () => ({
  useBtcWalletInfo: () => mockState.btc,
  useWideView: () => mockState.wide,
}))

jest.mock('@ContainerComponents', () => ({
  TransactionView: ({ chain, txid }) => (
    <p data-testid="transaction-view">{`${chain} ${txid}`}</p>
  ),
}))

let location
const Where = () => {
  location = useLocation()
  return null
}

const renderPage = (mintlayer = {}, network = 'mainnet') =>
  render(
    <SettingsContext.Provider value={{ networkType: network }}>
      <MintlayerContext.Provider
        value={{
          transactions: [
            { txid: 'm1', kind: 'sent', direction: 'out', value: 2, date: 30 },
            {
              txid: 'm2',
              kind: 'received',
              direction: 'in',
              value: 5,
              token_id: 'tkn',
            },
          ],
          tokenBalances: {},
          tokenMap: { tkn: 'TKN' },
          ...mintlayer,
        }}
      >
        <MemoryRouter initialEntries={['/activity']}>
          <Routes>
            <Route
              path="*"
              element={
                <>
                  <Where />
                  <ActivityPage />
                </>
              }
            />
          </Routes>
        </MemoryRouter>
      </MintlayerContext.Provider>
    </SettingsContext.Provider>,
  )

const titles = () =>
  screen
    .getAllByTestId('design-tx-row')
    .map((row) => row.querySelector('.title').textContent)

beforeEach(() => {
  mockState.wide = false
  mockState.btc = {
    transactions: [
      { txid: 'b1', kind: 'received', direction: 'in', value: 1, date: 20 },
    ],
  }
})

test('lists pending movements apart from the history of both chains, newest first', () => {
  renderPage()

  expect(screen.getAllByText('Pending').length).toBeGreaterThan(1)
  expect(titles()).toEqual(['Received TKN', 'Sent ML', 'Received BTC'])
})

test('filters by chain', () => {
  renderPage()

  fireEvent.click(screen.getByRole('button', { name: 'BTC' }))
  expect(titles()).toEqual(['Received BTC'])
  expect(screen.queryAllByText('Pending')).toHaveLength(0)

  fireEvent.click(screen.getByRole('button', { name: 'ML' }))
  expect(titles()).toEqual(['Received TKN', 'Sent ML'])
})

test('opens a pending or settled transaction on its own screen', () => {
  renderPage()

  fireEvent.click(screen.getAllByTestId('design-tx-row')[0])
  expect(location.pathname).toBe('/transaction/Mintlayer/m2')

  fireEvent.click(screen.getAllByTestId('design-tx-row')[2])
  expect(location.pathname).toBe('/transaction/Bitcoin/b1')
})

test('leaves a row without an id where it is', () => {
  mockState.btc = { transactions: [{ kind: 'received', value: 1, date: 5 }] }
  renderPage({ transactions: [] })

  fireEvent.click(screen.getByTestId('design-tx-row'))
  expect(location.pathname).toBe('/activity')
})

test('says so when there is nothing to show', () => {
  mockState.btc = { transactions: undefined }
  renderPage({ transactions: undefined })

  expect(
    screen.getByText(
      'No transactions — activity on the selected network shows here.',
    ),
  ).toBeInTheDocument()
})

test('keeps the transaction on its own screen in the popup', () => {
  renderPage()

  expect(screen.queryByTestId('activity-detail')).not.toBeInTheDocument()
  expect(screen.queryByTestId('network-badge')).not.toBeInTheDocument()
})

test('shows the first movement beside the list in the wide view', () => {
  mockState.wide = true
  renderPage({}, 'testnet')

  expect(screen.getByTestId('transaction-view')).toHaveTextContent(
    'Mintlayer m2',
  )
  const rows = screen.getAllByTestId('design-tx-row')
  expect(rows[0].parentElement).toHaveClass('selected')
  expect(rows[1].parentElement).toHaveClass('row')
  expect(screen.getByTestId('network-badge')).toHaveTextContent('Testnet')
})

test('picks a movement in place instead of leaving the list', () => {
  mockState.wide = true
  renderPage()

  fireEvent.click(screen.getAllByTestId('design-tx-row')[2])
  expect(location.pathname).toBe('/activity')
  expect(screen.getByTestId('transaction-view')).toHaveTextContent('Bitcoin b1')
  expect(screen.getAllByTestId('design-tx-row')[2].parentElement).toHaveClass(
    'selected',
  )

  fireEvent.click(screen.getByRole('button', { name: 'ML' }))
  expect(screen.getByTestId('transaction-view')).toHaveTextContent(
    'Mintlayer m2',
  )
})

test('shows no detail when nothing in the list can be opened', () => {
  mockState.wide = true
  mockState.btc = { transactions: [{ kind: 'received', value: 1, date: 5 }] }
  renderPage({ transactions: [] })

  expect(screen.queryByTestId('activity-detail')).not.toBeInTheDocument()
  expect(screen.getByTestId('design-tx-row').parentElement).toHaveClass('row')
})
