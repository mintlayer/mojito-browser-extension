import { delegationReceipt } from './journal'
import {
  getBoundWalletDelegationChain,
  isWalletDelegationEnabled,
} from './network'
import { unavailableDelegation } from './outcomes'
import { submitWalletDelegationOnce } from './relay'

async function bindingRefusal(verifyBinding, review) {
  try {
    const code = await verifyBinding(review)
    return code === null ? null : unavailableDelegation(code)
  } catch {
    return unavailableDelegation('SESSION_MISMATCH')
  }
}

/**
 * Internal approval completion, never callable by an injected page. The
 * worker must authenticate its approval surface and supply a fresh, fail-closed
 * account/grant/genesis check. `preparation.sign` closes over the reviewed bytes.
 */
export async function finishDelegationApproval(
  {
    store,
    key,
    preparation,
    verifyBinding,
    canDispatch = () => false,
    enabled,
    request,
  },
  reference,
  keys,
) {
  const review = preparation?.review
  if (
    !review ||
    reference?.txid !== review.txid ||
    reference.approvalId !== review.approvalId
  )
    return unavailableDelegation('SESSION_MISMATCH')
  const network = review.intent.network
  const chain = getBoundWalletDelegationChain(network)
  if (!chain || !isWalletDelegationEnabled(enabled, network.kind))
    return unavailableDelegation('DELEGATION_UNSUPPORTED')
  const refused = await bindingRefusal(verifyBinding, review)
  if (refused) return refused

  const event = { txid: review.txid, approvalId: review.approvalId }
  let claim
  try {
    claim = await store.apply(key, { ...event, type: 'approve' })
  } catch {
    return unavailableDelegation('DELEGATION_BUSY')
  }
  const uncertain = async () => {
    try {
      await store.apply(key, { ...event, type: 'uncertain' })
    } catch {
      /* Existing durable claim still guards. */
    }
    return delegationReceipt(claim)
  }
  const notDispatched = async (code) => {
    try {
      return delegationReceipt(
        await store.apply(key, { ...event, type: 'not_dispatched', code }),
      )
    } catch {
      return uncertain()
    }
  }
  let payload
  try {
    const beforeSigning = await bindingRefusal(verifyBinding, review)
    if (beforeSigning) return notDispatched(beforeSigning.code)
    payload = preparation.sign(claim, keys)
    if (
      payload?.txid !== event.txid ||
      getBoundWalletDelegationChain(payload.network) !== chain
    )
      return notDispatched('DELEGATION_BUILD_UNVERIFIED')
    const beforeRelay = await bindingRefusal(verifyBinding, review)
    if (beforeRelay) return notDispatched(beforeRelay.code)
    if (!canDispatch()) return notDispatched('SESSION_MISMATCH')
  } catch {
    return notDispatched('DELEGATION_BUILD_UNVERIFIED')
  }
  // No awaits between the worker-local dispatch fence above and starting POST.
  try {
    await submitWalletDelegationOnce(payload, { enabled, request })
    return delegationReceipt(
      await store.apply(key, { ...event, type: 'accepted' }),
    )
  } catch {
    return uncertain()
  }
}
