import { ReactNode } from 'react'

import SuccessScreen from '../SuccessScreen/SuccessScreen'

interface WalletReadyProps {
  title: string
  message: string
  note?: ReactNode
  actionLabel?: string
  onOpen: () => void
}

const WalletReady = ({
  title,
  message,
  note,
  actionLabel = 'Open wallet',
  onOpen,
}: WalletReadyProps) => (
  <SuccessScreen
    title={title}
    message={message}
    note={note}
    dataTestId="wallet-ready"
    actions={[
      {
        label: actionLabel,
        onClick: onOpen,
        dataTestId: 'wallet-ready-open',
        outward: true,
        autoFocus: true,
      },
    ]}
  />
)

export default WalletReady
