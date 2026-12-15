import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import { AccountContext, MintlayerContext, SettingsContext } from '@Contexts'

import CreateDelegationPage from './CreateDelegation'

const POOL_ID =
  'tpool10vs8jd9wmgqx4u0zvyk7pymuja9ntcrecctt7kse2qrtrurcr66ssu4ckn'
const UTXOS = [{ outpoint: { source_id: 'aa', index: 0 } }]
const mockWallet = { current: null }

jest.mock('@Hooks', () => ({
  ...jest.requireActual('@Hooks'),
  useMlWalletInfo: () => mockWallet.current,
}))

const built = { JSONRepresentation: { fee: { decimal: '0.23' } } }
let location

const Where = () => {
  location = useLocation()
  return null
}

const pageOf = ({
  client,
  accountID = 'account-1',
  state,
  fetchDelegations = jest.fn(),
} = {}) => (
  <AccountContext.Provider value={{ accountID }}>
    <SettingsContext.Provider value={{ networkType: 'testnet' }}>
      <MintlayerContext.Provider value={{ client, fetchDelegations }}>
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/wallet/Mintlayer/staking/create-delegation',
              state,
            },
          ]}
        >
          <Routes>
            <Route
              path="/wallet/Mintlayer/staking/create-delegation"
              element={<CreateDelegationPage />}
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

const pool = () => screen.getByTestId('delegation-pool')
const review = () => screen.getByTestId('step-continue')
const notice = () => screen.getByTestId('delegation-error')
const fee = () => screen.getByTestId('delegation-fee')

const WAITING = 'Your delegation to this pool is still confirming'
const delegation = (accountId = 'account-1', network = 'testnet') => ({
  accountId,
  network,
  txid: 'tx-made',
  at: Date.now(),
  kind: 'delegation-created',
  to: POOL_ID,
  asset: 'ml',
  atoms: '0',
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
})

test('asks which pool to delegate to', () => {
  renderPage({ client: clientWith() })

  expect(screen.getByRole('heading', { name: 'Delegate' })).toBeVisible()
  expect(screen.getByLabelText('Step 1 of 2')).toBeInTheDocument()
  expect(
    screen.getByText('Pick the staking pool your ML will work with.'),
  ).toBeInTheDocument()
  expect(screen.getByLabelText('Pool ID')).toHaveValue('')
  expect(screen.getByTestId('security-note')).toHaveTextContent(
    'Creating a delegation costs only the network fee. Add ML to it next to start earning.',
  )
  expect(fee()).toHaveTextContent('Network fee —')
  expect(fee()).toHaveAttribute('aria-live', 'polite')
  expect(review()).toBeDisabled()
})

test('makes no second delegation to a pool while the first waits for its block', () => {
  localStorage.setItem(
    'ml_pending_transactions',
    JSON.stringify([{ ...delegation(), to: 'tpool1other' }, delegation()]),
  )
  renderPage({ client: clientWith(), state: { pool_id: POOL_ID } })

  expect(notice()).toHaveTextContent(WAITING)
  expect(review()).toBeDisabled()
})

test('turns away a delegation to the pool made since the wallet last looked', async () => {
  const client = clientWith()
  localStorage.setItem(
    'ml_pending_transactions',
    JSON.stringify([
      delegation('account-2'),
      delegation('account-1', 'mainnet'),
      { ...delegation(), to: 'tpool1other' },
    ]),
  )
  renderPage({ client, state: { pool_id: POOL_ID } })

  await waitFor(() => expect(review()).toBeEnabled())
  await act(async () => {
    fireEvent.click(review())
  })
  expect(client.signTransaction).toHaveBeenCalledTimes(1)

  localStorage.setItem(
    'ml_pending_transactions',
    JSON.stringify([delegation()]),
  )
  await act(async () => {
    fireEvent.click(review())
  })

  expect(client.signTransaction).toHaveBeenCalledTimes(1)
  expect(notice()).toHaveTextContent(WAITING)
})

test('turns away something that is not a pool ID', () => {
  const client = clientWith()
  renderPage({ client })

  fireEvent.change(pool(), { target: { value: 'tpool1notapool' } })

  expect(screen.getByTestId('delegation-pool-error')).toHaveTextContent(
    'This doesn’t look like a pool ID',
  )
  expect(client.buildTransaction).not.toHaveBeenCalled()
  expect(review()).toBeDisabled()
})

test('quotes the fee for the pool a site asked for, then hands it to signing', async () => {
  const client = clientWith({
    signTransaction: jest.fn().mockResolvedValue('signed'),
  })
  const fetchDelegations = jest.fn()
  renderPage({ client, state: { pool_id: POOL_ID }, fetchDelegations })

  expect(pool()).toHaveValue(POOL_ID)
  await waitFor(() => expect(fee()).toHaveTextContent('Network fee ≈ 0.23 ML'))
  expect(client.buildTransaction).toHaveBeenCalledWith({
    type: 'CreateDelegationId',
    params: { pool_id: POOL_ID, destination: 'tmt1receive' },
    opts: { withUTXO: UTXOS },
  })

  await act(async () => {
    fireEvent.click(review())
  })
  expect(client.signTransaction).toHaveBeenCalledWith(built)
  expect(fetchDelegations).toHaveBeenCalled()
})

test('leaves the delegations alone while signing has not answered', async () => {
  const client = clientWith()
  const fetchDelegations = jest.fn()
  renderPage({ client, fetchDelegations })

  fireEvent.change(pool(), { target: { value: ` ${POOL_ID} ` } })
  await waitFor(() => expect(review()).toBeEnabled())
  await act(async () => {
    fireEvent.click(review())
  })

  expect(client.signTransaction).toHaveBeenCalled()
  expect(fetchDelegations).not.toHaveBeenCalled()
})

test('waits for the wallet’s coins before quoting', () => {
  mockWallet.current = { ...mockWallet.current, utxos: [] }
  const client = clientWith()
  renderPage({ client, state: { pool_id: POOL_ID } })

  expect(notice()).toHaveTextContent(
    'Insufficient funds for the fee. Please wait for the wallet to sync or add coins to the wallet.',
  )
  expect(client.buildTransaction).not.toHaveBeenCalled()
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

test('says why the fee could not be worked out', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const client = clientWith({
    buildTransaction: jest
      .fn()
      .mockRejectedValue(
        new Error(
          'Not enough coin UTXOs: required 23000000000 atoms (outputs + fee), selected 0',
        ),
      ),
  })
  renderPage({ client, state: { pool_id: POOL_ID } })

  await waitFor(() =>
    expect(notice()).toHaveTextContent('Insufficient balance'),
  )
  expect(review()).toBeDisabled()
  expect(console.error).toHaveBeenCalledWith(
    'Fee calculation failed:',
    expect.any(Error),
  )
  console.error.mockRestore()
})

test('says why the delegation could not be handed to signing', async () => {
  let fail
  const client = clientWith({
    signTransaction: jest.fn(
      () => new Promise((_resolve, reject) => (fail = reject)),
    ),
  })
  renderPage({ client, state: { pool_id: POOL_ID } })

  await waitFor(() => expect(review()).toBeEnabled())
  await act(async () => {
    fireEvent.click(review())
  })
  expect(review()).toHaveTextContent('Preparing…')

  await act(async () => fail(new Error('Gone stale')))
  expect(notice()).toHaveTextContent('Gone stale')
  expect(review()).toHaveTextContent('Review')
})

test('sends a locked-out visitor to the dashboard', () => {
  renderPage({ client: clientWith(), accountID: '' })

  expect(location.pathname).toBe('/dashboard')
})

test('waits for the SDK client, then quotes the fee', async () => {
  const state = { pool_id: POOL_ID }
  const view = renderPage({ client: null, state })

  expect(fee()).toHaveTextContent('Network fee —')

  const client = clientWith()
  view.rerender(pageOf({ client, state }))
  await waitFor(() => expect(fee()).toHaveTextContent('Network fee ≈ 0.23 ML'))
  expect(client.buildTransaction).toHaveBeenCalledTimes(1)
})
