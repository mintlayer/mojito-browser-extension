import { useContext, useState } from 'react'
import { useLocation } from 'react-router'

import {
  AssetPicker,
  ChoiceSheet,
  ScreenTitle,
  SecurityNote,
} from '@ComposedComponents'
import { MiniAction, PageWrapper, QrCode, TokenBadge } from '@BasicComponents'
import { badgeOfAsset } from '../../components/basic/TokenBadge/TokenBadge'
import {
  AccountContext,
  BitcoinContext,
  MintlayerContext,
  SettingsContext,
} from '@Contexts'
import { AppInfo } from '@Constants'
import { BTC, Portfolio, Receive } from '@Helpers'
import { useCopyFeedback } from '@Hooks'

import styles from './ReceivePage.module.css'

const QR_SIZE = 196
const COPIED_MS = 1400
const PREPARING = 'Preparing your address…'

const ownAddresses = (addresses, chain) =>
  chain === 'Bitcoin'
    ? (addresses?.btcAddresses?.btcReceivingAddresses || [])
        .map(BTC.getBtcAddressString)
        .filter(Boolean)
    : addresses?.mlAddresses?.mlReceivingAddresses || []

const ReceivePage = () => {
  const { state } = useLocation()
  const { addresses, accountID } = useContext(AccountContext)
  const { networkType } = useContext(SettingsContext)
  const { unusedAddresses: btcUnused } = useContext(BitcoinContext)
  const { unusedAddresses: mlUnused } = useContext(MintlayerContext)
  const [chainId, setChainId] = useState(Receive.chainOf(state?.chain).id)
  const [picking, setPicking] = useState(false)
  const [pinned, setPinned] = useState({})
  const { copied, copy: copyText } = useCopyFeedback(COPIED_MS)

  const chain = Receive.chainOf(chainId)
  const isTestnet = networkType === AppInfo.NETWORK_TYPES.TESTNET
  const own = ownAddresses(addresses, chain.id)
  const unused =
    chain.id === 'Bitcoin' ? btcUnused?.receivingAddress : mlUnused?.receive
  const key = `${accountID}:${networkType}:${chain.id}`

  if (pinned[key] === undefined && Receive.isOwnUnused(own, unused)) {
    setPinned((current) => ({ ...current, [key]: unused }))
  }

  const address = pinned[key] ?? Receive.receiveAddress(own, unused)
  const canShare = typeof navigator.share === 'function'

  const copy = () => copyText(address)

  const share = () => navigator.share({ text: address }).catch(() => {})

  const pick = (id) => {
    setChainId(id)
    setPicking(false)
  }

  const optionOf = (id) => ({
    badge: badgeOfAsset({ symbol: Receive.chainOf(id).symbol, type: 'coin' }),
    name: Portfolio.holdingName(id, isTestnet),
    caption: Receive.chainName(id, isTestnet),
  })
  const selected = optionOf(chain.id)

  return (
    <PageWrapper className={styles.pageWrapper}>
      <div
        className={styles.page}
        data-testid="receive-page"
      >
        <div className={styles.scroll}>
          <div className={styles.main}>
            <ScreenTitle title="Receive" />

            <div className={styles.picker}>
              <AssetPicker
                {...selected}
                onClick={() => setPicking(true)}
              />
            </div>

            {address && (
              <div className={styles.qr}>
                <QrCode
                  value={address}
                  size={QR_SIZE}
                />
              </div>
            )}
          </div>

          <div className={styles.details}>
            {address ? (
              <>
                <div className={styles.addressCard}>
                  <span className={styles.addressLabel}>
                    {Receive.addressLabel(chain.id, isTestnet)}
                  </span>
                  <span
                    className={styles.address}
                    data-testid="receive-address"
                  >
                    {address}
                  </span>
                </div>

                <div className={styles.actions}>
                  <MiniAction
                    icon="copy"
                    label={copied ? 'Copied' : 'Copy'}
                    stroke={1.8}
                    onClick={copy}
                    dataTestId="receive-copy"
                  />
                  {canShare && (
                    <MiniAction
                      icon="share"
                      label="Share"
                      stroke={1.8}
                      onClick={share}
                      dataTestId="receive-share"
                    />
                  )}
                </div>

                <div className={styles.note}>
                  <SecurityNote
                    icon="info"
                    text={Receive.receiveNote(chain.id, isTestnet)}
                  />
                </div>
              </>
            ) : (
              <p
                className={styles.waiting}
                data-testid="receive-preparing"
              >
                {PREPARING}
              </p>
            )}
          </div>
        </div>
      </div>

      <ChoiceSheet
        open={picking}
        title="Asset"
        choices={Receive.RECEIVE_CHAINS.map(({ id }) => {
          const option = optionOf(id)
          return {
            id,
            label: option.name,
            description: option.caption,
            badge: <TokenBadge {...option.badge} />,
          }
        })}
        selected={chain.id}
        onPick={pick}
        onClose={() => setPicking(false)}
      />
    </PageWrapper>
  )
}

export default ReceivePage
