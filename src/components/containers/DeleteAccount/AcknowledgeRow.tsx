import { Switch } from '@BasicComponents'

import styles from './DeleteAccount.module.css'

interface AcknowledgeRowProps {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}

const AcknowledgeRow = ({ label, checked, onChange }: AcknowledgeRowProps) => (
  <div className={styles.acknowledge}>
    <span className={styles.acknowledgeText}>{label}</span>
    <Switch
      label={label}
      checked={checked}
      onChange={onChange}
    />
  </div>
)

export default AcknowledgeRow
