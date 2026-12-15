import { useLocation } from 'react-router'
import { useContext, useState } from 'react'
import { AccountContext, MintlayerContext, SettingsContext } from '@Contexts'
import { Button, PageWrapper } from '@BasicComponents'
import { DetailCard, SiteHead } from '@ComposedComponents'
import { sendPopupResponse } from '@Browser'
import { DappSession, Send } from '@Helpers'
import AbilityList from './AbilityList'
import TrustNote from './TrustNote'
import BitcoinDataNotice from './BitcoinDataNotice'
import styles from './ConnectionPage.module.css'

const ABILITIES = [
  'See your addresses and their public keys',
  'Ask you to sign transactions and messages — nothing is signed without you',
]

const ACTION_STYLES = [styles.actionButton]

const networkLabel = (networkType) =>
  networkType === 'testnet' ? 'Mintlayer Testnet' : 'Mintlayer'

export const ConnectionPage = () => {
  const { state } = useLocation()
  const { addresses, accountName } = useContext(AccountContext)
  const { networkType } = useContext(SettingsContext)
  const { unusedAddresses } = useContext(MintlayerContext)

  const origin = state?.request?.origin || DappSession.UNKNOWN_WEBSITE
  const site = DappSession.siteOf(origin)
  const permissions = Array.isArray(state?.request?.permissions)
    ? state.request.permissions
    : []
  const requireBTC = permissions.includes('bitcoin')
  const [provideBitcoinData, setProvideBitcoinData] = useState(requireBTC)

  const ml = addresses?.mlAddresses
  const firstAddress = Array.isArray(ml?.mlReceivingAddresses)
    ? ml.mlReceivingAddresses[0]
    : undefined
  const hasWalletAddresses = Boolean(firstAddress)

  const answer = (result) =>
    sendPopupResponse({
      method: 'connect',
      requestId: state?.request?.requestId,
      origin,
      result,
    })

  const handleConnect = () => {
    if (!hasWalletAddresses) return
    answer(
      DappSession.sessionOf({
        origin,
        network: networkType,
        ml,
        nextChange: unusedAddresses?.change,
        btc: addresses?.btcAddresses,
        shareBitcoin: provideBitcoinData,
        timestamp: Date.now(),
      }),
    )
  }

  const handleReject = () => answer(null)

  const submitHandler = (event) => {
    event.preventDefault()
    handleConnect()
  }

  return (
    <PageWrapper className={styles.pageWrapper}>
      <form
        className={styles.form}
        onSubmit={submitHandler}
        method="POST"
      >
        <div className={styles.scrollArea}>
          <SiteHead site={site} />
          <p className={styles.lead}>wants to connect to your wallet.</p>

          <DetailCard
            dataTestId="connect-details"
            rows={[
              {
                label: 'Wallet',
                value: accountName || 'Your wallet',
                ...(firstAddress && {
                  caption: (
                    <span className={styles.address}>
                      {Send.shortenAddress(firstAddress)}
                    </span>
                  ),
                }),
              },
              { label: 'Network', value: networkLabel(networkType) },
            ]}
          />

          <AbilityList
            title="It will be able to"
            items={ABILITIES}
          />

          {requireBTC && (
            <BitcoinDataNotice
              provideBitcoinData={provideBitcoinData}
              onToggle={setProvideBitcoinData}
            />
          )}

          {!hasWalletAddresses && (
            <p
              className={styles.warning}
              role="alert"
              data-testid="incomplete-data-warning"
            >
              Wallet data incomplete — unlock your wallet and try again
            </p>
          )}

          <TrustNote text="Only connect to sites you trust. You can disconnect it in Settings." />
        </div>

        <div className={styles.actions}>
          <Button
            onClickHandle={handleConnect}
            extraStyleClasses={ACTION_STYLES}
            disabled={!hasWalletAddresses}
            dataTestId="connect-button"
          >
            Connect
          </Button>
          <Button
            onClickHandle={handleReject}
            extraStyleClasses={ACTION_STYLES}
            dataTestId="reject-button"
            alternate
          >
            Reject
          </Button>
        </div>
      </form>
    </PageWrapper>
  )
}

export default ConnectionPage
