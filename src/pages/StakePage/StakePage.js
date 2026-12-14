import { useContext, useState } from 'react'
import { useNavigate } from 'react-router'

import {
  CreatingDelegationCard,
  DelegationCard,
  DelegationSheet,
  ScreenTitle,
  SecurityNote,
} from '@ComposedComponents'
import { Button, Icon, MiniAction, PageWrapper } from '@BasicComponents'
import { MintlayerContext, SettingsContext } from '@Contexts'
import { useExchangeRates, useHiddenBalances, useMlWalletInfo } from '@Hooks'
import { Staking } from '@Helpers'
import { AppInfo } from '@Constants'

import { maturityOf } from './stakingMaturity'
import styles from './StakePage.module.css'

const LOOKING = 'Looking up your delegations…'
const CREATE_PATH = '/wallet/Mintlayer/staking/create-delegation'

const StakePage = () => {
  const navigate = useNavigate()
  const { networkType } = useContext(SettingsContext)
  const { mlDelegationList, fetchingDelegations, currentHeight } =
    useContext(MintlayerContext)
  const { transactions } = useMlWalletInfo()
  const { exchangeRate } = useExchangeRates('ml', 'usd')
  const { hidden } = useHiddenBalances()
  const [opened, setOpened] = useState(null)

  const isTestnet = networkType === AppInfo.NETWORK_TYPES.TESTNET
  const delegations = mlDelegationList || []

  if (fetchingDelegations && delegations.length === 0) {
    return (
      <PageWrapper className={styles.pageWrapper}>
        <div
          className={styles.page}
          data-testid="staking-page"
        >
          <div className={styles.gutter}>
            <ScreenTitle title="Staking" />
          </div>
          <p
            className={styles.waiting}
            data-testid="staking-waiting"
          >
            {LOOKING}
          </p>
        </div>
      </PageWrapper>
    )
  }

  const view = Staking.stakingView(delegations, {
    transactions: transactions || [],
    tipHeight: currentHeight,
    price: isTestnet ? null : exchangeRate,
    hidden,
    maturityBlocks: maturityOf(currentHeight, networkType),
  })
  const sheet = opened === null ? null : view.sheet(opened)

  if (opened !== null && sheet === null) setOpened(null)

  const delegate = () => navigate(CREATE_PATH)
  const addStake = (delegationId) => {
    setOpened(null)
    navigate(`/wallet/Mintlayer/staking/${delegationId}/add-funds`)
  }
  const withdraw = (delegationId) => {
    setOpened(null)
    navigate(`/wallet/Mintlayer/staking/${delegationId}/withdraw`)
  }

  return (
    <PageWrapper className={styles.pageWrapper}>
      <div
        className={`${styles.page} ${view.empty ? styles.centered : styles.split}`}
        data-testid="staking-page"
      >
        <div className={`${styles.scroll} ${styles.gutter}`}>
          <ScreenTitle title="Staking" />

          {view.empty ? (
            <div
              className={styles.empty}
              data-testid="staking-empty"
            >
              <span className={styles.emptyIcon}>
                <Icon
                  name="stake"
                  size={34}
                  stroke={1.8}
                  color="var(--mo-accent)"
                />
              </span>
              <h2 className={styles.emptyTitle}>Put your ML to work</h2>
              <p className={styles.emptyText}>
                Delegate to a staking pool and earn rewards every block. Your
                coins stay in your wallet’s control.
              </p>
              <Button
                onClickHandle={delegate}
                extraStyleClasses={[styles.wide]}
                dataTestId="create-delegation"
              >
                Delegate ML
                <Icon
                  name="plus"
                  size={17}
                  stroke={2.2}
                />
              </Button>
            </div>
          ) : (
            <>
              <div className={styles.summary}>
                <div className={styles.hero}>
                  <span className={styles.heroLabel}>Delegated</span>
                  <p
                    className={styles.heroAmount}
                    data-testid="staking-delegated"
                  >
                    {view.delegated}
                    <span className={styles.heroUnit}> ML</span>
                  </p>
                  {view.worth !== null && (
                    <p
                      className={styles.worth}
                      data-testid="staking-worth"
                    >
                      {view.worth}
                    </p>
                  )}
                </div>

                <div className={styles.stats}>
                  <div className={styles.stat}>
                    <span className={styles.statLabel}>Rewards earned</span>
                    <span
                      className={`${styles.statValue} ${styles.statAccent}`}
                      data-testid="staking-rewards"
                    >
                      {view.rewards}
                    </span>
                  </div>
                  <div className={styles.stat}>
                    <span className={styles.statLabel}>Avg. APY</span>
                    <span
                      className={styles.statValue}
                      data-testid="staking-apy"
                    >
                      {view.averageApy}
                    </span>
                  </div>
                </div>

                <Button
                  onClickHandle={delegate}
                  extraStyleClasses={[styles.wide]}
                  dataTestId="create-delegation"
                >
                  Delegate more
                  <Icon
                    name="plus"
                    size={17}
                    stroke={2.2}
                  />
                </Button>
              </div>

              <div
                className={styles.delegations}
                data-testid="staking-delegations"
              >
                <div className={styles.listHead}>
                  <span>My delegations</span>
                  <span data-testid="staking-count">{view.count}</span>
                </div>

                <div className={styles.list}>
                  {view.creating.map((card) => (
                    <CreatingDelegationCard
                      key={card.key}
                      card={card}
                    />
                  ))}
                  {view.cards.map((card) => (
                    <DelegationCard
                      key={card.key}
                      delegation={card}
                      onOpen={() => setOpened(card.key)}
                      onAddStake={() => addStake(card.key)}
                    />
                  ))}
                </div>
              </div>
            </>
          )}

          <div className={styles.poolList}>
            <MiniAction
              icon="globe"
              label="Pool list"
              stroke={1.8}
              href={`${
                isTestnet
                  ? AppInfo.ML_EXPLORER_TESTNET
                  : AppInfo.ML_EXPLORER_MAINNET
              }pools`}
              dataTestId="pool-list"
            />
          </div>

          <div className={styles.note}>
            <SecurityNote
              icon="info"
              text={view.note}
            />
          </div>
        </div>
      </div>

      <DelegationSheet
        delegation={sheet}
        onWithdraw={() => withdraw(opened)}
        onAddStake={() => addStake(opened)}
        onClose={() => setOpened(null)}
      />
    </PageWrapper>
  )
}

export default StakePage
