import { bech32VerifyChecksum } from '../../utils/Helpers/ML/bech32'
import {
  parseDelegationIntent,
  readDelegationAtoms,
  requireDelegationNetwork,
} from './intent'
import {
  getBoundWalletDelegationChain,
  getWalletDelegationChain,
} from './network'

const HEX_ID = /^[0-9a-f]{64}$/
const MAX_WALLET_ADDRESSES = 128
const READ_TIMEOUT_MS = 8000

const failure = (code, message) => Object.assign(new Error(message), { code })
const unavailable = () =>
  failure(
    'DELEGATION_CHAIN_UNAVAILABLE',
    'The wallet could not verify delegation data on this chain.',
  )
const ownershipUnverified = () =>
  failure(
    'DELEGATION_OWNERSHIP_UNVERIFIED',
    'The wallet could not verify an owned, confirmed delegation to this pool.',
  )
const networkMismatch = () =>
  failure(
    'NETWORK_MISMATCH',
    'The intended chain does not match the active wallet network.',
  )

const readCore =
  (chain, request) =>
  async (path, missingPool = false) => {
    let response, data
    try {
      response = await request(`${chain.base}${path}`, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(READ_TIMEOUT_MS),
      })
      data = await response.json()
    } catch {
      throw unavailable()
    }
    if (
      missingPool &&
      response.status === 404 &&
      data?.error === 'Stake pool not found'
    ) {
      throw failure(
        'DELEGATION_POOL_NOT_FOUND',
        'The stake pool does not exist on this chain.',
      )
    }
    if (!response.ok) throw unavailable()
    return data
  }

export async function readWalletDelegationGenesis(identity, request = fetch) {
  const chain = getBoundWalletDelegationChain(identity)
  if (!chain) throw networkMismatch()
  const genesis = await readCore(chain, request)('/chain/genesis')
  return genesis?.block_id
}

export const hasDelegationConfirmations = (count) =>
  Number.isSafeInteger(count) ? count > 0 : readDelegationAtoms(count) > 0n

export async function isConfirmedDelegationTransaction(
  identity,
  txid,
  request = fetch,
) {
  const chain = getBoundWalletDelegationChain(identity)
  if (!chain || typeof txid !== 'string' || !HEX_ID.test(txid)) return false
  const read = readCore(chain, request)
  if ((await read('/chain/genesis'))?.block_id !== chain.genesisId) return false
  const tx = await read(`/transaction/${txid}`)
  return (
    tx?.id === txid &&
    typeof tx.block_id === 'string' &&
    HEX_ID.test(tx.block_id) &&
    hasDelegationConfirmations(tx.confirmations)
  )
}

const activePool = async (read, poolId) => {
  const pool = await read(`/pool/${poolId}`, true)
  const balance = readDelegationAtoms(pool?.staker_balance?.atoms)
  if (pool?.pool_id !== poolId || balance === null) throw unavailable()
  if (balance === 0n)
    throw failure(
      'DELEGATION_POOL_INACTIVE',
      'The selected stake pool is not active.',
    )
}

export const mapDelegationReads = async (values, run) => {
  const results = []
  for (let i = 0; i < values.length; i += 4)
    results.push(...(await Promise.all(values.slice(i, i + 4).map(run))))
  return results
}

const ownsAddress = (address, prefixes) =>
  typeof address === 'string' &&
  address === address.toLowerCase() &&
  address.length <= 90 &&
  bech32VerifyChecksum(address, prefixes)

const checkList = (data, owner, intent, chain) => {
  if (!Array.isArray(data)) throw unavailable()
  return data.flatMap((entry) => {
    if (typeof entry?.pool_id !== 'string') throw unavailable()
    if (entry.pool_id !== intent.poolId) return []
    const id = entry.delegation_id
    if (
      entry.spend_destination !== owner ||
      typeof id !== 'string' ||
      !/^[a-z0-9]{64}$/.test(id) ||
      !bech32VerifyChecksum(id, [chain.delegationPrefix])
    ) {
      throw ownershipUnverified()
    }
    return [{ id, owner }]
  })
}

const verifiedCandidates = async (
  read,
  addresses,
  { intent, chain, tipHeight },
) => {
  const entries = (
    await mapDelegationReads(addresses, async (address) => {
      const data = await read(
        `/address/${encodeURIComponent(address)}/delegations`,
      )
      return checkList(data, address, intent, chain)
    })
  ).flat()
  const ids = new Map()
  for (const { id, owner } of entries) {
    if (ids.has(id) && ids.get(id) !== owner) throw ownershipUnverified()
    ids.set(id, owner)
  }
  return mapDelegationReads([...ids], async ([delegationId, owner]) => {
    const detail = await read(`/delegation/${delegationId}`)
    const balance = detail?.balance?.atoms
    if (
      detail?.spend_destination !== owner ||
      detail.pool_id !== intent.poolId ||
      readDelegationAtoms(balance) === null ||
      !Number.isSafeInteger(detail.creation_block_height) ||
      detail.creation_block_height < 1 ||
      detail.creation_block_height >= tipHeight
    ) {
      throw ownershipUnverified()
    }
    return { delegationId, owner, balanceAtoms: balance }
  })
}

/** Open a wallet-private reader only after independently checking the pinned genesis. */
export async function openDelegationCore(value, session, request = fetch) {
  const intent = parseDelegationIntent(value)
  const { grantNetwork, walletNetwork, grantGenesisId, walletAddresses } =
    session
  try {
    requireDelegationNetwork(intent, grantNetwork, walletNetwork)
  } catch {
    throw networkMismatch()
  }
  const chain = getWalletDelegationChain(intent.network.kind)
  if (grantGenesisId !== chain.genesisId) {
    throw failure(
      'SESSION_MISMATCH',
      'Reconnect the wallet to bind the grant to this chain.',
    )
  }
  if (
    !Array.isArray(walletAddresses) ||
    !walletAddresses.length ||
    walletAddresses.length > MAX_WALLET_ADDRESSES ||
    !Array.from(walletAddresses).every((address) =>
      ownsAddress(address, chain.addressPrefixes),
    )
  ) {
    throw ownershipUnverified()
  }

  const read = readCore(chain, request)
  const genesis = await read('/chain/genesis')
  if (genesis?.block_id !== chain.genesisId) throw networkMismatch()
  return { intent, chain, read, addresses: [...new Set(walletAddresses)] }
}

/** Read-only wallet preflight. The session and address list are wallet-private. */
export async function readDelegationContext(value, session, request) {
  const { intent, chain, read, addresses } = await openDelegationCore(
    value,
    session,
    request,
  )
  await activePool(read, intent.poolId)
  const [tip, feeRateAtomsPerKb] = await Promise.all([
    read('/chain/tip'),
    read('/feerate'),
  ])
  const height = tip?.block_height
  const id = tip?.block_id
  const feeRate = readDelegationAtoms(feeRateAtomsPerKb)
  if (
    !Number.isSafeInteger(height) ||
    height < 0 ||
    typeof id !== 'string' ||
    !HEX_ID.test(id) ||
    feeRate === null ||
    feeRate === 0n
  ) {
    throw unavailable()
  }
  const candidates = await verifiedCandidates(read, addresses, {
    intent,
    chain,
    tipHeight: height,
  })
  return {
    genesisId: chain.genesisId,
    tip: { height, id },
    feeRateAtomsPerKb,
    candidates,
  }
}
