import { useContext, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { validate } from 'wallet-address-validator'

import {
  AddressInput,
  AssetPicker,
  ChoiceSheet,
  RecipientRow,
  StepScreen,
} from '@ComposedComponents'
import { PageWrapper, TokenBadge } from '@BasicComponents'
import { MintlayerContext } from '@Contexts'
import { useBtcWalletInfo } from '@Hooks'
import { ML, Send, Transactions } from '@Helpers'

import useSendAssets from './useSendAssets'
import styles from './Send.module.css'

const SendPage = () => {
  const { state } = useLocation()
  const navigate = useNavigate()
  const { assets, assetOf, networkType } = useSendAssets()
  const {
    transactions: mlTransactions,
    tokenBalances,
    tokenMap,
  } = useContext(MintlayerContext)
  const { transactions: btcTransactions } = useBtcWalletInfo()
  const [assetId, setAssetId] = useState(state?.asset ?? 'Mintlayer')
  const [address, setAddress] = useState(state?.address ?? '')
  const [picking, setPicking] = useState(false)

  const asset = assetOf(assetId)
  const isBtc = asset.chain === 'Bitcoin'
  const check = Send.checkRecipient(
    address,
    isBtc
      ? (value) => validate(value, 'btc', networkType)
      : (value) => ML.isMlAddressValid(value, networkType),
    asset.chain,
  )
  const recents = isBtc
    ? Send.recentRecipients(btcTransactions || [], () => 'BTC')
    : Send.recentRecipients(mlTransactions || [], (tx) =>
        Transactions.resolveTxSymbol(tx, tokenBalances, tokenMap),
      )

  const pick = (id) => {
    if (assetOf(id).chain !== asset.chain) setAddress('')
    setAssetId(id)
    setPicking(false)
  }

  const next = () =>
    navigate('/send/amount', {
      state: { asset: asset.id, address: address.trim() },
    })

  return (
    <PageWrapper className={styles.pageWrapper}>
      <StepScreen
        total={Send.SEND_STEPS}
        current={1}
        title="Send"
        actionLabel="Continue"
        actionDisabled={!check.valid}
        onSubmit={next}
        dataTestId="send-step"
        split
        aside={
          recents.length > 0 && (
            <>
              <span className={`${styles.label} ${styles.recentLabel}`}>
                Recent
              </span>
              {recents.map((recipient) => (
                <RecipientRow
                  key={recipient.address}
                  name={recipient.name}
                  address={recipient.address}
                  onClick={() => setAddress(recipient.address)}
                />
              ))}
            </>
          )
        }
      >
        <div className={styles.picker}>
          <AssetPicker
            badge={asset.badge}
            name={asset.name}
            caption={asset.caption}
            onClick={() => setPicking(true)}
          />
        </div>

        <AddressInput
          id="send-recipient"
          label="Recipient address"
          value={address}
          onChange={setAddress}
          placeholder="Paste the address"
          message={check.message}
          pasteTestId="send-paste"
          errorTestId="send-recipient-error"
        />
      </StepScreen>

      <ChoiceSheet
        open={picking}
        title="Asset"
        choices={assets.map((option) => ({
          id: option.id,
          label: option.name,
          description: option.caption,
          badge: <TokenBadge {...option.badge} />,
        }))}
        selected={asset.id}
        onPick={pick}
        onClose={() => setPicking(false)}
      />
    </PageWrapper>
  )
}

export default SendPage
