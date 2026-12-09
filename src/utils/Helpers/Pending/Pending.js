import Decimal from 'decimal.js'

import { LocalStorageService } from '@Storage'
import { PENDING_TRANSACTIONS_NAME } from '../../Constants/AppInfo/AppInfoCore'
import { isKind, readKind } from '../TransactionKind/TransactionKind'
import {
  COIN_DECIMALS,
  TOKEN_DECIMALS_LIMIT,
  atomsToDecimalString,
  computeCoinFeeAtoms,
  ownAddressList,
  resolveAssetDecimals,
  signerOutputDestination,
  signerUtxoOwnerAddress,
} from '../ML/TransactionAmounts'

const COIN = 'ml'

const PENDING_EXPIRES_MS = 60 * 60 * 1000

const RETURNING_OUTPUTS = new Set(['Transfer', 'LockThenTransfer'])

const WITHDRAWAL_WAITING =
  'A withdrawal from this delegation is still on its way: wait for its block'
const DELEGATION_WAITING = 'Your delegation to this pool is still confirming'

const comesIn = (kind) => kind === 'withdrawn' || kind === 'received'

const isAtoms = (value) => typeof value === 'string' && /^\d+$/.test(value)

const isAmount = (amount) =>
  typeof amount?.asset === 'string' &&
  isAtoms(amount.atoms) &&
  Number.isInteger(amount.decimals) &&
  amount.decimals >= 0 &&
  amount.decimals <= TOKEN_DECIMALS_LIMIT

const isNote = (note) =>
  typeof note?.accountId === 'string' &&
  typeof note.network === 'string' &&
  typeof note.txid === 'string' &&
  Number.isFinite(note.at) &&
  isKind(note.kind) &&
  (typeof note.to === 'string' || note.to === null) &&
  isAmount(note) &&
  isAtoms(note.fee) &&
  Array.isArray(note.spent) &&
  (note.more === undefined ||
    (Array.isArray(note.more) && note.more.every(isAmount)))

const stored = () => {
  const notes = LocalStorageService.getItem(PENDING_TRANSACTIONS_NAME)
  return Array.isArray(notes) ? notes : []
}

const fresh = (note, now) => now - note.at < PENDING_EXPIRES_MS

const readPending = (accountId, network, now = Date.now()) =>
  stored().filter(
    (note) =>
      isNote(note) &&
      note.accountId === String(accountId) &&
      note.network === network &&
      fresh(note, now),
  )

const addPending = (note) =>
  LocalStorageService.setItem(PENDING_TRANSACTIONS_NAME, [
    ...stored().filter((noted) => isNote(noted) && noted.txid !== note.txid),
    note,
  ])

const forgetPending = (txids, now = Date.now()) => {
  const notes = stored()
  const kept = notes.filter(
    (note) => isNote(note) && !txids.includes(note.txid) && fresh(note, now),
  )
  if (kept.length === notes.length) return
  LocalStorageService.setItem(PENDING_TRANSACTIONS_NAME, kept)
}

const atomsOf = (raw) => (isAtoms(raw) ? BigInt(raw) : null)

const valueOf = (holder) => {
  const atoms = atomsOf(holder.value?.amount?.atoms)
  return atoms === null ? null : { asset: holder.value.token_id || COIN, atoms }
}

const add = (totals, { asset, atoms }) =>
  totals.set(asset, (totals.get(asset) ?? 0n) + atoms)

const held = (totals) => {
  const entries = [...totals].filter(([, atoms]) => atoms > 0n)
  return [
    ...entries.filter(([asset]) => asset === COIN),
    ...entries.filter(([asset]) => asset !== COIN),
  ]
}

const feeOf = (inputs, outputs, declared, fromCoin) => {
  const computed = computeCoinFeeAtoms(inputs, outputs)
  if (computed === undefined) {
    const atoms = atomsOf(declared) ?? 0n
    return atoms < fromCoin ? atoms : fromCoin
  }
  return computed > 0n ? computed : 0n
}

const noteOf = (transaction, ownAddresses, tokenDecimalsById) => {
  const { inputs, outputs } = transaction
  const own = ownAddressList(ownAddresses)
  const spent = []
  const fromBalance = new Map()
  const back = new Map()
  let spendsOwn = false

  inputs.forEach((item) => {
    if (item?.input?.input_type !== 'UTXO') return
    spent.push({ source_id: item.input.source_id, index: item.input.index })
    if (item.utxo?.type === 'Htlc') return
    if (!signerUtxoOwnerAddress(item.utxo, ownAddresses)) return
    spendsOwn = true
    const value = valueOf(item.utxo)
    if (value) add(fromBalance, value)
  })

  outputs.forEach((output) => {
    if (!RETURNING_OUTPUTS.has(output?.type)) return
    if (!own.includes(signerOutputDestination(output))) return
    const value = valueOf(output)
    if (value) add(back, value)
  })

  const fee = feeOf(
    inputs,
    outputs,
    transaction.fee?.atoms,
    fromBalance.get(COIN) ?? 0n,
  )
  const moved = new Map(
    [...fromBalance].map(([asset, atoms]) => [
      asset,
      atoms - (back.get(asset) ?? 0n) - (asset === COIN ? fee : 0n),
    ]),
  )
  const { kind, counterparty } = readKind(
    transaction,
    own,
    spendsOwn ? 'out' : 'in',
  )
  const chosen =
    kind === 'withdrawn'
      ? [[COIN, back.get(COIN) ?? 0n]]
      : kind === 'received'
        ? held(back)
        : held(moved)
  const [
    first = { asset: COIN, atoms: '0', decimals: COIN_DECIMALS },
    ...more
  ] = chosen.map(([asset, atoms]) => ({
    asset,
    atoms: atoms.toString(),
    decimals:
      asset === COIN
        ? COIN_DECIMALS
        : (resolveAssetDecimals(asset, tokenDecimalsById) ?? 0),
  }))

  return {
    kind,
    to: counterparty,
    ...first,
    ...(more.length > 0 ? { more } : {}),
    fee: fee.toString(),
    spent,
  }
}

const notePending = ({
  accountId,
  network,
  txid,
  transaction,
  ownAddresses,
  tokenDecimalsById,
  now = Date.now(),
}) => {
  try {
    addPending({
      accountId: String(accountId),
      network,
      txid,
      at: now,
      ...noteOf(transaction, ownAddresses, tokenDecimalsById),
    })
  } catch (error) {
    console.error('Failed to note the transaction on its way:', error)
  }
}

const leavingOf = (notes) => {
  const leaving = new Map()
  notes
    .filter((note) => !comesIn(note.kind))
    .forEach((note) => {
      add(leaving, { asset: COIN, atoms: BigInt(note.fee) })
      const amounts = [note, ...(note.more ?? [])]
      amounts.forEach(({ asset, atoms }) =>
        add(leaving, { asset, atoms: BigInt(atoms) }),
      )
    })
  return leaving
}

const lessAtoms = (atoms, taken = 0n) => (atoms > taken ? atoms - taken : 0n)

const lessUnits = (units, taken, decimals) => {
  if (!taken) return units
  const left = new Decimal(units).minus(
    new Decimal(taken.toString()).dividedBy(new Decimal(10).pow(decimals)),
  )
  return left.isNegative() ? new Decimal(0) : left
}

const sameOutpoint = (a, b) =>
  a.source_id === b.source_id && a.index === b.index

const unspentBy = (notes) => {
  const spent = notes.flatMap((note) => note.spent)
  return (item) =>
    !spent.some((outpoint) => sameOutpoint(outpoint, item.outpoint))
}

const pendingRows = (notes) =>
  [...notes]
    .sort((a, b) => b.at - a.at)
    .map((note) => ({
      direction: comesIn(note.kind) ? 'in' : 'out',
      kind: note.kind,
      counterparty: note.to,
      destAddress: note.to,
      value: atomsToDecimalString(BigInt(note.atoms), note.decimals),
      token_id: note.asset === COIN ? undefined : note.asset,
      confirmations: 0,
      date: '',
      at: note.at,
      txid: note.txid,
      fee: atomsToDecimalString(BigInt(note.fee), COIN_DECIMALS),
      isConfirmed: false,
      type: 'Unconfirmed',
    }))

const pendingDelegations = (notes) =>
  notes
    .filter((note) => note.kind === 'delegation-created')
    .map((note) => ({
      type: 'Unconfirmed',
      poolId: note.to,
      txid: note.txid,
    }))

const withdrawalWaiting = (notes, delegationId) =>
  notes.some((note) => note.kind === 'withdrawn' && note.to === delegationId)

const delegationWaiting = (notes, poolId) =>
  notes.some((note) => note.kind === 'delegation-created' && note.to === poolId)

export {
  COIN,
  DELEGATION_WAITING,
  PENDING_EXPIRES_MS,
  WITHDRAWAL_WAITING,
  addPending,
  comesIn,
  delegationWaiting,
  forgetPending,
  leavingOf,
  lessAtoms,
  lessUnits,
  notePending,
  noteOf,
  pendingDelegations,
  pendingRows,
  readPending,
  unspentBy,
  withdrawalWaiting,
}
