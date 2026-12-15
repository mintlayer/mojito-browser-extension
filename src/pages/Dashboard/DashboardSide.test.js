import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'

import { MintlayerContext } from '@Contexts'
import { Locks, Staking } from '@Helpers'
import { useMlWalletInfo } from '@Hooks'

import DashboardSide from './DashboardSide'

jest.mock('@Hooks', () => ({
  __esModule: true,
  useMlWalletInfo: jest.fn(),
}))

jest.mock('@Helpers', () => ({
  __esModule: true,
  Portfolio: jest.requireActual('../../utils/Helpers/Portfolio/Portfolio'),
  Staking: { stakingView: jest.fn() },
  Locks: { activeLocks: jest.fn(), lockSummary: jest.fn() },
}))

const NOW = 1_800_000_000_500

const COIN_TXS = [{ txid: 'coin' }]
const ALL_TXS = [{ txid: 'coin' }, { txid: 'token' }]
const LOCKED_UTXOS = [{ utxo: 'locked' }]
const ACTIVE_LOCKS = [{ lock: 1 }]

const view = (overrides = {}) => ({
  empty: false,
  delegated: '1,250',
  count: 2,
  averageApy: '5.4%',
  ...overrides,
})

const Where = () => <span data-testid="where">{useLocation().pathname}</span>

const renderSide = ({
  assets = [],
  hidden = false,
  mintlayer = true,
  context = {},
} = {}) =>
  render(
    <MintlayerContext.Provider
      value={{
        mlDelegationList: [{ delegation_id: 'd1' }],
        fetchingDelegations: false,
        currentHeight: 100,
        lockedBalance: 12.3456,
        lockedUtxos: LOCKED_UTXOS,
        transactions: ALL_TXS,
        ...context,
      }}
    >
      <MemoryRouter initialEntries={['/dashboard']}>
        <DashboardSide
          assets={assets}
          hidden={hidden}
          mintlayer={mintlayer}
        />
        <Where />
      </MemoryRouter>
    </MintlayerContext.Provider>,
  )

const staking = () => screen.getByTestId('side-staking')
const locked = () => screen.getByTestId('side-locked')

beforeEach(() => {
  jest.spyOn(Date, 'now').mockReturnValue(NOW)
  useMlWalletInfo.mockReturnValue({ transactions: COIN_TXS })
  Staking.stakingView.mockReturnValue(view())
  Locks.activeLocks.mockReturnValue(ACTIVE_LOCKS)
  Locks.lockSummary.mockReturnValue(null)
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe('allocation', () => {
  const priced = [
    { id: 'Bitcoin', symbol: 'BTC', amount: 1, price: 30 },
    { id: 'Mintlayer', symbol: 'ML', amount: 10, price: 1 },
  ]

  test('splits the priced holdings by worth', () => {
    renderSide({ assets: priced })

    expect(
      screen.getAllByRole('listitem').map((item) => item.textContent),
    ).toEqual(['BTC75%', 'ML25%'])
  })

  test('hides the shares with the balances', () => {
    renderSide({ assets: priced, hidden: true })

    expect(
      screen.getAllByRole('listitem').map((item) => item.textContent),
    ).toEqual(['BTC', 'ML'])
  })

  test('is left out when nothing has a price', () => {
    renderSide({ assets: [{ id: 'Mintlayer', symbol: 'ML', amount: 10 }] })

    expect(screen.queryByTestId('allocation')).not.toBeInTheDocument()
    expect(staking()).toBeInTheDocument()
  })

  test('stands alone without a Mintlayer wallet', () => {
    renderSide({ assets: priced, mintlayer: false })

    expect(screen.getByTestId('allocation')).toBeInTheDocument()
    expect(screen.queryByTestId('side-staking')).not.toBeInTheDocument()
    expect(screen.queryByTestId('side-locked')).not.toBeInTheDocument()
  })

  test('leaves nothing to show without prices or a Mintlayer wallet', () => {
    const { container } = renderSide({ mintlayer: false })

    expect(container.querySelector('[data-testid="dashboard-side"]')).toBe(null)
  })
})

describe('staking', () => {
  test('reads the delegations the staking screen reads', () => {
    renderSide({ hidden: true })

    expect(Staking.stakingView).toHaveBeenCalledWith(
      [{ delegation_id: 'd1' }],
      { transactions: COIN_TXS, tipHeight: 100, price: null, hidden: true },
    )
  })

  test('copes with no delegations or transactions loaded', () => {
    useMlWalletInfo.mockReturnValue({})
    renderSide({ context: { mlDelegationList: undefined } })

    expect(Staking.stakingView).toHaveBeenCalledWith([], {
      transactions: [],
      tipHeight: 100,
      price: null,
      hidden: false,
    })
  })

  test('sums the delegations', () => {
    renderSide()

    expect(staking()).toHaveAccessibleName(
      'Staking: 1,250 ML, 2 delegations · APY 5.4%',
    )
  })

  test('counts a single delegation', () => {
    Staking.stakingView.mockReturnValue(view({ count: 1, delegated: '50' }))
    renderSide()

    expect(staking()).toHaveAccessibleName(
      'Staking: 50 ML, 1 delegation · APY 5.4%',
    )
  })

  test('invites to delegate when nothing is staked', () => {
    Staking.stakingView.mockReturnValue(
      view({ empty: true, count: 0, delegated: '0' }),
    )
    renderSide()

    expect(staking()).toHaveAccessibleName(
      'Staking: 0 ML, Delegate ML to earn rewards',
    )
  })

  test('says it is still looking before the first delegations arrive', () => {
    renderSide({
      context: { fetchingDelegations: true, mlDelegationList: [] },
    })

    expect(staking()).toHaveAccessibleName(
      'Staking: —, Looking up your delegations…',
    )
  })

  test('keeps the known delegations while they refresh', () => {
    renderSide({ context: { fetchingDelegations: true } })

    expect(staking()).toHaveAccessibleName(
      'Staking: 1,250 ML, 2 delegations · APY 5.4%',
    )
  })

  test('opens the staking screen', () => {
    renderSide()

    fireEvent.click(staking())

    expect(screen.getByTestId('where')).toHaveTextContent('/staking')
  })
})

describe('locked', () => {
  test('finds the locks the asset screen finds', () => {
    renderSide()

    expect(Locks.activeLocks).toHaveBeenCalledWith(LOCKED_UTXOS, ALL_TXS, 100)
    expect(Locks.lockSummary).toHaveBeenCalledWith(ACTIVE_LOCKS, 1_800_000_000)
  })

  test('copes with nothing loaded yet', () => {
    renderSide({ context: { lockedUtxos: undefined, transactions: undefined } })

    expect(Locks.activeLocks).toHaveBeenCalledWith([], [], 100)
  })

  test('says when nothing is locked', () => {
    renderSide()

    expect(locked()).toHaveAccessibleName(
      'Locked: 12.34 ML, Nothing locked right now',
    )
  })

  test('counts the locks and the next unlock', () => {
    Locks.lockSummary.mockReturnValue({ count: 3, next: '2 days' })
    renderSide()

    expect(locked()).toHaveAccessibleName(
      'Locked: 12.34 ML, 3 locks · next unlock in 2 days',
    )
  })

  test('counts a single lock', () => {
    Locks.lockSummary.mockReturnValue({ count: 1, next: '5 hours' })
    renderSide()

    expect(locked()).toHaveAccessibleName(
      'Locked: 12.34 ML, 1 lock · next unlock in 5 hours',
    )
  })

  test('masks the locked amount', () => {
    renderSide({ hidden: true })

    expect(locked()).toHaveTextContent('•••••• ML')
  })

  test('opens the locked coins screen', () => {
    renderSide()

    fireEvent.click(locked())

    expect(screen.getByTestId('where')).toHaveTextContent(
      '/wallet/Mintlayer/locked-balance',
    )
  })
})
