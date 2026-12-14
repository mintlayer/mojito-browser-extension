import { useContext } from 'react'
import { useNavigate, useLocation } from 'react-router'

import { ReactComponent as BackImg } from '@Assets/images/icon-arrow-left.svg'
import { ReactComponent as MenuImg } from '@Assets/images/icon-hamburger.svg'
import { ReactComponent as SettingsImg } from '@Assets/images/icon-settings.svg'

import { Button, Logo } from '@BasicComponents'
import { UpdateButton, SliderMenu, Navigation } from '@ComposedComponents'
import { AccountContext } from '@Contexts'
import { useRouteUnlocked } from '@Hooks'

import { isTabRoot } from '../TabBar/TabBar'

import styles from './Header.module.css'

const WIDE_BARE_PAGES = ['/receive']

const Header = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const {
    isAccountUnlocked,
    addresses,
    sliderMenuOpen,
    setSliderMenuOpen,
    customBackAction,
  } = useContext(AccountContext)
  const unlocked = useRouteUnlocked(location.pathname, isAccountUnlocked)

  // `unlocked` is a route-change snapshot: an in-page auto-lock clears the
  // session (addresses) BETWEEN route changes, so the chrome must react to
  // the live context state too — a locked wallet must not keep rendering
  // as unlocked just because its route has not changed.
  const sessionActive = unlocked && !!addresses

  const coinType = location.pathname.includes('/wallet/')
    ? location.pathname.split('/wallet/')[1].split('/')[0]
    : ''

  const isWalletPage = location.pathname === '/wallet/' + coinType
  const isSettingsPage = location.pathname === '/settings'
  const isStakingPage = location.pathname === '/wallet/' + coinType + '/staking'

  const noBackButtonPages = ['/dashboard', '/']
  const noBackButton = noBackButtonPages.includes(location.pathname)
  const isWordmarkPage = [
    '/create-restore',
    '/set-account-password',
    '/set-account',
    '/restore-account',
  ].includes(location.pathname)
  // Onboarding welcome screen is self-contained in the new design: no chrome.
  const isBarePage = location.pathname === '/'
  const isBareInWideView =
    sessionActive &&
    !customBackAction &&
    (isTabRoot(location.pathname) ||
      WIDE_BARE_PAGES.includes(location.pathname))

  const goBack = () => {
    if (isWalletPage) {
      navigate('/dashboard')
      return
    }
    if (isSettingsPage) {
      navigate(sessionActive ? '/dashboard' : '/')
      return
    }
    if (isStakingPage) {
      navigate('/dashboard')
      return
    }
    return customBackAction ? customBackAction() : navigate(-1)
  }

  const openSliderMenu = () => {
    setSliderMenuOpen(true)
  }

  const closeSliderMenu = () => {
    setSliderMenuOpen(false)
  }

  if (isBarePage) return null

  return (
    <header
      className={`${styles.header} ${isBareInWideView ? styles.wideBare : ''}`}
      data-testid="header-container"
    >
      <div className={noBackButton ? styles.invisible : ''}>
        <Button
          extraStyleClasses={[styles.backButton]}
          onClickHandle={goBack}
        >
          <BackImg />
        </Button>
      </div>

      <div className={styles.expandWrapped}>
        <Button
          extraStyleClasses={[styles.menuButton]}
          onClickHandle={openSliderMenu}
          dataTestId="header-menu-button"
        >
          <MenuImg />
        </Button>
      </div>
      {!isWordmarkPage && (
        <div className={styles.logoWrapper}>
          <Logo />
          {sessionActive && <UpdateButton />}
        </div>
      )}

      {!sessionActive && (
        <div className={styles.settingsExpand}>
          <Button
            extraStyleClasses={[styles.settingsButton]}
            onClickHandle={() => navigate('/settings')}
          >
            <SettingsImg />
          </Button>
        </div>
      )}

      <SliderMenu
        isOpen={sliderMenuOpen}
        onClose={closeSliderMenu}
      >
        <Navigation />
      </SliderMenu>
    </header>
  )
}

export default Header
