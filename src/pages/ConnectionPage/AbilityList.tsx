import { Eyebrow, Icon } from '@BasicComponents'

import styles from './AbilityList.module.css'

interface AbilityListProps {
  title: string
  items: string[]
}

const AbilityList = ({ title, items }: AbilityListProps) => (
  <div className={styles.block}>
    <Eyebrow>{title}</Eyebrow>
    <ul className={styles.list}>
      {items.map((item) => (
        <li
          className={styles.item}
          key={item}
        >
          <Icon
            name="check"
            size={15}
            stroke={2}
            color="var(--mo-accent)"
            className={styles.icon}
          />
          <span className={styles.text}>{item}</span>
        </li>
      ))}
    </ul>
  </div>
)

export default AbilityList
