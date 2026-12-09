import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import { MintlayerContext } from '@Contexts'

import ActivityPage from './ActivityPage'

const mockState = {}

jest.mock('@Hooks', () => ({
  useBtcWalletInfo: () => mockState.btc,
}))

let location
const Where = () => {
  location = useLocation()
  return null
}

const renderPage = (mintlayer = {}) =>
  render(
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
    </MintlayerContext.Provider>,
  )

const titles = () =>
  screen
    .getAllByTestId('design-tx-row')
    .map((row) => row.querySelector('.title').textContent)

beforeEach(() => {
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
