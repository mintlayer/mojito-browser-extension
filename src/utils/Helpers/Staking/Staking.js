import Decimal from 'decimal.js'

import { BLOCK_TIME_SECONDS } from '../Locks/Locks'
import {
  MASK_AMOUNT,
  MASK_WORTH,
  UNKNOWN_FIGURE,
  decimalOf,
  formatCount,
  formatFiat,
  formatFullDate,
  formatQuantity,
  formatRoughWait,
} from '../Portfolio/Portfolio'
import { shorten } from '../String/String'
import { kindOf } from '../TransactionKind/TransactionKind'

const ATOMS_PER_ML = 10n ** 11n
const BLOCKS_PER_YEAR = 262800
const SUBSIDY_SCHEDULE_ML = [202n, 151n, 113n, 85n]
const RATE_WINDOW_SECONDS = 30 * 24 * 60 * 60
const YEAR_SECONDS = 365n * 24n * 60n * 60n
const FIGURE_PLACES = 2

const DECOMMISSIONED = 'Decommissioned'
const NOT_READY =
  'Insufficient funds for the fee. Please wait for the wallet to sync or add coins to the wallet.'
const CONFIRMATION_WAIT = formatRoughWait(BLOCK_TIME_SECONDS / 60)

const blockSubsidy = (height) => {
  const year = Math.floor((height - 1) / BLOCKS_PER_YEAR)
  return height >= 1 && year < SUBSIDY_SCHEDULE_ML.length
    ? SUBSIDY_SCHEDULE_ML[year] * ATOMS_PER_ML
    : null
}

const toAtoms = (decimal) =>
  BigInt(new Decimal(decimal || 0).times(ATOMS_PER_ML.toString()).toFixed(0))

const atomsOf = (amount) =>
  amount?.atoms != null ? BigInt(amount.atoms) : toAtoms(amount?.decimal)

const toMl = (atoms) =>
  new Decimal(atoms.toString()).dividedBy(ATOMS_PER_ML.toString()).toNumber()

const parseMargin = (text) => {
  const parts = /^(\d{1,3})(?:\.(\d))?%$/.exec(String(text))
  const thousandths = parts
    ? Number(parts[1]) * 10 + Number(parts[2] ?? 0)
    : NaN
  return thousandths <= 1000 ? thousandths : null
}

const poolApyBasisPoints = (pool, subsidy, blocks, window) => {
  const poolBalance = pool.stakerAtoms + pool.delegationsAtoms
  const shared = subsidy - pool.costAtoms
  if (poolBalance === 0n || shared <= 0n) return 0
  const numerator =
    shared *
    BigInt(1000 - pool.marginPerThousand) *
    BigInt(blocks) *
    YEAR_SECONDS *
    10000n
  return Number(numerator / (1000n * poolBalance * BigInt(window)))
}

const delegationFlows = (transactions) => {
  const moves = transactions.flatMap((tx) => {
    const kind = kindOf(tx)
    const id = tx.counterparty ?? tx.destAddress
    if (!tx.date || !id) return []
    if (kind === 'delegated') {
      return [{ at: tx.date, withdrawal: false, id, atoms: toAtoms(tx.value) }]
    }
    if (kind === 'withdrawn') {
      return [
        {
          at: tx.date,
          withdrawal: true,
          id,
          atoms: toAtoms(tx.value) + toAtoms(tx.fee),
        },
      ]
    }
    return []
  })

  moves.sort(
    (a, b) => a.at - b.at || Number(b.withdrawal) - Number(a.withdrawal),
  )

  const delegated = new Map()
  moves.forEach(({ withdrawal, id, atoms }) => {
    const before = delegated.get(id)
    if (!withdrawal) {
      delegated.set(id, (before ?? 0n) + atoms)
    } else if (before !== undefined) {
      delegated.set(id, before > atoms ? before - atoms : 0n)
    }
  })
  return delegated
}

const termsOf = (delegation, subsidy) => {
  const pool = delegation.pool ?? {}
  const marginPerThousand = parseMargin(pool.margin_ratio_per_thousand)
  const blocks = delegation.pool_block_count
  const terms = {
    stakerAtoms: atomsOf(pool.staker_balance),
    delegationsAtoms: atomsOf(pool.delegations_balance),
    costAtoms: atomsOf(pool.cost_per_block),
    marginPerThousand,
  }
  const rated =
    subsidy !== null && marginPerThousand !== null && Number.isInteger(blocks)
  return {
    marginPerThousand,
    costAtoms: terms.costAtoms,
    decommissioned: Boolean(delegation.decommissioned),
    apyBasisPoints: delegation.decommissioned
      ? 0
      : rated
        ? poolApyBasisPoints(terms, subsidy, blocks, RATE_WINDOW_SECONDS)
        : null,
  }
}

const stakedOf = (delegation, flows, subsidy) => {
  const balance = atomsOf(delegation.balance)
  const put = flows.get(delegation.delegation_id) ?? balance
  const delegated = put < balance ? put : balance
  return {
    delegationId: delegation.delegation_id,
    poolId: delegation.pool_id,
    balance,
    delegated,
    rewards:
      !flows.has(delegation.delegation_id) && balance !== 0n
        ? null
        : balance - delegated,
    since: delegation.creation_time ? delegation.creation_time * 1000 : null,
    status: balance === 0n ? 'ready' : 'active',
    pool: termsOf(delegation, subsidy),
  }
}

const averageApy = (staked) => {
  const rated = staked.filter((one) => one.pool.apyBasisPoints !== null)
  if (rated.length === 0) return null
  const weight = rated.reduce((sum, one) => sum + one.delegated, 0n)
  if (weight === 0n) return rated[0].pool.apyBasisPoints
  const weighted = rated.reduce(
    (sum, one) => sum + one.delegated * BigInt(one.pool.apyBasisPoints),
    0n,
  )
  return Number(weighted / weight)
}

const stakingFigure = (atoms) =>
  formatQuantity(toMl(atoms), FIGURE_PLACES, '')
    .trim()
    .replace(/\.?0+$/, '')

const formatRate = (basisPoints) => {
  if (basisPoints === null) return UNKNOWN_FIGURE
  const tenths = Math.round(basisPoints / 10)
  return `${Math.floor(tenths / 10)}.${tenths % 10}%`
}

const formatMargin = (perThousand) => {
  if (perThousand === null) return UNKNOWN_FIGURE
  const tenths = perThousand % 10
  return `${Math.floor(perThousand / 10)}${tenths === 0 ? '' : `.${tenths}`}%`
}

const shortenId = (id, head = 14, tail = 6) => shorten(id, head, tail)

const poolInitials = (poolId) =>
  poolId
    .slice(poolId.indexOf('1') + 1)
    .slice(0, 2)
    .toUpperCase()

const lockPeriod = (blocks) =>
  `${formatCount(blocks)} blocks (${formatRoughWait((blocks * BLOCK_TIME_SECONDS) / 60)})`

const isCreating = (delegation) => delegation.type === 'Unconfirmed'

const stakingView = (
  delegations,
  { transactions = [], tipHeight, price, hidden, maturityBlocks },
) => {
  const subsidy = tipHeight ? blockSubsidy(tipHeight) : null
  const flows = delegationFlows(transactions)
  const staked = delegations
    .filter((delegation) => !isCreating(delegation) && delegation.delegation_id)
    .map((delegation) => stakedOf(delegation, flows, subsidy))
    .sort((a, b) =>
      a.delegated === b.delegated ? 0 : a.delegated > b.delegated ? -1 : 1,
    )
  const waiting = delegations.filter(
    (delegation) =>
      isCreating(delegation) &&
      delegation.poolId &&
      !staked.some((one) => one.poolId === delegation.poolId),
  )
  const totalDelegated = staked.reduce((sum, one) => sum + one.delegated, 0n)
  const totalRewards = staked.some((one) => one.rewards === null)
    ? null
    : staked.reduce((sum, one) => sum + one.rewards, 0n)

  const amount = (atoms) =>
    hidden ? MASK_AMOUNT : `${stakingFigure(atoms)} ML`
  const reward = (atoms) =>
    hidden ? MASK_WORTH : `+${stakingFigure(atoms)} ML`
  const lock = maturityBlocks ? lockPeriod(maturityBlocks) : null
  const empty = staked.length === 0 && waiting.length === 0

  const card = (one) => ({
    key: one.delegationId,
    status: one.status,
    hidden,
    initials: poolInitials(one.poolId),
    title: shortenId(one.poolId, 10, 4),
    subtitle: shortenId(one.delegationId),
    amount: amount(one.delegated),
    rewards:
      one.status === 'ready' || one.rewards === null
        ? null
        : reward(one.rewards),
    apy: `APY ${formatRate(one.pool.apyBasisPoints)}`,
    margin: `Margin ${formatMargin(one.pool.marginPerThousand)}`,
    decommissioned: one.pool.decommissioned,
  })

  const sheet = (delegationId) => {
    const one = staked.find((each) => each.delegationId === delegationId)
    if (!one) return null
    return {
      initials: poolInitials(one.poolId),
      title: shortenId(one.poolId),
      poolId: one.poolId,
      rows: [
        { label: 'Delegated', value: amount(one.delegated) },
        {
          label: 'Rewards earned',
          value: one.rewards === null ? UNKNOWN_FIGURE : reward(one.rewards),
          accent: one.rewards !== null,
        },
        { label: 'Pool APY', value: formatRate(one.pool.apyBasisPoints) },
        {
          label: 'Margin · cost',
          value: `${formatMargin(one.pool.marginPerThousand)} · ${stakingFigure(one.pool.costAtoms)} ML / block`,
        },
        { label: 'Delegation ID', value: one.delegationId, mono: true },
        {
          label: 'Since',
          value:
            one.since === null ? UNKNOWN_FIGURE : formatFullDate(one.since),
        },
      ],
      decommissioned: one.pool.decommissioned,
    }
  }

  const lockText = lock ? ` Withdrawn coins are locked for ${lock}` : ''

  return {
    empty,
    delegated: hidden ? MASK_AMOUNT : stakingFigure(totalDelegated),
    worth:
      price == null
        ? null
        : hidden
          ? MASK_WORTH
          : `≈ ${formatFiat(toMl(totalDelegated) * price)}`,
    rewards: totalRewards === null ? UNKNOWN_FIGURE : reward(totalRewards),
    averageApy: formatRate(averageApy(staked)),
    count: staked.length + waiting.length,
    cards: staked.map(card),
    creating: waiting.map((delegation) => ({
      key: delegation.txid ?? delegation.poolId,
      initials: poolInitials(delegation.poolId),
      title: shortenId(delegation.poolId, 10, 4),
      note: `Waiting for block confirmation (${CONFIRMATION_WAIT}). You can add stake once it’s confirmed.`,
    })),
    note: empty
      ? `Rewards are added to your delegation automatically.${lockText}${lock ? '.' : ''}`
      : `Rewards compound into your delegation each block.${lockText}${lock ? ', and show in Locked coins until then.' : ''}`,
    sheet,
  }
}

const readinessOf = ({
  utxos,
  balance,
  unusedAddresses,
  fetchingBalances,
  fetchingUtxos,
}) => ({
  ready: Boolean(
    utxos.length > 0 &&
    balance > 0 &&
    unusedAddresses.change &&
    unusedAddresses.receive,
  ),
  syncing: fetchingBalances || fetchingUtxos,
})

const checkWithdrawal = ({ amount, balance }) => {
  const value = decimalOf(amount)
  if (value.lte(0)) return { valid: false, message: null }
  return value.gt(decimalOf(balance))
    ? { valid: false, message: 'Not enough ML in this delegation' }
    : { valid: true, message: null }
}

const withdrawalLock = (maturityBlocks) =>
  maturityBlocks
    ? `Withdrawn ML stays locked for ${lockPeriod(maturityBlocks)} before you can spend it.`
    : 'Withdrawn ML stays locked for a while before you can spend it.'

const poolPill = (poolId) =>
  poolId
    ? { initials: poolInitials(poolId), label: shortenId(poolId, 10, 4) }
    : null

export {
  DECOMMISSIONED,
  NOT_READY,
  RATE_WINDOW_SECONDS,
  blockSubsidy,
  checkWithdrawal,
  delegationFlows,
  formatMargin,
  formatRate,
  parseMargin,
  poolApyBasisPoints,
  poolInitials,
  poolPill,
  readinessOf,
  shortenId,
  stakingView,
  withdrawalLock,
}
