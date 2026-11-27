import { useContext } from 'react'
import { useNavigate } from 'react-router'

import { BrandBottomLogo, Button, Icon, PageWrapper } from '@BasicComponents'
import { LegalFooter, TrustBadgeRow } from '@ComposedComponents'
import { AccountContext } from '@Contexts'
import { LocalStorageService } from '@Storage'

import styles from './CreateRestore.module.css'

const CreateRestorePage = () => {
  const { isExtended } = useContext(AccountContext)
  const navigate = useNavigate()
  const devLocations = [':300', ':800']
  const isDevMode = devLocations.some((location) =>
    window.location.href.includes(location),
  )

  const expandHandler = (dest) => {
    window.open(
      typeof browser !== 'undefined'
        ? // eslint-disable-next-line no-undef
          browser.runtime.getURL('wallet.html')
        : // eslint-disable-next-line no-undef
          chrome.runtime.getURL('wallet.html'),
      '_blank',
      LocalStorageService.setItem('extendPath', dest),
    )
  }

  const goToSetAccountPage = () => {
    if (isDevMode) {
      return navigate('/set-account')
    }
    isExtended ? navigate('/set-account') : expandHandler('/set-account')
  }

  const goToRestoreAccountPage = () => {
    navigate('/restore-account')
  }

  return (
    <PageWrapper className={styles.pageWrapper}>
      <BrandBottomLogo />
      <div
        data-testid="create-restore"
        className={styles.page}
      >
        <div className={styles.content}>
          <h1 className={styles.wordmark}>Mojito</h1>
          <h2 className={styles.title}>A fresh way to hold Mintlayer assets</h2>
          <p className={styles.subtitle}>
            Self-custody wallet for Bitcoin and Mintlayer tokens. Live prices,
            fast swaps, no custodians.
          </p>
          <div className={styles.actions}>
            <Button
              onClickHandle={goToSetAccountPage}
              extraStyleClasses={[styles.action, styles.primaryAction]}
            >
              Create a new wallet
              <Icon
                name="arrow_up_right"
                size={17}
                stroke={2.2}
              />
            </Button>
            <Button
              alternate
              onClickHandle={goToRestoreAccountPage}
              extraStyleClasses={[styles.action]}
            >
              Import existing wallet
              <Icon
                name="arrow_up_right"
                size={17}
                stroke={2.2}
              />
            </Button>
          </div>
          <div className={styles.trust}>
            <TrustBadgeRow />
          </div>
        </div>
        <div className={styles.footer}>
          <LegalFooter
            termsUrl="https://mintlayer.com"
            privacyUrl="https://mintlayer.com"
          />
        </div>
      </div>
    </PageWrapper>
  )
}

export default CreateRestorePage
