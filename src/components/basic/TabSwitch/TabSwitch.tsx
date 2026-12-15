import styles from './TabSwitch.module.css'

interface TabSwitchOption {
  id: string
  label: string
}

interface TabSwitchProps {
  options: TabSwitchOption[]
  selected: string
  onSelect: (id: string) => void
}

// The mobile wallet's underlined tabs over a list.
const TabSwitch = ({ options, selected, onSelect }: TabSwitchProps) => (
  <div
    className={styles.bar}
    role="tablist"
    data-testid="tab-switch"
  >
    {options.map((option) => {
      const active = option.id === selected
      return (
        <button
          key={option.id}
          type="button"
          role="tab"
          aria-selected={active}
          className={`${styles.tab} ${active ? styles.active : ''}`}
          onClick={() => onSelect(option.id)}
        >
          {option.label}
        </button>
      )
    })}
  </div>
)

export default TabSwitch
