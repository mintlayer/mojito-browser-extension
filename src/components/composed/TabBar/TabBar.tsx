import { useLocation, useNavigate } from 'react-router'

import Icon from '../../basic/Icon/Icon'

import styles from './TabBar.module.css'

interface Tab {
  id: string
  label: string
  icon: string
  link: string
  matches: (pathname: string) => boolean
}

const TABS: Tab[] = [
  {
    id: 'wallet',
    label: 'Wallet',
    icon: 'wallet',
    link: '/dashboard',
    matches: (pathname) => pathname === '/dashboard',
  },
  {
    id: 'swap',
    label: 'Swap',
    icon: 'swap',
    link: '/wallet/Mintlayer/order-swap',
    matches: (pathname) => pathname.endsWith('/order-swap'),
  },
  {
    id: 'staking',
    label: 'Staking',
    icon: 'stake',
    link: '/staking',
    matches: (pathname) =>
      pathname === '/staking' || pathname.includes('/staking/'),
  },
  {
    id: 'activity',
    label: 'Activity',
    icon: 'activity',
    link: '/activity',
    matches: (pathname) =>
      pathname === '/activity' || pathname.startsWith('/transaction/'),
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: 'settings',
    link: '/settings',
    matches: (pathname) => pathname === '/settings',
  },
]

const activeTabOf = (pathname: string) =>
  (TABS.find((tab) => tab.matches(pathname)) ?? TABS[0]).id

const isTabRoot = (pathname: string) =>
  TABS.some((tab) => tab.link === pathname)

const TabBar = () => {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const active = activeTabOf(pathname)

  return (
    <nav
      className={styles.bar}
      data-testid="tab-bar"
    >
      <div className={styles.items}>
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`${styles.item} ${tab.id === active ? styles.active : ''}`}
            aria-current={tab.id === active ? 'page' : undefined}
            onClick={() => navigate(tab.link)}
            data-testid={`tab-${tab.id}`}
          >
            <Icon
              name={tab.icon}
              size={22}
              stroke={1.8}
            />
            <span className={styles.label}>{tab.label}</span>
          </button>
        ))}
      </div>
    </nav>
  )
}

export { isTabRoot }
export default TabBar
