import { useContext, useState } from 'react'
import { useNavigate } from 'react-router'

import { AllocationBar, SummaryCard } from '@BasicComponents'
import { MintlayerContext } from '@Contexts'
import { useMlWalletInfo } from '@Hooks'
import { Locks, Portfolio, Staking } from '@Helpers'

import styles from './DashboardSide.module.css'

const LOCKED_PATH = '/wallet/Mintlayer/locked-balance'

const stakingCaption = (view, looking) => {
  if (looking) return 'Looking up your delegations…'
  if (view.empty) return 'Delegate ML to earn rewards'
  const noun = view.count === 1 ? 'delegation' : 'delegations'
  return `${view.count} ${noun} · APY ${view.averageApy}`
}

const lockedCaption = (locks) => {
  if (!locks) return 'Nothing locked right now'
  const noun = locks.count === 1 ? 'lock' : 'locks'
  return `${locks.count} ${noun} · next unlock in ${locks.next}`
}

const DashboardSide = ({ assets, hidden, mintlayer }) => {
  const navigate = useNavigate()
  const {
    mlDelegationList,
    fetchingDelegations,
    currentHeight,
    lockedBalance,
    lockedUtxos,
    transactions,
  } = useContext(MintlayerContext)
  const { transactions: coinTransactions } = useMlWalletInfo()
  const [now] = useState(() => Math.floor(Date.now() / 1000))

  const slices = Portfolio.allocationOf(assets)
  const delegations = mlDelegationList || []
  const staking = Staking.stakingView(delegations, {
    transactions: coinTransactions || [],
    tipHeight: currentHeight,
    price: null,
    hidden,
  })
  const locks = Locks.lockSummary(
    Locks.activeLocks(lockedUtxos || [], transactions || [], currentHeight),
    now,
  )
  const looking = fetchingDelegations && delegations.length === 0

  if (!slices.length && !mintlayer) return null

  return (
    <div
      className={styles.side}
      data-testid="dashboard-side"
    >
      {slices.length > 0 && (
        <AllocationBar
          slices={slices}
          hidden={hidden}
        />
      )}
      {mintlayer && (
        <div className={styles.cards}>
          <SummaryCard
            icon="stake"
            title="Staking"
            value={
              looking ? Portfolio.UNKNOWN_FIGURE : `${staking.delegated} ML`
            }
            caption={stakingCaption(staking, looking)}
            onClick={() => navigate('/staking')}
            dataTestId="side-staking"
          />
          <SummaryCard
            icon="lock"
            title="Locked"
            value={
              hidden
                ? `${Portfolio.MASK_AMOUNT} ML`
                : `${Portfolio.formatExactDigits(lockedBalance, 2)} ML`
            }
            caption={lockedCaption(locks)}
            onClick={() => navigate(LOCKED_PATH)}
            dataTestId="side-locked"
          />
        </div>
      )}
    </div>
  )
}

export default DashboardSide
