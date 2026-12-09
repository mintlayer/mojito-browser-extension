import { DetailCard, SecurityNote } from '@ComposedComponents'

import styles from './WalletDetails.module.css'

const WalletDetails = ({ fileContent }) => (
  <div className={styles.details}>
    <DetailCard
      dataTestId="backup-wallet-details"
      rows={[
        { label: 'Wallet name', value: fileContent.name },
        { label: 'Wallet ID', value: `#${fileContent.id}` },
        {
          label: 'Assets',
          value: fileContent.walletsToCreate.join(', ').toUpperCase(),
        },
      ]}
    />
    <div className={styles.note}>
      <SecurityNote
        icon="info"
        text="You'll need your password to unlock this wallet after restoring."
      />
    </div>
  </div>
)

export default WalletDetails
