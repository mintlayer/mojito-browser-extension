import {
  getBoundWalletDelegationChain,
  isWalletDelegationEnabled,
} from './network'

/**
 * Wallet-private, single-attempt relay. The caller must bind the transaction
 * to an active approval and record the expected id before sending. Do not
 * call again when the previous attempt may already have reached the node.
 */
export async function submitWalletDelegationOnce(
  { network, signedHex, txid },
  { request = fetch, enabled } = {},
) {
  const chain = getBoundWalletDelegationChain(network)
  if (
    !chain ||
    typeof txid !== 'string' ||
    !/^[a-f0-9]{64}$/.test(txid) ||
    typeof signedHex !== 'string' ||
    !/^(?:[a-fA-F0-9]{2})+$/.test(signedHex)
  ) {
    throw new Error('Invalid wallet delegation submission')
  }
  if (!isWalletDelegationEnabled(enabled, network.kind)) {
    throw Object.assign(
      new Error('Wallet delegation is disabled on this network'),
      { code: 'DELEGATION_UNSUPPORTED' },
    )
  }
  const identity = { kind: network.kind, genesisId: chain.genesisId }

  try {
    const response = await request(`${chain.base}/transaction`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: signedHex,
      redirect: 'error',
      credentials: 'omit',
      signal: AbortSignal.timeout(15000),
    })
    if (response.ok && (await response.json())?.tx_id === txid) {
      return { txid, network: identity, status: 'submitted' }
    }
  } catch {
    // Timeout, redirect, or unreadable receipt can all follow a relay. A
    // thrown fetch error alone cannot establish that the node saw nothing.
  }

  const uncertain = new Error(
    'The wallet could not confirm submission. Check this transaction before trying again.',
  )
  uncertain.code = 'DELEGATION_SUBMISSION_UNCERTAIN'
  uncertain.txid = txid
  uncertain.network = identity
  throw uncertain
}
