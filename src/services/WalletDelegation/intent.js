import { bech32VerifyChecksum } from '../../utils/Helpers/ML/bech32'
import { getBoundWalletDelegationChain } from './network'
const MAX_ATOMS = (1n << 128n) - 1n
const ATOMS_PER_ML = 100000000000n
const HEX_ID = /^[a-f0-9]{64}$/

const wireAtoms = (value) => {
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]{0,38})$/.test(value)) {
    return null
  }
  const atoms = BigInt(value)
  return atoms <= MAX_ATOMS ? atoms : null
}

export { wireAtoms as readDelegationAtoms }

const isChainId = (value, hrp) =>
  typeof value === 'string' &&
  /^[a-z0-9]{64}$/.test(value) &&
  bech32VerifyChecksum(value, [hrp])

const exactFields = (value, fields) =>
  value !== null &&
  typeof value === 'object' &&
  Object.getPrototypeOf(value) === Object.prototype &&
  Object.keys(value).length === fields.length &&
  fields.every((key) => Object.hasOwn(value, key))

const invalidIntent = (message, code = 'INVALID_DELEGATION_INTENT') =>
  Object.assign(new Error(message), { code })

/** The web page supplies intent only. All transaction decisions belong to Mojito. */
export function parseDelegationIntent(value) {
  if (!exactFields(value, ['poolId', 'amountAtoms', 'network'])) {
    throw invalidIntent('Invalid delegation intent')
  }
  const { poolId, amountAtoms, network } = value
  if (!exactFields(network, ['kind', 'genesisId'])) {
    throw invalidIntent('Invalid delegation network')
  }
  const chain = getBoundWalletDelegationChain(network)
  if (!chain) {
    throw invalidIntent(
      'Invalid delegation network: genesis mismatch',
      'NETWORK_MISMATCH',
    )
  }
  if (!isChainId(poolId, chain.poolPrefix))
    throw invalidIntent('Invalid delegation pool')
  const atoms = wireAtoms(amountAtoms)
  if (atoms === null || atoms === 0n)
    throw invalidIntent('Invalid delegation amount')
  return {
    poolId,
    amountAtoms,
    network: { kind: network.kind, genesisId: chain.genesisId },
  }
}

/** An unpublished wallet network is not authority to use a stale grant. */
export function requireDelegationNetwork(intent, grantNetwork, walletNetwork) {
  if (
    !getBoundWalletDelegationChain(intent?.network) ||
    intent.network.kind !== grantNetwork ||
    intent.network.kind !== walletNetwork
  ) {
    throw new Error('Delegation network does not match the connected wallet')
  }
}

export function formatMlAtoms(value) {
  const atoms = wireAtoms(value)
  if (atoms === null) throw new Error('Invalid Mintlayer amount')
  const whole = atoms / ATOMS_PER_ML
  const fraction = (atoms % ATOMS_PER_ML)
    .toString()
    .padStart(11, '0')
    .replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole.toString()
}

const invalidBuild = () => new Error('Invalid wallet-built delegation')

const outpointKey = (entry) => {
  if (
    !['Transaction', 'BlockReward'].includes(entry?.source_type) ||
    typeof entry.source_id !== 'string' ||
    !HEX_ID.test(entry.source_id) ||
    !Number.isInteger(entry.index) ||
    entry.index < 0 ||
    entry.index > 0xffffffff
  ) {
    throw invalidBuild()
  }
  return `${entry.source_type}:${entry.source_id}:${entry.index}`
}

const coinAtoms = (value) => {
  const atoms = wireAtoms(value?.amount?.atoms)
  if (value?.type !== 'Coin' || atoms === null || atoms === 0n)
    throw invalidBuild()
  return atoms
}

const verifiedStakeInputs = (inputs, spendable) => {
  const owned = new Map()
  for (const { outpoint, utxo } of spendable) {
    if (utxo?.value?.type !== 'Coin') continue
    const key = outpointKey(outpoint)
    if (owned.has(key)) throw invalidBuild()
    owned.set(key, coinAtoms(utxo.value))
  }
  let total = 0n
  for (const entry of inputs) {
    if (entry?.input?.input_type !== 'UTXO') throw invalidBuild()
    const key = outpointKey(entry.input)
    const atoms = coinAtoms(entry.utxo?.value)
    if (owned.get(key) !== atoms) throw invalidBuild()
    owned.delete(key) // the same outpoint cannot fund the transfer twice
    total += atoms
  }
  return total
}

const verifiedStakeOutputs = (outputs, delegationId, amount, privateChange) => {
  const changeAddresses = new Set(privateChange)
  let stake = null
  let change = 0n
  for (const output of outputs) {
    if (output?.type === 'DelegateStaking') {
      if (
        stake !== null ||
        output.delegation_id !== delegationId ||
        wireAtoms(output.amount?.atoms) !== amount
      )
        throw invalidBuild()
      stake = output
    } else {
      if (
        output?.type !== 'Transfer' ||
        typeof output.destination !== 'string' ||
        !changeAddresses.has(output.destination)
      ) {
        throw invalidBuild()
      }
      change += coinAtoms(output.value)
    }
  }
  if (!stake) throw invalidBuild()
  return change
}

/**
 * Examine the wallet builder's JSON before showing the approval. `spendable`,
 * `delegationId`, and `privateChange` must come from the same wallet account
 * and network, not from the dApp. This does not sign or authorize a broadcast.
 */
export function validateWalletStake(
  transaction,
  { intent, delegationId, privateChange, spendable },
) {
  const { amountAtoms, network } = parseDelegationIntent(intent)
  const chain = getBoundWalletDelegationChain(network)
  const amount = wireAtoms(amountAtoms)
  const fee = wireAtoms(transaction?.fee?.atoms)
  if (
    !isChainId(delegationId, chain.delegationPrefix) ||
    fee === null ||
    fee === 0n ||
    !Array.isArray(transaction?.inputs) ||
    !Array.isArray(transaction?.outputs) ||
    !Array.isArray(privateChange) ||
    !Array.isArray(spendable)
  )
    throw invalidBuild()

  const total = verifiedStakeInputs(transaction.inputs, spendable)
  const change = verifiedStakeOutputs(
    transaction.outputs,
    delegationId,
    amount,
    privateChange,
  )
  if (total !== amount + fee + change) throw invalidBuild()
  return { amountAtoms, feeAtoms: fee.toString() }
}
