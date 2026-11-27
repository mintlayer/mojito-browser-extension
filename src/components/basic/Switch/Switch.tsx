import styles from './Switch.module.css'

interface SwitchProps {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}

// The mobile wallet's on/off switch: grey and to the left when off, the
// accent and to the right when on.
const Switch = ({
  label,
  checked,
  onChange,
  disabled = false,
}: SwitchProps) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    className={`${styles.track} ${checked ? styles.on : ''}`}
    onClick={(event) => {
      event.stopPropagation()
      onChange(!checked)
    }}
  >
    <span className={styles.knob} />
  </button>
)

export default Switch
