import { getWalletDelegationChain, isWalletDelegationEnabled } from './network'

/**
 * Compute the read-only descriptor from wallet/worker state. None of these
 * fields are taken from web page params. Verified genesis and grant liveness
 * must be established by the caller; a generic Testnet setting is not proof.
 */
export function describeWalletDelegation({ enabled, origin, grant, wallet }) {
  const kind = wallet?.network
  const chain = getWalletDelegationChain(kind)
  if (
    !chain ||
    !isWalletDelegationEnabled(enabled, kind) ||
    typeof origin !== 'string' ||
    !origin ||
    grant?.origin !== origin ||
    grant.live !== true ||
    grant.network !== kind ||
    grant.genesisId !== chain.genesisId ||
    wallet?.unlocked !== true ||
    wallet.verifiedGenesisId !== chain.genesisId ||
    typeof wallet.accountId !== 'string' ||
    !wallet.accountId ||
    grant.accountId !== wallet.accountId
  )
    return {}

  return {
    walletDelegation: {
      version: 1,
      method: 'delegate',
      amountUnit: 'atoms',
      chains: { [kind]: { genesisId: chain.genesisId } },
    },
  }
}
