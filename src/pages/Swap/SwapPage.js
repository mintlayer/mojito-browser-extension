import { useContext, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import Decimal from 'decimal.js'

import {
  EmptyNote,
  OrderCard,
  OrderSheet,
  SwapBox,
  SwapTokenSheet,
} from '@ComposedComponents'
import {
  Button,
  Eyebrow,
  Icon,
  PageWrapper,
  Seg,
  SegmentBar,
  Toast,
} from '@BasicComponents'
import { MintlayerContext } from '@Contexts'
import { useFeeQuote, useFillOrder, useHiddenBalances, useToast } from '@Hooks'
import { BuildError, Portfolio, Send, Swap } from '@Helpers'
import { badgeOfAsset } from '../../components/basic/TokenBadge/TokenBadge'

import useSwapOrders from './useSwapOrders'
import useSwapTokens from './useSwapTokens'
import styles from './Swap.module.css'

const SORTS = [
  ['rate', 'Rate'],
  ['size', 'Size'],
]
const FEE_FAILED = 'Could not work out the network fee for this swap'
const FILL_FAILED = 'Could not prepare this swap'
const NO_SUBMIT_ERROR = { request: '', message: '' }
const NO_TOKEN = {
  badge: badgeOfAsset({ symbol: '?', type: 'token' }),
  name: 'Select',
  unlisted: false,
}

const detailsOf = (token) =>
  token.key === Swap.COIN ? null : { number_of_decimals: token.decimals }

const currencyRow = (label, token) =>
  token.key === Swap.COIN
    ? { label, value: `Coin · ${token.name}` }
    : { label, value: `Token · ${token.name}`, caption: token.id }

const SwapPage = () => {
  const navigate = useNavigate()
  const { pathname, state } = useLocation()
  const { client, utxos, unusedAddresses } = useContext(MintlayerContext)
  const { hidden } = useHiddenBalances()
  const fillOrder = useFillOrder()
  const { toast, show } = useToast()
  const saved = state ?? {}
  const [pay, setPay] = useState(saved.pay ?? Swap.COIN)
  const [chosenGet, setGet] = useState(saved.get ?? null)
  const [entered, setEntered] = useState(saved.entered ?? '')
  const [pickedId, setPickedId] = useState(saved.picked ?? null)
  const [sort, setSort] = useState(saved.sort ?? 'rate')
  const [side, setSide] = useState(null)
  const [query, setQuery] = useState('')
  const [infoId, setInfoId] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(NO_SUBMIT_ERROR)
  const [more, setMore] = useState({ list: null, count: 0 })
  const { tokens, tokenOf, isTestnet } = useSwapTokens(query)

  const firstListed = tokens.find(
    (token) => !token.unlisted && token.key !== Swap.COIN && token.key !== pay,
  )
  const get = chosenGet ?? firstListed?.key ?? null
  const payToken = tokenOf(pay) ?? tokenOf(Swap.COIN)
  const getToken = get ? tokenOf(get) : null
  const payIsCoin = payToken.key === Swap.COIN
  const coinTicker = tokenOf(Swap.COIN).name
  const pair = getToken ? Swap.pairOf(payToken.key, get, coinTicker) : null
  const { openOrders, loading, failed, retry } = useSwapOrders(pair)

  const amount = Portfolio.decimalOf(entered)
  const views = pair ? Swap.ordersOfPair(openOrders, payToken.key, get) : []
  const { best, chosen } = Swap.chooseOrder(views, amount, pickedId)
  const sorted = Swap.sortOrders(views, amount, sort)
  const list = `${payToken.key}:${get}:${sort}`
  const shownCount = more.list === list ? more.count : Swap.ORDERS_PAGE
  const shown = sorted.slice(0, shownCount)
  const rest = sorted.length - shown.length
  const showMore = () => setMore({ list, count: shownCount + Swap.ORDERS_PAGE })
  const coinUtxos = Send.coinUtxosOf(utxos || [])
  const reserveOrder = views[0]

  const reserve = useFeeQuote({
    enabled: Boolean(
      client && reserveOrder && unusedAddresses?.receive && utxos?.length,
    ),
    request: `${pair}:${reserveOrder?.id}:${utxos?.length}`,
    quote: () =>
      client.buildTransaction({
        type: 'FillOrder',
        params: {
          order_id: reserveOrder.id,
          amount: Swap.smallestFill(reserveOrder, payToken.decimals),
          destination: unusedAddresses.receive,
          order_details: reserveOrder.order,
          ask_token_details: detailsOf(payToken),
          give_token_details: detailsOf(getToken),
        },
        opts: { withUTXO: utxos, forceSpendUtxo: coinUtxos },
      }),
    fallback: FEE_FAILED,
  })
  const fee = reserve.fee === null ? null : Portfolio.decimalOf(reserve.fee)

  const receive =
    chosen && amount.gt(0)
      ? Swap.receiveOf(entered, chosen, payToken.decimals, getToken.decimals)
      : new Decimal(0)
  const request = `${pair}:${amount.toFixed()}:${chosen?.id}`
  const rules = Swap.swapError({
    amount,
    balance: Portfolio.decimalOf(payToken.balance),
    hidden,
    symbol: payToken.name,
    views,
    receive,
    least: chosen ? Swap.smallestFill(chosen, payToken.decimals) : null,
    payIsCoin,
    fee,
  })
  const feeNote =
    reserve.error === BuildError.INSUFFICIENT_BALANCE
      ? `You need ${coinTicker} for the network fee`
      : reserve.error
  const error =
    rules ||
    (amount.isZero() || !chosen ? '' : feeNote) ||
    (submitError.request === request ? submitError.message : '')
  const ready =
    amount.gt(0) &&
    Boolean(chosen) &&
    !error &&
    fee !== null &&
    Boolean(unusedAddresses?.receive) &&
    !submitting

  const worthNote = receive.isZero()
    ? ''
    : (Send.fiatEquivalent(receive, getToken.price) ?? 'No price data')
  const masked = (value) =>
    hidden ? Portfolio.MASK_AMOUNT : Swap.formatAmount(value)
  const balanceNote =
    payToken.balance > 0
      ? `Balance ${masked(payToken.balance)} ${payToken.name}`
      : 'No balance'

  const changeAmount = (text) =>
    setEntered(Send.cleanAmount(text, Swap.inputPlaces(payToken.decimals)))

  const flip = () => {
    setPay(get)
    setGet(payToken.key)
    setEntered('')
    setPickedId(null)
  }

  const max = () => {
    setEntered(
      Swap.maxAmount({
        balance: payToken.balance,
        fee: fee ?? 0,
        payIsCoin,
        views,
        decimals: payToken.decimals,
      }),
    )
    setPickedId(null)
  }

  const openSheet = (which) => {
    setQuery('')
    setSide(which)
  }

  const sheetCurrent = side === 'pay' ? payToken.key : get
  const sheetOther = side === 'pay' ? get : payToken.key

  const pick = (key) => {
    setSide(null)
    if (key === sheetCurrent) return
    if (key === sheetOther) {
      if (get) flip()
      return
    }
    if (side === 'pay') {
      setPay(key)
      setGet(get)
      setEntered('')
    } else {
      setGet(key)
    }
    setPickedId(null)
  }

  const select = (view) => {
    if (!Swap.fits(view, amount)) {
      show(Swap.tooSmallToast(amount, payToken.name))
      return
    }
    setPickedId(view.id)
  }

  const review = async () => {
    setSubmitting(true)
    setSubmitError(NO_SUBMIT_ERROR)
    navigate(pathname, {
      replace: true,
      state: { pay: payToken.key, get, entered, picked: pickedId, sort },
    })
    try {
      await fillOrder({
        order_id: chosen.id,
        amount: amount.toFixed(),
        destination: unusedAddresses.receive,
      })
    } catch (failure) {
      setSubmitError({
        request,
        message: BuildError.messageOf(failure, FILL_FAILED),
      })
    } finally {
      setSubmitting(false)
    }
  }

  const sections = Swap.tokenSections(tokens, query).map((section) => ({
    title: section.title,
    rows: section.tokens.map((token) => ({
      key: token.key,
      badge: token.badge,
      name: token.name,
      unlisted: token.unlisted,
      caption: Swap.tokenCaption(token),
      balance: token.balance > 0 ? masked(token.balance) : null,
      note: token.key === sheetOther ? 'Other side' : null,
      selected: token.key === sheetCurrent,
    })),
  }))

  const info = views.find((view) => view.id === infoId)

  const ordersBody = () => {
    if (loading) return null
    if (failed) {
      return (
        <EmptyNote
          title="Orders did not load"
          text="Check the connection and try again."
          dataTestId="swap-orders-failed"
        >
          <Button
            alternate
            onClickHandle={retry}
            extraStyleClasses={[styles.emptyAction]}
            dataTestId="swap-retry"
          >
            Try again
          </Button>
        </EmptyNote>
      )
    }
    if (views.length === 0) {
      return (
        <EmptyNote
          title="No open orders"
          text={`Nobody is offering ${getToken.name} for ${payToken.name} right now. Try the reverse direction or another token.`}
          dataTestId="swap-no-orders"
        >
          <Button
            alternate
            onClickHandle={flip}
            extraStyleClasses={[styles.emptyAction]}
            dataTestId="swap-flip-empty"
          >
            Flip to {getToken.name} → {payToken.name}
          </Button>
        </EmptyNote>
      )
    }
    return shown.map((view) => {
      const fitsAmount = Swap.fits(view, amount)
      return (
        <OrderCard
          key={view.id}
          rate={Swap.formatRate(view.rate)}
          pay={payToken.name}
          get={getToken.name}
          best={view === best}
          unlisted={getToken.unlisted}
          available={Swap.formatAmount(view.gives)}
          percent={Swap.percentLeft(view)}
          takes={Swap.formatAmount(view.takes)}
          id={Swap.cardId(view.id)}
          selected={view === chosen}
          tooSmall={
            fitsAmount
              ? undefined
              : Swap.tooSmallNote(view, amount, payToken.name)
          }
          onSelect={() => select(view)}
          onInfo={() => setInfoId(view.id)}
        />
      )
    })
  }

  const orderSheet = () => {
    if (!info) return null
    const gives = Swap.formatAmount(info.gives)
    const given = Swap.formatAmount(info.order.initially_given.decimal)
    const usable = Swap.fits(info, amount)
    return (
      <OrderSheet
        onClose={() => setInfoId(null)}
        pay={payToken}
        get={getToken}
        id={Swap.shortId(info.id)}
        rate={Swap.formatRate(info.rate)}
        inverse={`1 ${getToken.name} = ${Swap.formatRate(
          new Decimal(1).dividedBy(info.rate),
        )} ${payToken.name}`}
        percentLeft={Swap.percentLeft(info)}
        left={`${gives} of ${given} ${getToken.name} left`}
        unlisted={payToken.unlisted || getToken.unlisted}
        rows={[
          {
            label: 'Gives',
            value: `${gives} ${getToken.name}`,
            caption: `of ${given} initially`,
          },
          {
            label: 'Asks',
            value: `${Swap.formatAmount(info.takes)} ${payToken.name}`,
          },
          currencyRow('Give currency', getToken),
          currencyRow('Ask currency', payToken),
          {
            label: 'Owner',
            value: info.order.conclude_destination,
            mono: true,
          },
          {
            label: 'Nonce',
            value: `${info.order.nonce} · ${info.order.nonce} ${
              info.order.nonce === 1 ? 'fill' : 'fills'
            }`,
          },
          { label: 'Order ID', value: info.id, mono: true },
        ]}
        raw={JSON.stringify(info.order, null, 2)}
        onCopy={() =>
          navigator.clipboard
            ?.writeText(info.id)
            .then(() => show('Order ID copied'))
            .catch(() => {})
        }
        useLabel={usable ? 'Use this order' : 'Too small'}
        useDisabled={!usable}
        onUse={() => {
          setPickedId(info.id)
          setInfoId(null)
        }}
      />
    )
  }

  return (
    <PageWrapper className={styles.pageWrapper}>
      <div
        className={styles.screen}
        data-testid="swap-page"
      >
        <div className={styles.steps}>
          <SegmentBar
            total={Swap.SWAP_STEPS}
            filled={1}
            label={`Step 1 of ${Swap.SWAP_STEPS}`}
          />
        </div>

        <div className={styles.scroll}>
          <div className={styles.trade}>
            <h1 className={styles.title}>Swap</h1>
            <SwapBox
              label="You pay"
              note={balanceNote}
              onMax={payToken.balance > 0 ? max : undefined}
              maxDisabled={payIsCoin && fee === null}
              value={entered}
              onChange={changeAmount}
              token={payToken}
              onPickToken={() => openSheet('pay')}
              testIdPrefix="swap-pay"
            />
            <button
              type="button"
              className={styles.flip}
              onClick={flip}
              disabled={!getToken}
              aria-label="Flip pair"
              data-testid="swap-flip"
            >
              <Icon
                name="swap_vertical"
                size={18}
                stroke={2}
                color="var(--mo-accent)"
              />
            </button>
            <SwapBox
              label="You receive"
              note={worthNote}
              value={Swap.formatAmount(receive)}
              token={getToken ?? NO_TOKEN}
              onPickToken={() => openSheet('get')}
              testIdPrefix="swap-get"
            />
            <p
              className={styles.rate}
              data-testid="swap-rate"
            >
              <b>
                {loading
                  ? ''
                  : Swap.rateLine({
                      chosen,
                      views,
                      pay: payToken.name,
                      get: getToken?.name,
                    })}
              </b>
              <span>{Swap.rateNote({ chosen, best })}</span>
            </p>
            <p
              className={styles.error}
              role="alert"
              data-testid="swap-error"
            >
              {error}
            </p>
          </div>

          {getToken && (
            <div className={styles.orders}>
              <div className={styles.ordersHead}>
                <div className={styles.ordersTitle}>
                  <Eyebrow>Orders</Eyebrow>
                  <span
                    className={styles.caption}
                    data-testid="swap-orders-caption"
                  >
                    {loading
                      ? 'Looking up orders…'
                      : Swap.ordersCaption({
                          views,
                          amount,
                          pay: payToken.name,
                          get: getToken.name,
                        })}
                  </span>
                </div>
                <div
                  className={
                    views.length > 1
                      ? styles.sort
                      : `${styles.sort} ${styles.hidden}`
                  }
                >
                  <Seg
                    compact
                    value={sort}
                    options={SORTS}
                    onChange={setSort}
                  />
                </div>
              </div>
              <div
                className={styles.list}
                data-testid="swap-orders"
              >
                {ordersBody()}
              </div>
              {rest > 0 && (
                <Button
                  alternate
                  onClickHandle={showMore}
                  extraStyleClasses={[styles.more]}
                  dataTestId="swap-orders-more"
                >
                  Show {Math.min(rest, Swap.ORDERS_PAGE)} more
                </Button>
              )}
            </div>
          )}
        </div>

        <div className={styles.foot}>
          <Button
            onClickHandle={review}
            disabled={!ready}
            extraStyleClasses={[styles.action]}
            dataTestId="swap-review"
          >
            {submitting ? 'Preparing…' : 'Review swap'}
          </Button>
        </div>
      </div>

      <SwapTokenSheet
        open={side !== null}
        title={side === 'pay' ? 'You pay' : 'You receive'}
        query={query}
        onQuery={setQuery}
        sections={sections}
        emptyNote={Swap.noTokensNote(query, isTestnet)}
        onPick={pick}
        onClose={() => setSide(null)}
      />

      {orderSheet()}

      {toast && (
        <Toast
          key={toast.key}
          message={toast.message}
        />
      )}
    </PageWrapper>
  )
}

export default SwapPage
