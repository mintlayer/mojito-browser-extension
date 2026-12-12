import { LOGIN_TIMEOUT_MINUTES } from '../../utils/Constants/WalletLifecycle'
import { describeWalletDelegation } from './capabilities'
import {
  getBoundWalletDelegationChain,
  getWalletDelegationChain,
  isWalletDelegationEnabled,
} from './network'

export const DEFAULT_WALLET_DELEGATION = Object.freeze({
  testnet: false,
  mainnet: false,
})
const EPOCH =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const fail = (code) =>
  Object.assign(new Error('Wallet delegation is unavailable.'), { code })

export const readDelegationSession = (value) => {
  if (
    typeof value?.accountId !== 'string' ||
    !value.accountId ||
    value.accountId.length > 128 ||
    typeof value.epoch !== 'string' ||
    !EPOCH.test(value.epoch)
  )
    return null
  return { accountId: value.accountId, epoch: value.epoch }
}

export const sameDelegationSession = (one, other) => {
  const left = readDelegationSession(one)
  const right = readDelegationSession(other)
  return Boolean(
    left &&
    right &&
    left.accountId === right.accountId &&
    left.epoch === right.epoch,
  )
}

export const publicConnectedSite = ({
  address,
  addressesByChain,
  network,
  timestamp,
}) => ({ address, addressesByChain, network, timestamp })

export const isDelegationLockLive = (lockAt, now) =>
  Number.isSafeInteger(lockAt) &&
  lockAt <= now &&
  Math.ceil((now - lockAt) / 60000) < LOGIN_TIMEOUT_MINUTES

/** Session snapshots and transport are supplied only by the extension worker. */
export function createBrowserDelegationAuth({
  readWallet,
  readGrant,
  verifyGenesis,
  enabled = DEFAULT_WALLET_DELEGATION,
  now = Date.now,
}) {
  const binding = (origin, network, wallet) => {
    const session = readDelegationSession(wallet?.session)
    const currentTime = now()
    if (!session || !isDelegationLockLive(wallet.lockAt, currentTime))
      throw fail('WALLET_LOCKED')
    if (wallet.network !== network.kind) throw fail('NETWORK_MISMATCH')
    const grant = readGrant(origin)
    if (
      !grant ||
      grant.network !== network.kind ||
      !sameDelegationSession(grant.delegationSession, session) ||
      !Number.isSafeInteger(grant.timestamp) ||
      grant.timestamp > currentTime ||
      (Number.isSafeInteger(wallet.revokedAt) &&
        grant.timestamp <= wallet.revokedAt)
    )
      throw fail('SESSION_MISMATCH')
    return { network, origin, session, grantTimestamp: grant.timestamp }
  }

  const check = async (origin, network, original) => {
    const chain = getBoundWalletDelegationChain(network)
    if (!chain) throw fail('NETWORK_MISMATCH')
    if (!isWalletDelegationEnabled(enabled, network.kind))
      throw fail('DELEGATION_UNSUPPORTED')
    const before = binding(origin, network, await readWallet())
    if (
      original &&
      (original.origin !== origin ||
        original.grantTimestamp !== before.grantTimestamp ||
        getBoundWalletDelegationChain(original.network) !== chain ||
        !sameDelegationSession(original.session, before.session))
    )
      throw fail('SESSION_MISMATCH')
    const observed = await verifyGenesis(network)
    if (observed !== chain.genesisId) throw fail('NETWORK_MISMATCH')
    const after = binding(origin, network, await readWallet())
    if (
      after.grantTimestamp !== before.grantTimestamp ||
      !sameDelegationSession(after.session, before.session)
    )
      throw fail('SESSION_MISMATCH')
    return after
  }

  return {
    check,
    async describe(origin) {
      try {
        const kind = (await readWallet())?.network
        if (!isWalletDelegationEnabled(enabled, kind)) return {}
        const { genesisId } = getWalletDelegationChain(kind)
        const { session } = await check(origin, { kind, genesisId })
        return describeWalletDelegation({
          enabled,
          origin,
          grant: {
            origin,
            live: true,
            network: kind,
            genesisId,
            accountId: session.accountId,
          },
          wallet: {
            accountId: session.accountId,
            unlocked: true,
            network: kind,
            verifiedGenesisId: genesisId,
          },
        })
      } catch {
        return {}
      }
    },
  }
}
