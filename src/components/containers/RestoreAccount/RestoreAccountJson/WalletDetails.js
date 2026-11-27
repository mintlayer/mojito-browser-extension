import { KV } from '@BasicComponents'
import { SecurityNote } from '@ComposedComponents'

import styles from './WalletDetails.module.css'

const WalletDetails = ({ fileContent }) => (
  <div className={styles.details}>
    <KV
      rows={[
        ['Wallet name', fileContent.name],
        ['Wallet ID', `#${fileContent.id}`],
        ['Assets', fileContent.walletsToCreate.join(', ').toUpperCase()],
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
