import { useLocation, useNavigate } from 'react-router'
import { useState, useContext, useEffect } from 'react'
import Decimal from 'decimal.js'
import { Button, PageWrapper, TextLink, TokenBadge } from '@BasicComponents'
import {
  BeSheet,
  ConfirmCredential,
  DetailCard,
  SecurityNote,
  SentScreen,
  StepScreen,
  confirmTitle,
} from '@ComposedComponents'
import { AccountContext, BitcoinContext, SettingsContext } from '@Contexts'
import { BTCTransaction } from '@Cryptos'
import { Account } from '@Entities'
import { BTC as BTCHelper, Portfolio, Send } from '@Helpers'
import { Electrum } from '@APIs'
import { AppInfo } from '@Constants'
import { PASSKEY_FAILED, usePasskeyConfirm } from '@Hooks'
import { badgeOfAsset } from '../../components/basic/TokenBadge/TokenBadge'

import styles from './ConfirmBtcTransaction.module.css'

const WARNING =
  'Transactions cannot be reversed. Check the address once more before you send.'
const keepOpen = () => {}

const ConfirmBtcTransactionPage = () => {
  const { state } = useLocation()
  const navigate = useNavigate()

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [sendingTransaction, setSendingTransaction] = useState(false)
  const [transactionTxid, setTransactionTxid] = useState(null)
  const [txErrorMessage, setTxErrorMessage] = useState(null)

  const { accountID, addresses } = useContext(AccountContext)
  const { passkeyMode, toPassword, toPasskey } = usePasskeyConfirm(accountID)
  const { unusedAddresses: unusedBtcAddresses, fetchAllData } =
    useContext(BitcoinContext)
  const { networkType } = useContext(SettingsContext)
  const isTestnet = networkType === AppInfo.NETWORK_TYPES.TESTNET

  const {
    address,
    amountInFiat,
    fee,
    totalFeeFiat,
    totalFeeCrypto,
    totalFeeSatoshi,
    approvedUtxos,
    btcWalletType,
    walletType,
    poolData,
  } = state || {}

  const amountFiat = isTestnet ? '0,00' : amountInFiat
  const feeFiat = isTestnet ? '0,00' : totalFeeFiat
  const ticker = walletType?.name === 'Bitcoin' ? 'BTC' : 'ML'

  const isLowReward =
    poolData &&
    (poolData[0].cost_per_block.decimal > AppInfo.APPROPRIATE_COST_PER_BLOCK ||
      parseFloat(poolData[0].margin_ratio_per_thousand) >
        AppInfo.APPROPRIATE_MARGIN_RATIO_PER_THOUSAND)

  const getChangeAddress = () => {
    const candidate =
      unusedBtcAddresses?.changeAddress ||
      addresses?.btcAddresses?.btcChangeAddresses?.[0]

    if (typeof candidate === 'string') return candidate
    if (typeof candidate?.address === 'string') return candidate.address
    if (typeof candidate === 'object') {
      const key = Object.keys(candidate)[0]
      if (typeof key === 'string') return key
    }
    throw new Error('Missing BTC change address')
  }

  const handleApprove = () => {
    setIsModalOpen(true)
  }

  const handleDecline = () => {
    navigate(-1)
  }

  const handleModalDecline = () => {
    setPassword('')
    setSendingTransaction(false)
    setTxErrorMessage('')
    toPasskey()
    setIsModalOpen(false)
  }

  const switchToPassword = () => {
    setTxErrorMessage('')
    toPassword()
  }

  const unlockBtcKeys = async () => {
    if (!passkeyMode) {
      return Account.unlockAccount(accountID, password, { wallets: ['btc'] })
    }
    try {
      return await Account.unlockAccountWithPasskey(accountID, {
        wallets: ['btc'],
      })
    } catch {
      toPassword()
      throw new Error(PASSKEY_FAILED)
    }
  }

  const handleModalSubmit = async () => {
    if (!passkeyMode && !password) {
      setTxErrorMessage('Password must be set.')
      return
    }

    setSendingTransaction(true)
    try {
      // The user approved the recap (amount, fee) quoted from a UTXO
      // snapshot frozen on the send form. Rebuilding from the live
      // BitcoinContext UTXO list here would silently sign a different
      // transaction (different inputs, different fee) whenever a background
      // refresh changed the set in between. Broadcast is therefore built
      // from the approved snapshot only, and fails closed if that snapshot
      // no longer reproduces the approved fee.
      // The gate covers every approval figure the signed transaction
      // depends on: a crafted route state that freezes the UTXO trio but
      // drops the recipient would otherwise unlock keys and let
      // buildTransaction silently fold the missing recipient output into
      // the wallet change address (an approved-looking self-send).
      if (
        !Array.isArray(approvedUtxos) ||
        typeof totalFeeSatoshi !== 'number' ||
        typeof btcWalletType !== 'string' ||
        typeof address !== 'string' ||
        !address ||
        fee == null
      ) {
        throw new Error(
          'Approved transaction data is missing. Please review the transaction and try again.',
        )
      }

      const transactionAmountInSatoshi = BTCHelper.convertBtcToSatoshi(
        state.transactionAmount,
      )

      const approvedFee = await BTCTransaction.calculateBtcTransactionFee({
        to: address,
        amount: transactionAmountInSatoshi,
        utxos: approvedUtxos,
        feeRate: fee,
        walletType: btcWalletType,
      })
      if (approvedFee !== totalFeeSatoshi) {
        throw new Error(
          'Fee changed since approval. Please review the transaction and confirm again.',
        )
      }

      const { btcPrivateKeys } = await unlockBtcKeys()

      // eslint-disable-next-line no-unused-vars
      const [__, transactionHex] = await BTCTransaction.buildTransaction({
        to: address,
        amount: transactionAmountInSatoshi,
        utxos: approvedUtxos,
        feeRate: fee,
        walletType: btcWalletType,
        changeAddress: getChangeAddress(),
        root: btcPrivateKeys,
      })

      const result = await Electrum.broadcastTransaction(transactionHex)
      const txid = JSON.parse(result).txid
      setTransactionTxid(txid)
      setTxErrorMessage('')
      setPassword('')

      if (fetchAllData) {
        await fetchAllData(true)
      }
    } catch (e) {
      // Account.unlockAccount rejects with a sentinel object (not an Error)
      // when the password is wrong. Prefer an explicitly typed flag when the
      // entity ever grows one, then fall back to the known rejection shapes.
      const isWrongPassword =
        e?.wrongPassword === true ||
        e?.code === 'WRONG_PASSWORD' ||
        e?.name === '' ||
        e?.address === ''
      if (isWrongPassword) {
        setTxErrorMessage('Incorrect password')
        setPassword('')
      } else if (typeof e === 'string' && e.includes('Invalid amount')) {
        setTxErrorMessage('Balance is not enough to cover the transaction')
        setIsModalOpen(false)
      } else {
        setTxErrorMessage(e.message || 'Transaction failed')
        setPassword('')
      }
    } finally {
      setSendingTransaction(false)
    }
  }

  const goBackToWallet = async () => {
    navigate('/dashboard')
  }

  useEffect(() => {
    if (!state) {
      navigate('/dashboard')
    }
  }, [state, navigate])

  if (!state) {
    return null
  }

  const amountText = Portfolio.formatExactDigits(
    state.transactionAmount,
    AppInfo.BTC_DECIMALS,
  )
  const totalText = `${Portfolio.formatExactDigits(
    new Decimal(state.transactionAmount || 0)
      .plus(new Decimal(Number(totalFeeCrypto) || 0))
      .toNumber(),
    AppInfo.BTC_DECIMALS,
  )} ${ticker}`
  const fiatOf = (value) =>
    !isTestnet && Number(value) > 0 ? `≈ $${value}` : undefined
  const feeFiatText = fiatOf(feeFiat)

  if (transactionTxid) {
    return (
      <PageWrapper className={styles.pageWrapper}>
        <SentScreen
          txid={transactionTxid}
          amount={amountText}
          symbol={ticker}
          address={address}
          onBack={goBackToWallet}
          onView={() => navigate(`/transaction/Bitcoin/${transactionTxid}`)}
        />
      </PageWrapper>
    )
  }

  return (
    <PageWrapper className={styles.pageWrapper}>
      <StepScreen
        total={Send.SEND_STEPS}
        current={Send.SEND_STEPS}
        title="Review"
        actionLabel="Confirm & send"
        onSubmit={handleApprove}
        actionTestId="review-confirm"
        dataTestId="btc-review"
        split
        aside={
          <>
            <div className={styles.totals}>
              <DetailCard
                dataTestId="review-totals"
                rows={[
                  {
                    label: 'Amount',
                    value: `${amountText} ${ticker}`,
                    caption: fiatOf(amountFiat),
                  },
                  {
                    label: 'Network fee',
                    value: `${totalFeeCrypto} ${ticker}`,
                    caption: feeFiatText
                      ? `${fee} sat/vB · ${feeFiatText}`
                      : `${fee} sat/vB`,
                  },
                  { label: 'Total', value: totalText, emphasis: true },
                ]}
              />
            </div>

            {isLowReward && (
              <p className={styles.poolWarning}>
                Please note: The pool you are using has a high cost per block
                and/or margin ratio. This may result in lower rewards.
              </p>
            )}

            <div className={styles.note}>
              <SecurityNote text={WARNING} />
            </div>
          </>
        }
        afterAction={
          <TextLink
            label="Cancel"
            onClick={handleDecline}
            dataTestId="review-decline"
          />
        }
      >
        <div className={styles.summary}>
          <TokenBadge
            {...badgeOfAsset({ symbol: ticker, type: 'coin' })}
            size="hero"
          />
          <p className={styles.amount}>
            {amountText}
            <span className={styles.unit}> {ticker}</span>
          </p>
          {fiatOf(amountFiat) && (
            <p className={styles.fiat}>{fiatOf(amountFiat)}</p>
          )}
        </div>

        <DetailCard
          rows={[
            { label: 'To', value: address, mono: true },
            {
              label: 'Network',
              value: isTestnet ? 'Bitcoin Testnet' : 'Bitcoin',
            },
          ]}
        />
      </StepScreen>

      <BeSheet
        open={isModalOpen}
        onClose={sendingTransaction ? keepOpen : handleModalDecline}
        title={confirmTitle(passkeyMode)}
      >
        <div
          className={styles.sheet}
          data-testid="btc-password-sheet"
        >
          <ConfirmCredential
            passkey={passkeyMode}
            password={password}
            onPasswordChange={setPassword}
            onUsePassword={switchToPassword}
            invalid={Boolean(txErrorMessage)}
          />
          <p
            className={styles.error}
            role={txErrorMessage ? 'alert' : undefined}
            data-testid="review-error"
          >
            {txErrorMessage}
          </p>
          <div className={styles.sheetActions}>
            <Button
              alternate
              onClickHandle={handleModalDecline}
              disabled={sendingTransaction}
              extraStyleClasses={[styles.secondary]}
            >
              Cancel
            </Button>
            <Button
              onClickHandle={handleModalSubmit}
              disabled={sendingTransaction}
              extraStyleClasses={[styles.secondary]}
              dataTestId="review-send"
            >
              {sendingTransaction ? 'Sending…' : 'Send'}
            </Button>
          </div>
        </div>
      </BeSheet>
    </PageWrapper>
  )
}

export default ConfirmBtcTransactionPage
