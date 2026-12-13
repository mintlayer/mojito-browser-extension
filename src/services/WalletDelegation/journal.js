import { bech32VerifyChecksum } from '../../utils/Helpers/ML/bech32'
import { parseDelegationIntent, readDelegationAtoms } from './intent'
import { rejectedDelegation, unavailableDelegation } from './outcomes'
import { getBoundWalletDelegationChain } from './network'

const isTxid = (value) =>
  typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
const isApprovalId = (value) =>
  typeof value === 'string' && /^[0-9a-f]{32}$/.test(value)
const isDelegationId = (value, network) => {
  const chain = getBoundWalletDelegationChain(network)
  return Boolean(
    chain &&
    typeof value === 'string' &&
    /^[a-z0-9]{64}$/.test(value) &&
    bech32VerifyChecksum(value, [chain.delegationPrefix]),
  )
}
const invalid = () => new Error('Invalid delegation transition')
const without = (record, key) => {
  const copy = { ...record }
  delete copy[key]
  return copy
}

/** Inputs here are wallet-owned observations, not provider request fields. */
export function createDelegationJournal({
  intent,
  wallet,
  existingDelegationId,
}) {
  const validatedIntent = parseDelegationIntent(intent)
  if (
    typeof wallet?.accountId !== 'string' ||
    !wallet.accountId ||
    typeof wallet.origin !== 'string' ||
    !wallet.origin ||
    (existingDelegationId !== undefined &&
      !isDelegationId(existingDelegationId, validatedIntent.network))
  ) {
    throw invalid()
  }
  return {
    intent: validatedIntent,
    wallet: { accountId: wallet.accountId, origin: wallet.origin },
    mode:
      existingDelegationId === undefined
        ? 'atomic_create_stake'
        : 'stake_existing',
    step: 'needs_review',
    ...(existingDelegationId === undefined
      ? {}
      : { delegationId: existingDelegationId }),
  }
}

/** Origin and amount deliberately do not partition the in-flight pool guard. */
export const delegationJournalKey = ({ intent, wallet }) =>
  JSON.stringify([wallet.accountId, intent.network.genesisId, intent.poolId])
const matches = (reference, event) =>
  reference &&
  reference.txid === event.txid &&
  reference.approvalId === event.approvalId

const review = (record, event) => {
  const { mode, txid, approvalId, feeAtoms, delegationId } = event
  const fee = readDelegationAtoms(feeAtoms)
  if (
    record.step !== 'needs_review' ||
    mode !== record.mode ||
    !isTxid(txid) ||
    !isApprovalId(approvalId) ||
    fee === null ||
    fee === 0n ||
    !isDelegationId(delegationId, record.intent.network) ||
    (mode === 'stake_existing' && delegationId !== record.delegationId)
  )
    throw invalid()
  return {
    ...record,
    step: 'review',
    prepared: { mode, txid, approvalId, feeAtoms, delegationId },
  }
}

const approve = (record, event) => {
  if (record.step !== 'review' || !matches(record.prepared, event))
    throw invalid()
  // Persist before relay. On interruption this is “may have reached node”,
  // never permission to send again or to split an atomic plan into two sends.
  const { prepared, ...rest } = record
  return { ...rest, step: 'sending', attempt: prepared }
}

const accepted = (record, event) => {
  if (record.step !== 'sending' || !matches(record.attempt, event))
    throw invalid()
  return { ...record, step: 'submitted' }
}

const uncertain = (record, event) => {
  if (record.step !== 'sending' || !matches(record.attempt, event))
    throw invalid()
  return { ...record, step: 'unknown' }
}

const notDispatched = (record, event) => {
  if (record.step !== 'sending' || !matches(record.attempt, event))
    throw invalid()
  unavailableDelegation(event.code)
  return {
    ...without(record, 'attempt'),
    step: 'not_dispatched',
    code: event.code,
  }
}

const reject = (record) => {
  if (record.step === 'sending') return { ...record, step: 'unknown' }
  if (record.step !== 'needs_review' && record.step !== 'review')
    throw invalid()
  return { ...without(record, 'prepared'), step: 'rejected' }
}

const HANDLERS = new Map([
  ['review', review],
  ['approve', approve],
  ['accepted', accepted],
  ['uncertain', uncertain],
  ['not_dispatched', notDispatched],
  ['reject', reject],
])

/** Consume trusted wallet events. The worker owns persistence and serialization. */
export function advanceDelegation(record, event) {
  const handler = HANDLERS.get(event?.type)
  if (!handler) throw invalid()
  return handler(record, event)
}

export function recoverDelegation(record) {
  if (record.step === 'sending') return { ...record, step: 'unknown' }
  if (record.step === 'review')
    return { ...without(record, 'prepared'), step: 'needs_review' }
  return record
}

/** Narrow atomic/deposit receipt. No plan, fee, private data or creation-only result. */
export function delegationReceipt(record) {
  const network = { ...record.intent.network }
  switch (record.step) {
    case 'rejected':
      return rejectedDelegation()
    case 'not_dispatched':
      return unavailableDelegation(record.code)
    case 'sending':
    case 'unknown':
      return {
        status: 'unknown',
        phase: 'stake',
        network,
        txid: record.attempt.txid,
        next: 'wallet',
      }
    case 'submitted':
      return {
        status: 'submitted',
        phase: 'stake',
        network,
        txid: record.attempt.txid,
      }
    default:
      return null
  }
}
