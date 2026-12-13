import { bech32VerifyChecksum } from '../../utils/Helpers/ML/bech32'
import {
  formatMlAtoms,
  parseDelegationIntent,
  readDelegationAtoms,
} from './intent'
import { getBoundWalletDelegationChain } from './network'

const MAX_INPUTS = 128
const MAX_FEE_PASSES = 16
const HEX_ID = /^[a-f0-9]{64}$/
const isOwnedPkh = (value, prefix) =>
  typeof value === 'string' &&
  /^[a-z0-9]+$/.test(value) &&
  bech32VerifyChecksum(value, [prefix])
const invalidFunding = () => new Error('Invalid confirmed funding input')
const insufficient = () =>
  Object.assign(
    new Error('Insufficient confirmed funding for atomic delegation and fee'),
    { code: 'DELEGATION_INSUFFICIENT_FUNDS' },
  )
const wireAmount = (atoms) => ({
  atoms: atoms.toString(),
  decimal: formatMlAtoms(atoms.toString()),
})

const merge = (parts) => {
  const bytes = new Uint8Array(
    parts.reduce((sum, part) => sum + part.length, 0),
  )
  let offset = 0
  for (const part of parts) {
    bytes.set(part, offset)
    offset += part.length
  }
  return bytes
}

const privateDestination = (wallet, prefix) => {
  const { receiving, change } = wallet
  if (
    !Array.isArray(receiving) ||
    !Array.isArray(change) ||
    !isOwnedPkh(receiving[0], prefix) ||
    !isOwnedPkh(change[0], prefix) ||
    receiving.includes(change[0])
  ) {
    throw new Error('Invalid private delegation addresses')
  }
  return {
    owner: receiving[0],
    change: change[0],
    ours: new Set([...receiving, ...change]),
  }
}

const fixedFunding = (selected, ours, prefix) => {
  if (
    !Array.isArray(selected) ||
    selected.length === 0 ||
    selected.length > MAX_INPUTS
  )
    throw invalidFunding()
  const seen = new Set()
  let total = 0n
  const inputs = Array.from(selected, (entry) => {
    const outpoint = entry?.outpoint
    const utxo = entry?.utxo
    const atoms = readDelegationAtoms(utxo?.value?.amount?.atoms)
    if (
      outpoint?.source_type !== 'Transaction' ||
      typeof outpoint.source_id !== 'string' ||
      !HEX_ID.test(outpoint.source_id) ||
      !Number.isInteger(outpoint.index) ||
      outpoint.index < 0 ||
      outpoint.index > 0xffffffff ||
      utxo?.type !== 'Transfer' ||
      utxo.value?.type !== 'Coin' ||
      atoms === null ||
      atoms === 0n ||
      !ours.has(utxo.destination) ||
      !isOwnedPkh(utxo.destination, prefix)
    )
      throw invalidFunding()
    const key = `${outpoint.source_id}:${outpoint.index}`
    if (seen.has(key)) throw invalidFunding()
    seen.add(key)
    total += atoms
    return {
      input: {
        input_type: 'UTXO',
        source_type: 'Transaction',
        source_id: outpoint.source_id,
        index: outpoint.index,
      },
      utxo: {
        type: 'Transfer',
        destination: utxo.destination,
        value: { type: 'Coin', amount: wireAmount(atoms) },
      },
    }
  })
  return { inputs, total }
}

const estimatedFee = (codec, feeRate, funding, outputs) => {
  const size = codec.size(funding.bytes, funding.destinations, merge(outputs))
  if (!Number.isSafeInteger(size) || size <= 0)
    throw new Error('Invalid wallet delegation fee estimate')
  return (feeRate * BigInt(size) + 999n) / 1000n
}

const finalizeFee = (codec, funding, targets, feeRate) => {
  let fee = estimatedFee(codec, feeRate, funding, targets.bytes)
  for (let pass = 0; pass < MAX_FEE_PASSES; pass++) {
    const change = funding.total - targets.amount - fee
    if (change < 0n) throw insufficient()
    const outputs = [...targets.outputs]
    const bytes = [...targets.bytes]
    if (change > 0n) {
      outputs.push({
        type: 'Transfer',
        destination: targets.change,
        value: { type: 'Coin', amount: wireAmount(change) },
      })
      bytes.push(codec.change(change, targets.change))
    }
    const minimum = estimatedFee(codec, feeRate, funding, bytes)
    if (fee >= minimum) return { fee, outputs, bytes }
    fee = minimum // never reselect inputs or accept an underfunded fee pass
  }
  throw new Error('Wallet delegation fee did not converge')
}

/**
 * Unsigned atomic plan, using ordered inputs selected and confirmed by the
 * wallet. An existing ID must already be verified for this account and pool.
 * Freeze inputs before deriving a new ID; never reselect here.
 */
export function buildAtomicDelegation(
  { intent, wallet, confirmedInputs, feeRateAtomsPerKb, existingDelegationId },
  codec,
) {
  const { poolId, amountAtoms, network } = parseDelegationIntent(intent)
  const chain = getBoundWalletDelegationChain(network)
  if (getBoundWalletDelegationChain(codec?.network) !== chain) {
    throw new Error('Invalid wallet delegation codec network')
  }
  const amount = readDelegationAtoms(amountAtoms)
  const rate = readDelegationAtoms(feeRateAtomsPerKb)
  if (rate === null || rate === 0n)
    throw new Error('Invalid wallet delegation fee rate')
  const { owner, change, ours } = privateDestination(wallet, chain.pkhPrefix)
  const { inputs, total } = fixedFunding(confirmedInputs, ours, chain.pkhPrefix)
  const encodedInputs = inputs.map(({ input }) => codec.input(input))
  const funding = {
    bytes: merge(encodedInputs),
    destinations: inputs.map(({ utxo }) => utxo.destination),
    total,
  }
  const firstDelegation = existingDelegationId === undefined
  const delegationId = firstDelegation
    ? codec.delegationId(funding.bytes)
    : existingDelegationId
  if (
    typeof delegationId !== 'string' ||
    !/^[a-z0-9]{64}$/.test(delegationId) ||
    !bech32VerifyChecksum(delegationId, [chain.delegationPrefix])
  ) {
    throw new Error('Invalid wallet-derived delegation ID')
  }
  const targets = {
    amount,
    change,
    outputs: [],
    bytes: [],
  }
  if (firstDelegation) {
    targets.outputs.push({
      type: 'CreateDelegationId',
      pool_id: poolId,
      destination: owner,
    })
    targets.bytes.push(codec.create(poolId, owner))
  }
  targets.outputs.push({
    type: 'DelegateStaking',
    delegation_id: delegationId,
    amount: wireAmount(amount),
  })
  targets.bytes.push(codec.stake(amount, delegationId))
  const built = finalizeFee(codec, funding, targets, rate)
  const unsigned = codec.transaction(funding.bytes, merge(built.bytes))
  const id = codec.txid(unsigned)
  if (typeof id !== 'string' || !HEX_ID.test(id))
    throw new Error('Invalid unsigned delegation transaction ID')
  const unsignedHex = Array.from(unsigned, (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
  return {
    delegationId,
    tx: {
      JSONRepresentation: {
        id,
        inputs,
        outputs: built.outputs,
        fee: wireAmount(built.fee),
      },
      BINRepresentation: { inputs: encodedInputs, outputs: built.bytes },
      HEXRepresentation_unsigned: unsignedHex,
      transaction_id: id,
    },
  }
}
