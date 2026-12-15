import { ReactNode } from 'react'

import Button from '../../basic/Button/Button'
import Icon from '../../basic/Icon/Icon'
import PoolAvatar from '../../basic/PoolAvatar/PoolAvatar'
import PoolTag from '../../basic/PoolTag/PoolTag'
import { Staking } from '@Helpers'

import styles from './DelegationCard.module.css'

interface DelegationCardView {
  key: string
  status: 'ready' | 'active'
  hidden: boolean
  initials: string
  title: string
  subtitle: string
  amount: string
  rewards: string | null
  apy: string
  margin: string
  decommissioned: boolean
}

interface CreatingCardView {
  key: string
  initials: string
  title: string
  note: string
}

interface HeadProps {
  initials: string
  title: string
  subtitle: string
  trailing: ReactNode
}

const Head = ({ initials, title, subtitle, trailing }: HeadProps) => (
  <div className={styles.head}>
    <PoolAvatar initials={initials} />
    <span className={styles.names}>
      <span className={styles.title}>{title}</span>
      <span className={styles.subtitle}>{subtitle}</span>
    </span>
    {trailing}
  </div>
)

interface DelegationCardProps {
  delegation: DelegationCardView
  onOpen: () => void
  onAddStake: () => void
}

const DelegationCard = ({
  delegation,
  onOpen,
  onAddStake,
}: DelegationCardProps) => {
  const { title, subtitle, amount, rewards, apy, margin } = delegation
  const head = (
    <Head
      initials={delegation.initials}
      title={title}
      subtitle={subtitle}
      trailing={
        <span className={styles.figures}>
          <span className={styles.amount}>{amount}</span>
          {rewards !== null && (
            <span className={styles.rewards}>{rewards}</span>
          )}
        </span>
      }
    />
  )

  if (delegation.status !== 'active') {
    return (
      <div
        className={styles.card}
        data-testid="delegation-card"
      >
        {head}
        {delegation.decommissioned ? (
          <div className={styles.tags}>
            <PoolTag
              label={Staking.DECOMMISSIONED}
              tone="warn"
            />
          </div>
        ) : (
          <>
            <div className={styles.steps}>
              <span className={styles.stepDone}>
                <Icon
                  name="check"
                  size={13}
                  stroke={2.4}
                  color="var(--mo-accent)"
                />
                Delegation created
              </span>
              <span className={styles.stepNext}>2 · Add stake</span>
            </div>
            <Button
              onClickHandle={onAddStake}
              extraStyleClasses={[styles.addStake]}
              dataTestId="delegation-add-stake"
            >
              Add stake
              <Icon
                name="plus"
                size={17}
                stroke={2.2}
              />
            </Button>
          </>
        )}
      </div>
    )
  }

  return (
    <button
      type="button"
      className={`${styles.card} ${styles.pressable}`}
      onClick={onOpen}
      aria-label={
        delegation.hidden
          ? `${title}, amount hidden, ${apy}, ${margin}`
          : `${title}, ${amount} delegated${rewards === null ? '' : `, ${rewards} earned`}, ${apy}, ${margin}`
      }
      data-testid="delegation-card"
    >
      {head}
      <span className={styles.tags}>
        {delegation.decommissioned ? (
          <PoolTag
            label={Staking.DECOMMISSIONED}
            tone="warn"
          />
        ) : (
          <PoolTag
            label="Active"
            tone="accent"
          />
        )}
        <PoolTag label={apy} />
        <PoolTag label={margin} />
      </span>
    </button>
  )
}

const CreatingDelegationCard = ({ card }: { card: CreatingCardView }) => (
  <div
    className={styles.card}
    data-testid="creating-delegation-card"
  >
    <Head
      initials={card.initials}
      title={card.title}
      subtitle="Creating delegation…"
      trailing={
        <span
          className={styles.spinner}
          data-testid="creating-spinner"
        />
      }
    />
    <div className={styles.tags}>
      <PoolTag
        label="1 · Create delegation"
        tone="accent"
      />
      <PoolTag
        label="2 · Add stake"
        tone="dashed"
      />
    </div>
    <p className={styles.note}>{card.note}</p>
  </div>
)

export type { CreatingCardView, DelegationCardView }
export { CreatingDelegationCard }
export default DelegationCard
