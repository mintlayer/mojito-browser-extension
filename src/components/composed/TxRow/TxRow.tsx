import DirectionBadge from '../../basic/DirectionBadge/DirectionBadge'
import ListRow from '../../basic/ListRow/ListRow'
import { Portfolio, TransactionKind } from '@Helpers'

export interface DesignTx {
  kind: string
  sym: string
  chain?: string
  amount?: number | string | null
  usd?: number
  when?: string
  status?: string
  conf?: string
  hash?: string
  hidden?: boolean
  onClick?: () => void
}

const AMOUNT_PLACES = 12

const signOf = (amount: number, incoming: boolean) =>
  amount === 0 ? '' : incoming ? '+' : '-'

const badgeKindOf = (kind: string) =>
  kind === 'swap'
    ? 'swap'
    : TransactionKind.isStaking(kind)
      ? 'stake'
      : undefined

// One movement, as the mobile wallet's activity list draws it.
const TxRow = ({ t }: { t: DesignTx }) => {
  const incoming = TransactionKind.directionOf(t.kind) === 'in'
  const pending =
    !!t.status && t.status !== 'Confirmed' && t.status !== 'Failed'
  const amount = t.hidden
    ? Portfolio.MASK_AMOUNT
    : t.amount != null
      ? `${signOf(Number(t.amount), incoming)}${Portfolio.formatExactDigits(
          t.amount,
          AMOUNT_PLACES,
        )} ${t.sym}`
      : Portfolio.UNKNOWN_FIGURE
  const meta =
    t.status && t.status !== 'Confirmed'
      ? t.status
      : t.usd != null
        ? t.hidden
          ? Portfolio.MASK_WORTH
          : Portfolio.formatFiat(t.usd)
        : null
  const metaTone = t.status === 'Failed' ? 'down' : pending ? 'pending' : 'flat'
  return (
    <ListRow
      dataTestId="design-tx-row"
      badge={
        <DirectionBadge
          direction={incoming ? 'in' : 'out'}
          kind={badgeKindOf(t.kind)}
          outlined
          pending={pending}
        />
      }
      title={TransactionKind.movementTitle(t.kind, t.sym)}
      caption={`${t.when ?? ''}${t.conf ? ` · ${t.conf} conf` : ''}`}
      mutedCaption
      amount={amount}
      meta={meta}
      metaTone={metaTone}
      onClick={t.onClick}
    />
  )
}

export default TxRow
