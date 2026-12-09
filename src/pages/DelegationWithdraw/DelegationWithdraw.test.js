import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import { AccountContext, MintlayerContext, SettingsContext } from '@Contexts'
import { Mintlayer } from '@APIs'
import { DelegationWithdrawBalance } from '@Helpers'

import { maturityOf } from '../StakePage/stakingMaturity'
import DelegationWithdrawPage from './DelegationWithdraw'

const DELEGATION_ID =
  'tdelg1d57nmkp24k0rh0fgsjnjy78wxql8wvgr420ncdsesvssvdgfcg6sx6262w'
const POOL_ID =
  'tpool10vs8jd9wmgqx4u0zvyk7pymuja9ntcrecctt7kse2qrtrurcr66ssu4ckn'
const DETAILS = { delegation_id: DELEGATION_ID, next_nonce: 3 }
const UTXOS = [{ outpoint: { source_id: 'aa', index: 0 } }]
const DELEGATIONS = [
  {
    delegation_id: DELEGATION_ID,
    pool_id: POOL_ID,
    balance: { decimal: '60' },
  },
]
const mockWallet = { current: null }

jest.mock('@Hooks', () => ({
  ...jest.requireActual('@Hooks'),
  useMlWalletInfo: () => mockWallet.current,
}))

jest.mock('../../utils/Helpers/ML/DelegationWithdrawBalance', () => ({
  enforceTransactionBalance: jest.fn((transaction) => ({
    transaction: { ...transaction, repaired: true },
  })),
}))

jest.mock('../StakePage/stakingMaturity', () => ({
  maturityOf: jest.fn(() => 7200),
}))

const built = { JSONRepresentation: { fee: { decimal: '0.183' } } }
let location

const Where = () => {
  location = useLocation()
  return null
}

const pageOf = ({
  client,
  accountID = 'account-1',
  delegations = DELEGATIONS,
} = {}) => (
  <AccountContext.Provider value={{ accountID }}>
    <SettingsContext.Provider value={{ networkType: 'testnet' }}>
      <MintlayerContext.Provider
        value={{
          client,
          mlDelegationList: delegations,
          currentHeight: 900,
        }}
      >
        <MemoryRouter
          initialEntries={[
            `/wallet/Mintlayer/staking/${DELEGATION_ID}/withdraw`,
          ]}
        >
          <Routes>
            <Route
              path="/wallet/:coinType/staking/:delegationId/withdraw"
              element={<DelegationWithdrawPage />}
            />
            <Route
              path="*"
              element={<Where />}
            />
          </Routes>
        </MemoryRouter>
      </MintlayerContext.Provider>
    </SettingsContext.Provider>
  </AccountContext.Provider>
)

const renderPage = (options) => render(pageOf(options))

const clientWith = (overrides = {}) => ({
  buildTransaction: jest.fn().mockResolvedValue(built),
  signTransaction: jest.fn().mockResolvedValue(undefined),
  ...overrides,
})

const amount = () => screen.getByTestId('withdraw-amount')
const review = () => screen.getByTestId('step-continue')
const notice = () => screen.getByTestId('withdraw-amount-error')
const fee = () => screen.getByTestId('withdraw-fee')

const WAITING =
  'A withdrawal from this delegation is still on its way: wait for its block'
const withdrawal = (accountId = 'account-1', network = 'testnet') => ({
  accountId,
  network,
  txid: 'tx-out',
  at: Date.now(),
  kind: 'withdrawn',
  to: DELEGATION_ID,
  asset: 'ml',
  atoms: '100',
  decimals: 11,
  fee: '1',
  spent: [],
})

beforeEach(() => {
  localStorage.clear()
  mockWallet.current = {
    balance: 10,
    utxos: UTXOS,
    unusedAddresses: { change: 'tmt1change', receive: 'tmt1receive' },
    fetchingBalances: false,
    fetchingUtxos: false,
  }
  jest.spyOn(Mintlayer, 'getDelegationDetails').mockResolvedValue([DETAILS])
  DelegationWithdrawBalance.enforceTransactionBalance.mockClear()
})

afterEach(() => {
  Mintlayer.getDelegationDetails.mockRestore()
})

test('asks how much to take out of the delegation', () => {
  renderPage({ client: clientWith() })

  expect(screen.getByRole('heading', { name: 'Withdraw' })).toBeVisible()
  expect(screen.getByLabelText('Step 1 of 2')).toBeInTheDocument()
  expect(screen.getByTestId('withdraw-source')).toHaveTextContent(
    '0Vtpool10vs8…4ckn',
  )
  expect(screen.getByText('Available 60.0000 ML')).toBeInTheDocument()
  expect(screen.getByTestId('security-note')).toHaveTextContent(
    'Withdrawn ML stays locked for 7,200 blocks (~10 days) before you can spend it.',
  )
  expect(maturityOf).toHaveBeenCalledWith(900, 'testnet')
  expect(review()).toBeDisabled()
})

test('names a delegation it no longer lists, with nothing to take', () => {
  renderPage({ client: clientWith(), delegations: null })

  expect(screen.getByTestId('withdraw-source')).toHaveTextContent(
    'tdelg1d57n…262w',
  )
  expect(screen.getByText('Available 0.0000 ML')).toBeInTheDocument()
})

test('quotes the fee from the delegation, then hands it to signing', async () => {
  const client = clientWith()
  renderPage({ client })

  fireEvent.change(amount(), { target: { value: '50' } })
  await waitFor(() =>
    expect(fee()).toHaveTextContent(
      'Network fee ≈ 0.183 ML, taken from the amount',
    ),
  )
  expect(Mintlayer.getDelegationDetails).toHaveBeenCalledWith([DELEGATION_ID])
  expect(client.buildTransaction).toHaveBeenCalledWith({
    type: 'DelegationWithdraw',
    params: {
      delegation_id: DELEGATION_ID,
      amount: 50,
      delegation_details: DETAILS,
    },
    opts: { withUTXO: UTXOS },
  })
  expect(
    DelegationWithdrawBalance.enforceTransactionBalance,
  ).toHaveBeenCalledWith(built, { networkType: 'testnet' })

  await act(async () => {
    fireEvent.click(review())
  })
  expect(client.signTransaction).toHaveBeenCalledWith({
    ...built,
    repaired: true,
  })
})

test('takes nothing more out while a withdrawal from it waits for its block', () => {
  localStorage.setItem(
    'ml_pending_transactions',
    JSON.stringify([{ ...withdrawal(), to: 'tdelg1other' }, withdrawal()]),
  )
  renderPage({ client: clientWith() })

  fireEvent.change(amount(), { target: { value: '50' } })

  expect(notice()).toHaveTextContent(WAITING)
  expect(review()).toBeDisabled()
})

test('lets a withdrawal through while one from another delegation waits', async () => {
  const client = clientWith()
  localStorage.setItem(
    'ml_pending_transactions',
    JSON.stringify([{ ...withdrawal(), to: 'tdelg1other' }]),
  )
  renderPage({ client })

  fireEvent.change(amount(), { target: { value: '50' } })
  await waitFor(() => expect(review()).toBeEnabled())
  expect(notice()).not.toHaveTextContent(WAITING)
})

test('turns away a withdrawal sent since the wallet last looked', async () => {
  const client = clientWith()
  localStorage.setItem(
    'ml_pending_transactions',
    JSON.stringify([
      withdrawal('account-2'),
      withdrawal('account-1', 'mainnet'),
    ]),
  )
  renderPage({ client })

  fireEvent.change(amount(), { target: { value: '50' } })
  await waitFor(() => expect(review()).toBeEnabled())
  await act(async () => {
    fireEvent.click(review())
  })
  expect(client.signTransaction).toHaveBeenCalledTimes(1)

  localStorage.setItem(
    'ml_pending_transactions',
    JSON.stringify([withdrawal()]),
  )
  await act(async () => {
    fireEvent.click(review())
  })

  expect(client.signTransaction).toHaveBeenCalledTimes(1)
  expect(notice()).toHaveTextContent(WAITING)
})

test('waits for the wallet’s coins before quoting', () => {
  mockWallet.current = { ...mockWallet.current, utxos: [] }
  renderPage({ client: clientWith() })

  fireEvent.change(amount(), { target: { value: '1' } })
  expect(notice()).toHaveTextContent(
    'Insufficient funds for the fee. Please wait for the wallet to sync or add coins to the wallet.',
  )
})

test('says nothing about funds while the wallet is still syncing', () => {
  mockWallet.current = {
    ...mockWallet.current,
    utxos: [],
    fetchingBalances: true,
  }
  renderPage({ client: clientWith() })

  expect(notice()).toBeEmptyDOMElement()
})

test('turns away more than the delegation holds', () => {
  const client = clientWith()
  renderPage({ client })

  fireEvent.change(amount(), { target: { value: '60.5' } })
  expect(notice()).toHaveTextContent('Not enough ML in this delegation')
  expect(review()).toBeDisabled()
})

test('fills in the whole delegation, the fee coming out of it', () => {
  renderPage({ client: clientWith() })

  fireEvent.click(screen.getByTestId('withdraw-max'))
  expect(amount()).toHaveValue('60')
})

test('says why the withdrawal could not be built', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const client = clientWith({
    buildTransaction: jest
      .fn()
      .mockRejectedValue(
        new Error(
          'DelegationWithdraw amount is smaller than the transaction fee',
        ),
      ),
  })
  renderPage({ client })

  fireEvent.change(amount(), { target: { value: '0.1' } })
  await waitFor(() =>
    expect(notice()).toHaveTextContent(
      'Amount is too small to cover the network fee',
    ),
  )
  expect(console.error).toHaveBeenCalledWith(
    'Fee calculation failed:',
    expect.any(Error),
  )
  console.error.mockRestore()
})

test('says why the withdrawal could not be handed to signing', async () => {
  const client = clientWith({
    signTransaction: jest.fn().mockRejectedValue({}),
  })
  renderPage({ client })

  fireEvent.change(amount(), { target: { value: '5' } })
  await waitFor(() => expect(review()).toBeEnabled())
  await act(async () => {
    fireEvent.click(review())
  })

  expect(notice()).toHaveTextContent('Fee calculation failed')
})

test('shows it is preparing while signing opens', async () => {
  let finish
  const client = clientWith({
    signTransaction: jest.fn(
      () => new Promise((resolve) => (finish = resolve)),
    ),
  })
  renderPage({ client })

  fireEvent.change(amount(), { target: { value: '5' } })
  await waitFor(() => expect(review()).toBeEnabled())
  await act(async () => {
    fireEvent.click(review())
  })
  expect(review()).toHaveTextContent('Preparing…')

  await act(async () => finish())
  expect(review()).toHaveTextContent('Review')
})

test('sends a locked-out visitor to the dashboard', () => {
  renderPage({ client: clientWith(), accountID: '' })

  expect(location.pathname).toBe('/dashboard')
})

test('waits for the SDK client, then quotes the fee', async () => {
  const view = renderPage({ client: null })

  fireEvent.change(amount(), { target: { value: '50' } })
  expect(fee()).toHaveTextContent('Network fee —')

  const client = clientWith()
  view.rerender(pageOf({ client }))
  await waitFor(() =>
    expect(fee()).toHaveTextContent(
      'Network fee ≈ 0.183 ML, taken from the amount',
    ),
  )
  expect(client.buildTransaction).toHaveBeenCalledTimes(1)
})
