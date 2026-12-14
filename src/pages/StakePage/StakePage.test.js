import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import { MintlayerContext, SettingsContext } from '@Contexts'
import { ML as MLCrypto } from '@Cryptos'

import StakePage from './StakePage'

const POOL = 'tpool10vs8jd9wmgqx4u0zvyk7pymuja9ntcrecctt7kse2qrtrurcr66ssu4ckn'
const ACTIVE = 'tdelg1active000000000000000000000000000000000000000000000000'
const READY = 'tdelg1ready0000000000000000000000000000000000000000000000000'

const mockState = {}

jest.mock('@Hooks', () => ({
  useHiddenBalances: jest.requireActual(
    '../../hooks/UseHiddenBalances/useHiddenBalances',
  ).default,
  useMlWalletInfo: () => ({ transactions: mockState.transactions }),
  useExchangeRates: () => ({ exchangeRate: mockState.rate }),
}))

jest.mock('@Cryptos', () => ({
  ML: { getStakingMaturity: jest.fn() },
}))

const pool = {
  staker_balance: { decimal: '40000' },
  delegations_balance: { decimal: '60000' },
  cost_per_block: { decimal: '1' },
  margin_ratio_per_thousand: '10%',
}

const active = {
  delegation_id: ACTIVE,
  pool_id: POOL,
  balance: { decimal: '1100' },
  creation_time: 1757680320,
  pool,
  pool_block_count: 100,
}

const ready = { ...active, delegation_id: READY, balance: { decimal: '0' } }

let location
const Where = () => {
  location = useLocation()
  return null
}

const tree = ({ network = 'mainnet', mintlayer = {} } = {}) => (
  <SettingsContext.Provider value={{ networkType: network }}>
    <MintlayerContext.Provider
      value={{
        mlDelegationList: [active, ready],
        fetchingDelegations: false,
        currentHeight: 739705,
        ...mintlayer,
      }}
    >
      <MemoryRouter initialEntries={['/staking']}>
        <Routes>
          <Route
            path="*"
            element={
              <>
                <Where />
                <StakePage />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </MintlayerContext.Provider>
  </SettingsContext.Provider>
)

const renderPage = (options) => render(tree(options))

beforeEach(() => {
  localStorage.clear()
  mockState.transactions = [
    {
      kind: 'delegated',
      counterparty: ACTIVE,
      value: 1000,
      date: 1757690000,
    },
  ]
  mockState.rate = 0.5
  MLCrypto.getStakingMaturity.mockReset()
  MLCrypto.getStakingMaturity.mockReturnValue(7200n)
})

test('sums the delegations the way the mobile wallet does', () => {
  renderPage()

  expect(screen.getByRole('heading', { name: 'Staking' })).toBeVisible()
  expect(screen.getByTestId('staking-delegated')).toHaveTextContent('1,000 ML')
  expect(screen.getByTestId('staking-worth')).toHaveTextContent('≈ $500.00')
  expect(screen.getByTestId('staking-rewards')).toHaveTextContent('+100 ML')
  expect(screen.getByTestId('staking-apy')).toHaveTextContent(/^\d+\.\d%$/)
  expect(screen.getByTestId('staking-count')).toHaveTextContent('2')
  expect(screen.getAllByTestId('delegation-card')).toHaveLength(2)
  expect(MLCrypto.getStakingMaturity).toHaveBeenCalledWith(739705, 'mainnet')
  expect(
    screen.getByText(
      'Rewards compound into your delegation each block. Withdrawn coins are locked for 7,200 blocks (~10 days), and show in Locked coins until then.',
    ),
  ).toBeInTheDocument()
})

test('puts the delegations beside the summary in the wide view', () => {
  renderPage()

  expect(screen.getByTestId('staking-page')).toHaveClass('split')
  expect(screen.getByTestId('staking-page')).not.toHaveClass('centered')
  const list = screen.getByTestId('staking-delegations')
  expect(list).toHaveClass('delegations')
  expect(list).toContainElement(screen.getByTestId('staking-count'))
  expect(list).not.toContainElement(screen.getByTestId('create-delegation'))
  expect(list.previousElementSibling).toHaveClass('summary')
  expect(list.previousElementSibling).toContainElement(
    screen.getByTestId('create-delegation'),
  )
})

test('leaves money out on testnet and masks figures when hidden', () => {
  localStorage.setItem('hideBalances', 'true')
  renderPage({ network: 'testnet' })

  expect(screen.queryByTestId('staking-worth')).not.toBeInTheDocument()
  expect(screen.getByTestId('staking-delegated')).toHaveTextContent('••••••')
  expect(screen.getByTestId('staking-rewards')).toHaveTextContent('•••')
})

test.each([
  ['mainnet', 'https://explorer.mintlayer.org/pools'],
  ['testnet', 'https://lovelace.explorer.mintlayer.org/pools'],
])('points to the %s pool list in the explorer', (network, href) => {
  renderPage({ network })

  const link = screen.getByRole('link', { name: 'Pool list' })
  expect(link).toHaveAttribute('href', href)
  expect(link).toHaveAttribute('target', '_blank')
})

test('opens a delegation, then withdraws from it or adds to it', () => {
  renderPage()

  fireEvent.click(screen.getByRole('button', { name: /delegated/ }))
  expect(screen.getByTestId('delegation-sheet')).toBeInTheDocument()
  expect(screen.getByText(ACTIVE)).toBeInTheDocument()

  fireEvent.click(screen.getByTestId('delegation-withdraw'))
  expect(location.pathname).toBe(`/wallet/Mintlayer/staking/${ACTIVE}/withdraw`)
  expect(screen.queryByTestId('delegation-sheet')).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: /delegated/ }))
  fireEvent.click(screen.getByTestId('delegation-sheet-add-stake'))
  expect(location.pathname).toBe(
    `/wallet/Mintlayer/staking/${ACTIVE}/add-funds`,
  )
})

test('closes the sheet without going anywhere', () => {
  renderPage()

  fireEvent.click(screen.getByRole('button', { name: /delegated/ }))
  fireEvent.click(document.querySelector('.backdrop'))

  expect(screen.queryByTestId('delegation-sheet')).not.toBeInTheDocument()
  expect(location.pathname).toBe('/staking')
})

test('closes the sheet of a delegation that leaves the list', () => {
  const { rerender } = renderPage()
  fireEvent.click(screen.getByRole('button', { name: /delegated/ }))
  expect(screen.getByTestId('delegation-sheet')).toBeInTheDocument()

  rerender(tree({ mintlayer: { mlDelegationList: [ready] } }))

  expect(screen.queryByTestId('delegation-sheet')).not.toBeInTheDocument()
})

test('adds stake to a delegation made but empty', () => {
  renderPage()

  fireEvent.click(screen.getByTestId('delegation-add-stake'))
  expect(location.pathname).toBe(`/wallet/Mintlayer/staking/${READY}/add-funds`)
})

test('delegates more', () => {
  renderPage()

  fireEvent.click(screen.getByTestId('create-delegation'))
  expect(location.pathname).toBe('/wallet/Mintlayer/staking/create-delegation')
})

test('lists a delegation on its way first', () => {
  renderPage({
    mintlayer: {
      mlDelegationList: [
        {
          type: 'Unconfirmed',
          poolId: 'mpool1qq8xother',
          txid: 'tx1',
        },
        active,
      ],
    },
  })

  expect(screen.getByTestId('creating-delegation-card')).toBeInTheDocument()
  expect(screen.getByTestId('staking-count')).toHaveTextContent('2')
})

test('invites a first delegation', () => {
  renderPage({ mintlayer: { mlDelegationList: [] } })

  expect(screen.getByTestId('staking-empty')).toHaveTextContent(
    'Put your ML to work',
  )
  expect(screen.getByTestId('staking-page')).toHaveClass('centered')
  expect(screen.getByTestId('staking-page')).not.toHaveClass('split')
  expect(screen.queryByTestId('staking-delegations')).not.toBeInTheDocument()
  fireEvent.click(screen.getByTestId('create-delegation'))
  expect(location.pathname).toBe('/wallet/Mintlayer/staking/create-delegation')
})

test('copes with no list, no history and no lock it can read', () => {
  MLCrypto.getStakingMaturity.mockImplementation(() => {
    throw new Error('wasm not ready')
  })
  mockState.transactions = undefined
  renderPage({ mintlayer: { mlDelegationList: undefined } })

  expect(screen.getByTestId('staking-empty')).toBeInTheDocument()
  expect(
    screen.getByText('Rewards are added to your delegation automatically.'),
  ).toBeInTheDocument()
})

test('reads no lock before the chain tip is known', () => {
  renderPage({ mintlayer: { currentHeight: 0 } })

  expect(MLCrypto.getStakingMaturity).not.toHaveBeenCalled()
  expect(
    screen.getByText('Rewards compound into your delegation each block.'),
  ).toBeInTheDocument()
})

test('says it is looking while the first delegations load', () => {
  renderPage({
    mintlayer: { mlDelegationList: [], fetchingDelegations: true },
  })

  expect(screen.getByRole('heading', { name: 'Staking' })).toBeVisible()
  expect(screen.getByTestId('staking-waiting')).toHaveTextContent(
    'Looking up your delegations…',
  )
})

test('keeps the list on screen while it refreshes', () => {
  renderPage({ mintlayer: { fetchingDelegations: true } })

  expect(screen.getAllByTestId('delegation-card')).toHaveLength(2)
})
