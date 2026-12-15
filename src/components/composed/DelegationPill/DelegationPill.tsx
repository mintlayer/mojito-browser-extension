import { Staking } from '@Helpers'

import PoolAvatar from '../../basic/PoolAvatar/PoolAvatar'
import FlowPill from '../FlowPill/FlowPill'

interface DelegationPillProps {
  poolId?: string
  delegationId: string
  dataTestId: string
}

const DelegationPill = ({
  poolId,
  delegationId,
  dataTestId,
}: DelegationPillProps) => {
  const pill = Staking.poolPill(poolId)
  return (
    <FlowPill
      leading={
        pill && (
          <PoolAvatar
            initials={pill.initials}
            size={20}
          />
        )
      }
      dataTestId={dataTestId}
    >
      {pill ? pill.label : Staking.shortenId(delegationId, 10, 4)}
    </FlowPill>
  )
}

export default DelegationPill
