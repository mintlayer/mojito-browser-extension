import Button from '../../basic/Button/Button'
import Icon from '../../basic/Icon/Icon'
import PoolAvatar from '../../basic/PoolAvatar/PoolAvatar'
import PoolTag from '../../basic/PoolTag/PoolTag'
import BeSheet from '../BeSheet/BeSheet'
import DetailCard, { DetailRowSpec } from '../DetailCard/DetailCard'
import { Staking } from '@Helpers'

import styles from './DelegationSheet.module.css'

interface DelegationSheetView {
  initials: string
  title: string
  poolId: string
  rows: DetailRowSpec[]
  decommissioned: boolean
}

interface DelegationSheetProps {
  delegation: DelegationSheetView | null
  onWithdraw: () => void
  onAddStake: () => void
  onClose: () => void
}

const DelegationSheet = ({
  delegation,
  onWithdraw,
  onAddStake,
  onClose,
}: DelegationSheetProps) => (
  <BeSheet
    open={delegation !== null}
    label="Delegation"
    onClose={onClose}
  >
    {delegation && (
      <div data-testid="delegation-sheet">
        <div className={styles.head}>
          <PoolAvatar
            initials={delegation.initials}
            size={46}
          />
          <div className={styles.names}>
            <h2 className={styles.title}>{delegation.title}</h2>
            <span className={styles.poolId}>{delegation.poolId}</span>
            {delegation.decommissioned && (
              <span className={styles.tag}>
                <PoolTag
                  label={Staking.DECOMMISSIONED}
                  tone="warn"
                />
              </span>
            )}
          </div>
        </div>

        <DetailCard rows={delegation.rows} />

        <div className={styles.actions}>
          <Button
            alternate
            onClickHandle={onWithdraw}
            extraStyleClasses={[styles.action]}
            dataTestId="delegation-withdraw"
          >
            Withdraw
          </Button>
          {!delegation.decommissioned && (
            <Button
              onClickHandle={onAddStake}
              extraStyleClasses={[styles.action]}
              dataTestId="delegation-sheet-add-stake"
            >
              Add stake
              <Icon
                name="plus"
                size={17}
                stroke={2.2}
              />
            </Button>
          )}
        </div>
      </div>
    )}
  </BeSheet>
)

export type { DelegationSheetView }
export default DelegationSheet
