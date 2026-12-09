import { Send, StringHelpers } from '@Helpers'

import SuccessScreen, { SuccessAction } from '../SuccessScreen/SuccessScreen'
import styles from './SentScreen.module.css'

const TX_HEAD = 6
const TX_TAIL = 6

interface SentScreenProps {
  txid: string
  amount?: string
  symbol?: string
  address?: string
  onBack: () => void
  onView?: () => void
}

const SentScreen = ({
  txid,
  amount,
  symbol,
  address,
  onBack,
  onView,
}: SentScreenProps) => {
  const actions: SuccessAction[] = [
    { label: 'Back to wallet', onClick: onBack, dataTestId: 'sent-back' },
  ]
  if (onView) {
    actions.push({
      label: 'View transaction',
      onClick: onView,
      dataTestId: 'sent-view',
      alternate: true,
      outward: true,
    })
  }
  return (
    <SuccessScreen
      title="Sent"
      message={
        amount && symbol && address
          ? Send.sentMessage(amount, symbol, address)
          : 'Your transaction is on its way to the network.'
      }
      note={
        <span
          className={styles.pill}
          aria-label={`Transaction ${txid}`}
          data-testid="sent-txid"
        >
          TX {StringHelpers.shorten(txid, TX_HEAD, TX_TAIL)}
        </span>
      }
      actions={actions}
      dataTestId="sent-screen"
    />
  )
}

export default SentScreen
