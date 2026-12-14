import { useContext, useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import Decimal from 'decimal.js'

import { AmountEntry, FlowPill, StepScreen } from '@ComposedComponents'
import { PageWrapper, Seg } from '@BasicComponents'
import { AccountContext, BitcoinContext, MintlayerContext } from '@Contexts'
import { BTCTransaction, BTC_ADDRESS_TYPE_ENUM } from '@Cryptos'
import { Account } from '@Entities'
import { Electrum, Mintlayer } from '@APIs'
import { BTC as BTCHelper, BuildError, Format, Portfolio, Send } from '@Helpers'
import { useFeeQuote } from '@Hooks'

import useSendAssets from './useSendAssets'
import styles from './Send.module.css'

const FIAT_DECIMALS = 2
const TIERS = [
  ['LOW', 'Slow'],
  ['MEDIUM', 'Medium'],
  ['HIGH', 'Fast'],
]
const NO_RATES = 'Could not load the network fee rates. Try again in a moment.'
const FEE_FAILED = 'Could not work out the fee for this payment'
const NO_SUBMIT_ERROR = { request: '', message: '' }

const buildMlTransaction = async ({ client, utxos, to, amount, tokenId }) =>
  client.buildTransaction({
    type: 'Transfer',
    params: tokenId
      ? {
          to,
          amount,
          token_id: tokenId,
          token_details: await Mintlayer.getTokenById(tokenId),
        }
      : { to, amount },
    opts: { withUTXO: utxos },
  })

const buildMlReserve = ({ client, utxos, to }) =>
  client.buildTransaction({
    type: 'Transfer',
    params: { to, amount: Send.SMALLEST_ML },
    opts: { withUTXO: utxos, forceSpendUtxo: Send.coinUtxosOf(utxos) },
  })

const btcFeeOf = (btcQuote) => btcQuote.totalFeeCrypto

const quoteBtc = async ({ accountID, to, utxos, amount, feeRate }) => {
  const currentAccount = await Account.getAccount(accountID)
  const btcWalletType =
    currentAccount.walletType || BTC_ADDRESS_TYPE_ENUM.NATIVE_SEGWIT
  const totalFeeSatoshi = await BTCTransaction.calculateBtcTransactionFee({
    to,
    amount: BTCHelper.convertBtcToSatoshi(amount),
    utxos: utxos || [],
    feeRate,
    walletType: btcWalletType,
  })
  return {
    totalFeeSatoshi,
    totalFeeCrypto: Format.BTCValue(
      BTCHelper.convertSatoshiToBtc(totalFeeSatoshi),
    ),
    approvedUtxos: utxos || [],
    btcWalletType,
  }
}

const SendAmountPage = () => {
  const { state } = useLocation()
  const navigate = useNavigate()
  const { assets, assetOf, isTestnet } = useSendAssets()
  const { accountID } = useContext(AccountContext)
  const { client, utxos, balance: mlBalance } = useContext(MintlayerContext)
  const { btcUtxos } = useContext(BitcoinContext)
  const [entered, setEntered] = useState('')
  const [unit, setUnit] = useState('token')
  const [tier, setTier] = useState('MEDIUM')
  const [rates, setRates] = useState(null)
  const [ratesError, setRatesError] = useState('')
  const [submitError, setSubmitError] = useState(NO_SUBMIT_ERROR)
  const [submitting, setSubmitting] = useState(false)

  const [chosen] = useState(() => assetOf(state?.asset))
  const asset = assets.find((item) => item.id === chosen.id) ?? chosen
  const address = state?.address ?? ''
  const isBtc = asset.chain === 'Bitcoin'
  const isToken = asset.type === 'token'
  const feeSymbol = isBtc ? 'BTC' : 'ML'
  const amount = Send.tokenAmount(entered, unit, asset.price)
    .toDecimalPlaces(asset.decimals, Decimal.ROUND_DOWN)
    .toFixed()
  const feeRate = rates?.[tier]
  const tokenId = isToken ? asset.id : null
  const quote = (value) =>
    isBtc
      ? quoteBtc({
          accountID,
          to: address,
          utxos: btcUtxos,
          amount: value,
          feeRate,
        })
      : buildMlTransaction({
          client,
          utxos,
          to: address,
          amount: value,
          tokenId,
        })

  useEffect(() => {
    if (!isBtc) return
    let cancelled = false
    Electrum.getFeesEstimates()
      .then((estimates) => {
        if (cancelled) return
        const found = Send.feeRatesOf(
          BTCHelper.parseFeesEstimates(JSON.parse(estimates)),
          isTestnet,
        )
        if (found) setRates(found)
        else setRatesError(NO_RATES)
      })
      .catch(() => {
        if (!cancelled) setRatesError(NO_RATES)
      })
    return () => {
      cancelled = true
    }
  }, [isBtc, isTestnet])

  const canQuote =
    Boolean(address) && (isBtc ? Boolean(feeRate) : Boolean(client))
  const utxoCount = (isBtc ? btcUtxos : utxos)?.length ?? 0
  const request = `${asset.id}:${address}:${amount}:${feeRate}`
  const quoted = useFeeQuote({
    enabled: canQuote && Number(amount) > 0,
    request: `${request}:${utxoCount}`,
    quote: () => quote(Number(amount)),
    fallback: FEE_FAILED,
    feeOf: isBtc ? btcFeeOf : undefined,
  })
  const { fee, loading: feeLoading, error: feeError } = quoted
  const reserve = useFeeQuote({
    enabled: canQuote && !isToken && utxoCount > 0,
    request: `${asset.id}:${address}:${feeRate}:${utxoCount}`,
    quote: () =>
      isBtc
        ? quoteBtc({
            accountID,
            to: address,
            utxos: btcUtxos,
            amount: asset.balance,
            feeRate,
          })
        : buildMlReserve({ client, utxos, to: address }),
    fallback: FEE_FAILED,
    feeOf: isBtc ? btcFeeOf : undefined,
  })

  if (!address || (state?.asset && chosen.id !== state.asset)) {
    return (
      <Navigate
        to="/send"
        replace
      />
    )
  }

  const check = Send.checkAmount({
    amount,
    balance: asset.balance,
    fee: fee ?? 0,
    feeBalance: mlBalance,
    symbol: asset.symbol,
    feeSymbol,
    feeFromBalance: !isToken,
  })
  const notice =
    check.message ||
    ratesError ||
    feeError ||
    (submitError.request === request ? submitError.message : '')
  const ready =
    check.valid &&
    fee !== null &&
    !feeLoading &&
    !feeError &&
    !ratesError &&
    !submitting
  const equivalent =
    unit === 'token'
      ? Send.fiatEquivalent(amount, asset.price)
      : `≈ ${amount} ${asset.symbol}`

  const flip = () => {
    setEntered(
      unit === 'token'
        ? new Decimal(amount)
            .times(asset.price)
            .toDecimalPlaces(FIAT_DECIMALS, Decimal.ROUND_DOWN)
            .toFixed()
        : amount,
    )
    setUnit(unit === 'token' ? 'fiat' : 'token')
  }

  const max = () => {
    setUnit('token')
    setEntered(
      Send.maxAmount({
        balance: asset.balance,
        fee: isToken ? 0 : reserve.fee,
        decimals: asset.decimals,
        feeIncluded: !isToken,
      }),
    )
  }

  const review = async () => {
    setSubmitError(NO_SUBMIT_ERROR)
    setSubmitting(true)
    try {
      if (isBtc) {
        const quoted = await quote(Number(amount))
        navigate('/wallet/Bitcoin/send-btc-transaction/confirm', {
          state: {
            address,
            amountInCrypto: Format.BTCValue(amount),
            amountInFiat: Format.fiatValue(Number(amount) * asset.price),
            fee: feeRate,
            totalFeeFiat: Format.fiatValue(
              Number(quoted.totalFeeCrypto) * asset.price,
            ),
            totalFeeCrypto: quoted.totalFeeCrypto,
            totalFeeSatoshi: quoted.totalFeeSatoshi,
            approvedUtxos: quoted.approvedUtxos,
            btcWalletType: quoted.btcWalletType,
            walletType: {
              name: 'Bitcoin',
              ticker: 'BTC',
              chain: 'bitcoin',
              tokenId: null,
            },
            transactionAmount: Number(amount),
          },
        })
        return
      }
      await client.signTransaction(await quote(Number(amount)))
    } catch (error) {
      setSubmitError({
        request,
        message: BuildError.messageOf(error, FEE_FAILED),
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PageWrapper className={styles.pageWrapper}>
      <StepScreen
        total={Send.SEND_STEPS}
        current={2}
        title="Amount"
        actionLabel={submitting ? 'Preparing…' : 'Review'}
        actionDisabled={!ready}
        onSubmit={review}
        dataTestId="send-amount-step"
        split
      >
        <FlowPill
          label="To"
          dataTestId="send-to"
        >
          {Send.shortenAddress(address)}
        </FlowPill>

        <AmountEntry
          value={entered}
          unit={unit === 'fiat' ? 'USD' : asset.symbol}
          decimals={unit === 'fiat' ? FIAT_DECIMALS : asset.decimals}
          onChange={setEntered}
          testIdPrefix="send"
          equivalent={equivalent}
          flipTo={unit === 'fiat' ? asset.symbol : 'USD'}
          onFlip={asset.price > 0 ? flip : undefined}
          available={Portfolio.formatQuantity(
            asset.balance,
            Math.min(asset.decimals, 4),
            asset.symbol,
          )}
          onMax={max}
          maxDisabled={!isToken && reserve.fee === null}
          fee={Send.feeText({
            loading: feeLoading,
            fee,
            symbol: feeSymbol,
            suffix: isBtc ? ` · ${feeRate} sat/vB` : '',
          })}
          notice={notice}
        >
          {isBtc && (
            <div className={styles.tiers}>
              <Seg
                value={tier}
                options={TIERS.map(([level, label]) => [
                  level,
                  rates ? `${label} · ${rates[level]}` : label,
                ])}
                onChange={setTier}
              />
            </div>
          )}
        </AmountEntry>
      </StepScreen>
    </PageWrapper>
  )
}

export default SendAmountPage
