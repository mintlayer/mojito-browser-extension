/* eslint-disable no-undef */
import { ReactNode, useContext } from 'react'
import { useNavigate, useLocation } from 'react-router'

import { ReactComponent as LogoutImg } from '@Assets/images/icon-logout.svg'
import { ReactComponent as ExpandImg } from '@Assets/images/icon-expand.svg'
import { ReactComponent as SettingsImg } from '@Assets/images/icon-settings.svg'
import { ReactComponent as HomeImg } from '@Assets/images/icon-home.svg'

import { APP_VERSION } from '@Version'

import Icon from '../../basic/Icon/Icon'

import { AccountContext, MintlayerContext } from '@Contexts'
import { useRouteUnlocked } from '@Hooks'

import styles from './Navigation.module.css'

interface NavigationItem {
  id: number
  label: string
  icon: ReactNode
  link: string
  activeOn?: string[]
}

interface NavigationProps {
  toggleMenu?: boolean
}

const Navigation = ({ toggleMenu = true }: NavigationProps) => {
  const navigate = useNavigate()
  const location = useLocation()
  const {
    isAccountUnlocked,
    logout,
    addresses,
    isExtended,
    sliderMenuOpen,
    setSliderMenuOpen,
  } = useContext(AccountContext)
  const { setAllDataFetching } = useContext(MintlayerContext)
  const unlocked = useRouteUnlocked(location.pathname, isAccountUnlocked)

  // `unlocked` is a route-change snapshot: an in-page auto-lock clears the
  // session (addresses) BETWEEN route changes, so the menu must react to
  // the live context state too — a locked wallet must not keep showing the
  // logged-in nav list just because its route has not changed.
  const sessionActive = unlocked && !!addresses

  const toggleSliderMenu = () => {
    if (!toggleMenu) return
    setSliderMenuOpen(!sliderMenuOpen)
  }

  const onNavigationItemClick = (item: NavigationItem) => {
    navigate(item.link)
    toggleSliderMenu()
  }

  const expandHandler = () => {
    window.open(
      typeof browser !== 'undefined'
        ? browser.runtime.getURL('wallet.html')
        : chrome.runtime.getURL('wallet.html'),
      '_blank',
    )
  }

  const logoutHandler = () => {
    setAllDataFetching(false)
    logout()
    navigate('/')
    toggleSliderMenu()
  }

  const loggedNavigationList: NavigationItem[] = [
    {
      id: 1,
      label: 'Dashboard',
      icon: <HomeImg />,
      link: '/dashboard',
    },

    {
      id: 4,
      label: 'Settings',
      icon: <SettingsImg />,
      link: '/settings',
    },
    ...(process.env.REACT_APP_CONFIG_NAME !== 'production'
      ? [
          {
            id: 5,
            label: 'Connection Page',
            icon: <SettingsImg />,
            link: '/connect',
          },
        ]
      : []),
    ...(process.env.REACT_APP_CONFIG_NAME !== 'production'
      ? [
          {
            id: 6,
            label: 'Test Sign Transaction',
            icon: <SettingsImg />,
            link: '/wallet/Mintlayer/sign-external-transaction',
          },
        ]
      : []),
    ...(process.env.REACT_APP_CONFIG_NAME !== 'production'
      ? [
          {
            id: 7,
            label: 'Test Sign Bitcoin Transaction',
            icon: <SettingsImg />,
            link: '/wallet/Bitcoin/sign-transaction',
          },
        ]
      : []),
    ...(process.env.REACT_APP_CONFIG_NAME !== 'production'
      ? [
          {
            id: 8,
            label: 'Test Sign Challenge',
            icon: <SettingsImg />,
            link: '/wallet/Mintlayer/sign-challenge',
          },
        ]
      : []),
  ]

  const navigationList: NavigationItem[] = [
    {
      id: 1,
      label: 'Login',
      icon: <Icon name="lock" />,
      link: '/',
      activeOn: ['/', '/set-account-password'],
    },
    {
      id: 2,
      label: 'Create/Restore Wallet',
      icon: <Icon name="wallet" />,
      link: '/create-restore',
      activeOn: ['/create-restore', '/set-account', '/restore-account'],
    },
    {
      id: 3,
      label: 'Settings',
      icon: <SettingsImg />,
      link: '/settings',
    },
  ]

  const isActive = (item: NavigationItem) =>
    (item.activeOn ?? [item.link]).some(
      (path) =>
        location.pathname === path || location.pathname.startsWith(`${path}/`),
    )

  const navList = sessionActive ? loggedNavigationList : navigationList

  return (
    <>
      <ul className={styles.navigationList}>
        {navList.map((item) => (
          <li
            key={item.id}
            className={`${styles.navigationItem} ${isActive(item) ? styles.navigationItemActive : ''}`}
            onClick={() => {
              onNavigationItemClick(item)
            }}
          >
            <div className={styles.labelWrapper}>
              {item.icon}
              {item.label}
            </div>
          </li>
        ))}
      </ul>
      <ul className={styles.sliderBottomNav}>
        {!isExtended && (
          <li
            className={styles.bottomMenuItem}
            onClick={expandHandler}
            data-testid="navigation-expand-view"
          >
            <div className={styles.labelWrapper}>
              <ExpandImg /> Expand view
            </div>
          </li>
        )}
        {sessionActive && (
          <li
            className={styles.bottomMenuItem}
            onClick={logoutHandler}
            data-testid="navigation-logout"
          >
            <div className={styles.labelWrapper}>
              <LogoutImg />
              Logout
            </div>
          </li>
        )}
        <span className={styles.sliderVersion}>v{APP_VERSION}</span>
      </ul>
    </>
  )
}

export default Navigation
