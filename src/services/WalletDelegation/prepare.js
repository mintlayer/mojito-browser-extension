import { readDelegationContext } from './core'
import { readConfirmedDelegationFunding } from './funding'
import { prepareAtomicDelegationReview } from './atomicSigner'

const fail = (code) =>
  Object.assign(new Error('Wallet delegation is unavailable.'), { code })

/** `walletAddresses` comes from the internal approval view, never the requester. */
export async function prepareBrowserDelegation(
  intent,
  binding,
  walletAddresses,
  request,
) {
  const { receiving, change } = walletAddresses ?? {}
  if (
    !Array.isArray(receiving) ||
    !receiving.length ||
    !Array.isArray(change) ||
    !change.length ||
    receiving.includes(change[0])
  )
    throw fail('DELEGATION_OWNERSHIP_UNVERIFIED')
  const wallet = {
    ...binding.session,
    origin: binding.origin,
    receiving,
    change,
  }
  const session = {
    grantNetwork: binding.network.kind,
    grantGenesisId: binding.network.genesisId,
    walletNetwork: binding.network.kind,
    walletAddresses: [...receiving, ...change],
  }
  const details = await readDelegationContext(intent, session, request)
  if (details.candidates.length > 1)
    throw fail('DELEGATION_OWNERSHIP_UNVERIFIED')
  const inputs = await readConfirmedDelegationFunding(intent, session, request)
  const params = {
    intent,
    wallet,
    blockHeight: BigInt(details.tip.height),
    feeRateAtomsPerKb: details.feeRateAtomsPerKb,
    existingDelegationId: details.candidates[0]?.delegationId,
    existingOwner: details.candidates[0]?.owner,
    approvalId: globalThis.crypto.randomUUID().replaceAll('-', ''),
  }
  // No review exists until one complete input selection has paid the exact fee.
  // After choosing a candidate set, the atomic builder never reselects inputs.
  let total = 0n
  for (let i = 0; i < inputs.length; i++) {
    total += BigInt(inputs[i].utxo.value.amount.atoms)
    if (total <= BigInt(intent.amountAtoms)) continue
    try {
      return prepareAtomicDelegationReview({
        ...params,
        confirmedInputs: inputs.slice(0, i + 1),
      })
    } catch (error) {
      if (error?.code !== 'DELEGATION_INSUFFICIENT_FUNDS')
        throw fail('DELEGATION_BUILD_UNVERIFIED')
    }
  }
  throw fail('DELEGATION_INSUFFICIENT_FUNDS')
}
