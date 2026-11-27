import DirectionBadge from '../../basic/DirectionBadge/DirectionBadge'
import ListRow from '../../basic/ListRow/ListRow'
import { Portfolio } from '@Helpers'

export interface DesignTx {
  id?: string | number
  type: 'receive' | 'send' | 'mint' | 'nft' | 'dapp' | 'burn' | 'swap'
  sym: string
  chain?: string
  amount?: number
  usd?: number
  when?: string
  status?: string
  conf?: string
  hash?: string
  to?: string
  from?: string
  name?: string
  mock?: boolean
  hidden?: boolean
  onClick?: () => void
}

const TITLES: Record<string, (t: DesignTx) => string> = {
  receive: (t) => `Received ${t.sym}`,
  send: (t) => `Sent ${t.sym}`,
  mint: (t) => `Minted ${t.sym}`,
  nft: () => 'NFT received',
  dapp: (t) => (t.to ? `dApp payment · ${t.to}` : 'dApp payment'),
  burn: (t) => `Burned ${t.sym}`,
  swap: () => 'Swapped',
}

const INCOMING = ['receive', 'mint', 'nft']

// One movement, as the mobile wallet's activity list draws it.
const TxRow = ({ t }: { t: DesignTx }) => {
  const incoming = INCOMING.includes(t.type)
  const pending =
    !!t.status && t.status !== 'Confirmed' && t.status !== 'Failed'
  const amount = t.hidden
    ? Portfolio.MASK_AMOUNT
    : t.type === 'nft'
      ? t.name
      : t.amount != null
        ? `${incoming ? '+' : '-'}${t.amount} ${t.sym}`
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
          kind={
            t.type === 'swap' ? 'swap' : t.type === 'dapp' ? 'stake' : undefined
          }
          outlined
          pending={pending}
        />
      }
      title={(TITLES[t.type] || TITLES.send)(t)}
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
