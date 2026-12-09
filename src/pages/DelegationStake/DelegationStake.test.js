import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import { AccountContext, MintlayerContext } from '@Contexts'

import DelegationStakePage from './DelegationStake'

const DELEGATION_ID =
  'tdelg1d57nmkp24k0rh0fgsjnjy78wxql8wvgr420ncdsesvssvdgfcg6sx6262w'
const POOL_ID =
  'tpool10vs8jd9wmgqx4u0zvyk7pymuja9ntcrecctt7kse2qrtrurcr66ssu4ckn'
const COIN_UTXO = {
  outpoint: { source_id: 'aa', index: 0 },
  utxo: { value: { type: 'Coin' } },
}
const TOKEN_UTXO = {
  outpoint: { source_id: 'bb', index: 1 },
  utxo: { value: { type: 'TokenV1' } },
}
const UTXOS = [COIN_UTXO, TOKEN_UTXO]
const mockWallet = {
  current: {
    balance: 10,
    utxos: UTXOS,
    unusedAddresses: { change: 'tmt1change', receive: 'tmt1receive' },
    fetchingBalances: false,
    fetchingUtxos: false,
  },
}

jest.mock('@Hooks', () => ({
  ...jest.requireActual('@Hooks'),
  useMlWalletInfo: () => mockWallet.current,
}))

const built = { JSONRepresentation: { fee: { decimal: '0.215' } } }
let location

const Where = () => {
  location = useLocation()
  return null
}

const pageOf = ({
  client,
  accountID = 'account-1',
  delegations = [{ delegation_id: DELEGATION_ID, pool_id: POOL_ID }],
} = {}) => (
  <AccountContext.Provider value={{ accountID }}>
    <MintlayerContext.Provider
      value={{ client, mlDelegationList: delegations }}
    >
      <MemoryRouter
        initialEntries={[
          `/wallet/Mintlayer/staking/${DELEGATION_ID}/add-funds`,
        ]}
      >
        <Routes>
          <Route
            path="/wallet/:coinType/staking/:delegationId/add-funds"
            element={<DelegationStakePage />}
          />
          <Route
            path="*"
            element={<Where />}
          />
        </Routes>
      </MemoryRouter>
    </MintlayerContext.Provider>
  </AccountContext.Provider>
)

const renderPage = (options) => render(pageOf(options))

const clientWith = (overrides = {}) => ({
  buildTransaction: jest.fn().mockResolvedValue(built),
  signTransaction: jest.fn().mockResolvedValue(undefined),
  ...overrides,
})

const amount = () => screen.getByTestId('stake-amount')
const review = () => screen.getByTestId('step-continue')
const notice = () => screen.getByTestId('stake-amount-error')
const fee = () => screen.getByTestId('stake-fee')

beforeEach(() => {
  mockWallet.current = {
    balance: 10,
    utxos: UTXOS,
    unusedAddresses: { change: 'tmt1change', receive: 'tmt1receive' },
    fetchingBalances: false,
    fetchingUtxos: false,
  }
})

test('asks how much to delegate to the pool', () => {
  renderPage({ client: clientWith() })

  expect(screen.getByRole('heading', { name: 'Delegate' })).toBeVisible()
  expect(screen.getByLabelText('Step 1 of 2')).toBeInTheDocument()
  expect(screen.getByTestId('stake-target')).toHaveTextContent(
    '0Vtpool10vs8…4ckn',
  )
  expect(screen.getByText('Available 10.0000 ML')).toBeInTheDocument()
  expect(fee()).toHaveTextContent('Network fee —')
  expect(notice()).toBeEmptyDOMElement()
  expect(review()).toBeDisabled()
})

test('names the delegation when its pool is not known', () => {
  renderPage({ client: clientWith(), delegations: null })

  expect(screen.getByTestId('stake-target')).toHaveTextContent(
    'tdelg1d57n…262w',
  )
  expect(screen.queryByTestId('pool-avatar')).not.toBeInTheDocument()
})

test('quotes the fee, then hands the stake to signing', async () => {
  const client = clientWith()
  renderPage({ client })

  fireEvent.change(amount(), { target: { value: '1.1' } })
  expect(fee()).toHaveTextContent('Network fee calculating…')
  await waitFor(() => expect(fee()).toHaveTextContent('Network fee ≈ 0.215 ML'))
  expect(client.buildTransaction).toHaveBeenCalledWith({
    type: 'DelegateStaking',
    params: { delegation_id: DELEGATION_ID, amount: 1.1 },
    opts: { withUTXO: UTXOS },
  })
  expect(review()).toBeEnabled()

  await act(async () => {
    fireEvent.click(review())
  })
  expect(client.signTransaction).toHaveBeenCalledWith(built)
})

test('waits for the wallet’s coins before quoting', async () => {
  mockWallet.current = { ...mockWallet.current, utxos: [] }
  const client = clientWith()
  renderPage({ client })

  fireEvent.change(amount(), { target: { value: '1' } })

  expect(notice()).toHaveTextContent(
    'Insufficient funds for the fee. Please wait for the wallet to sync or add coins to the wallet.',
  )
  expect(client.buildTransaction).not.toHaveBeenCalled()
  expect(review()).toBeDisabled()
})

test('says nothing about funds while the wallet is still syncing', () => {
  mockWallet.current = {
    ...mockWallet.current,
    utxos: [],
    fetchingUtxos: true,
  }
  renderPage({ client: clientWith() })

  expect(notice()).toBeEmptyDOMElement()
})

test('turns away more than the wallet holds with the fee', async () => {
  renderPage({ client: clientWith() })

  fireEvent.change(amount(), { target: { value: '9.9' } })
  await waitFor(() =>
    expect(notice()).toHaveTextContent('Not enough ML for amount + fee'),
  )
  expect(review()).toBeDisabled()
})

test('offers the most only once it knows what spending every coin costs', async () => {
  const client = clientWith()
  renderPage({ client })

  expect(screen.getByTestId('stake-max')).toBeDisabled()
  await waitFor(() => expect(screen.getByTestId('stake-max')).toBeEnabled())
  expect(client.buildTransaction).toHaveBeenCalledWith({
    type: 'DelegateStaking',
    params: { delegation_id: DELEGATION_ID, amount: 0.00000000001 },
    opts: { withUTXO: UTXOS, forceSpendUtxo: [COIN_UTXO] },
  })

  fireEvent.click(screen.getByTestId('stake-max'))
  expect(amount()).toHaveValue('9.785')
})

test('says why the fee could not be worked out', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const client = clientWith({
    buildTransaction: jest
      .fn()
      .mockRejectedValue(
        new Error(
          'Not enough coin UTXOs: required 1 atoms (outputs + fee), selected 0',
        ),
      ),
  })
  renderPage({ client })

  fireEvent.change(amount(), { target: { value: '1' } })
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

test('says why the stake could not be handed to signing', async () => {
  const client = clientWith({
    signTransaction: jest.fn().mockRejectedValue(new Error('Gone stale')),
  })
  renderPage({ client })

  fireEvent.change(amount(), { target: { value: '1' } })
  await waitFor(() => expect(review()).toBeEnabled())
  await act(async () => {
    fireEvent.click(review())
  })

  expect(notice()).toHaveTextContent('Gone stale')
  expect(review()).toHaveTextContent('Review')
})

test('shows it is preparing while signing opens', async () => {
  let finish
  const client = clientWith({
    signTransaction: jest.fn(
      () => new Promise((resolve) => (finish = resolve)),
    ),
  })
  renderPage({ client })

  fireEvent.change(amount(), { target: { value: '1' } })
  await waitFor(() => expect(review()).toBeEnabled())
  await act(async () => {
    fireEvent.click(review())
  })
  expect(review()).toHaveTextContent('Preparing…')
  expect(review()).toBeDisabled()

  await act(async () => finish())
  expect(review()).toHaveTextContent('Review')
})

test('sends a locked-out visitor to the dashboard', () => {
  renderPage({ client: clientWith(), accountID: '' })

  expect(location.pathname).toBe('/dashboard')
})

test('waits for the SDK client, then quotes the fee', async () => {
  const view = renderPage({ client: null })

  fireEvent.change(amount(), { target: { value: '1.1' } })
  expect(fee()).toHaveTextContent('Network fee —')

  const client = clientWith()
  view.rerender(pageOf({ client }))
  await waitFor(() => expect(fee()).toHaveTextContent('Network fee ≈ 0.215 ML'))
  expect(client.buildTransaction).toHaveBeenCalledWith({
    type: 'DelegateStaking',
    params: { delegation_id: DELEGATION_ID, amount: 1.1 },
    opts: { withUTXO: UTXOS },
  })
})
