import { sameDelegationSession } from './browserAuth'
import { finishDelegationApproval } from './finish'
import { delegationJournalKey, delegationReceipt } from './journal'
import { isConfirmedDelegationTransaction } from './core'
import { createDelegationStore } from './journalStore'
import { unavailableDelegation, rejectedDelegation } from './outcomes'
import { prepareBrowserDelegation } from './prepare'
import { initWasm } from '../Crypto/Mintlayer/Mintlayer.js'

const refuse = (code) => {
  try {
    return unavailableDelegation(code)
  } catch {
    return unavailableDelegation('DELEGATION_BUILD_UNVERIFIED')
  }
}
const reviewMatches = (state, session, reference) => {
  const review = state.preparation?.review
  return (
    !state.closed &&
    review &&
    sameDelegationSession(state.binding.session, session) &&
    reference?.approvalId === review.approvalId &&
    reference.txid === review.txid
  )
}

/** `state` belongs to an authenticated approval surface, never a dApp message. */
export function createBrowserDelegationFlow({
  auth,
  storage,
  enabled,
  request,
  prepare = prepareBrowserDelegation,
  initialize = initWasm,
  requesterIsLive,
  canDispatch,
}) {
  const store = createDelegationStore(storage)
  const verifyRequest = async (state) => {
    if (
      state.closed ||
      state.revoked ||
      !(await requesterIsLive(state.requester))
    )
      throw Object.assign(new Error('Delegation requester is unavailable.'), {
        code: 'SESSION_MISMATCH',
      })
    const binding = await auth.check(
      state.origin,
      state.intent.network,
      state.binding,
    )
    if (
      !(await requesterIsLive(state.requester)) ||
      state.closed ||
      state.revoked
    )
      throw Object.assign(new Error('Delegation requester is unavailable.'), {
        code: 'SESSION_MISMATCH',
      })
    return binding
  }
  return {
    async review(state, { walletAddresses, session }) {
      if (state.closed || state.preparing || state.preparation)
        return refuse('DELEGATION_BUSY')
      state.preparing = true
      try {
        const binding = await verifyRequest(state)
        if (!sameDelegationSession(binding.session, session))
          return refuse('SESSION_MISMATCH')
        const key = delegationJournalKey({
          intent: state.intent,
          wallet: binding.session,
        })
        const previous = await store.inspect(key)
        const priorReceipt = previous && delegationReceipt(previous)
        let confirmedTxid
        if (priorReceipt?.txid) {
          const confirmed = await isConfirmedDelegationTransaction(
            binding.network,
            priorReceipt.txid,
            request,
          ).catch(() => false)
          if (!confirmed)
            return {
              ...refuse('DELEGATION_BUSY'),
              walletRecovery: priorReceipt,
            }
          confirmedTxid = priorReceipt.txid
        }
        await initialize()
        const preparation = await prepare(
          state.intent,
          binding,
          walletAddresses,
          request,
        )
        await verifyRequest(state)
        if (state.closed) return rejectedDelegation()
        const { review } = preparation
        const opened = await store.open(
          {
            intent: state.intent,
            wallet: review.wallet,
            ...(review.mode === 'stake_existing' && {
              existingDelegationId: review.delegationId,
            }),
          },
          { confirmedTxid, review },
        )
        if (!opened.created) return refuse('DELEGATION_BUSY')
        state.key = opened.key
        if (state.closed) {
          await store.abandon(state.key, review)
          return rejectedDelegation()
        }
        Object.assign(state, { binding, preparation })
        return { review }
      } catch (error) {
        return refuse(error?.code)
      } finally {
        state.preparing = false
      }
    },
    async authorizeSigning(state, { session, reference }) {
      if (!reviewMatches(state, session, reference))
        return refuse('SESSION_MISMATCH')
      if (state.approving) return refuse('DELEGATION_BUSY')
      try {
        await verifyRequest(state)
        state.signingAuthorized = true
        return { plan: state.preparation.privatePlan() }
      } catch (error) {
        return refuse(error?.code)
      }
    },
    async approve(state, { session, reference, signedHex }) {
      if (state.approving) return refuse('DELEGATION_BUSY')
      if (!state.signingAuthorized || !reviewMatches(state, session, reference))
        return refuse('SESSION_MISMATCH')
      state.signingAuthorized = false
      const { review, acceptSigned } = state.preparation
      state.approving = true
      const verifyBinding = async () => {
        if (state.closed) return 'SESSION_MISMATCH'
        try {
          await verifyRequest(state)
        } catch (error) {
          return error?.code ?? 'SESSION_MISMATCH'
        }
        return state.closed ? 'SESSION_MISMATCH' : null
      }
      try {
        // Keys never leave the approval document. The worker accepts only
        // the exact reviewed txid and fee, then claims the sole POST.
        const payload = acceptSigned(signedHex)
        return await finishDelegationApproval(
          {
            store,
            key: state.key,
            preparation: { review, sign: () => payload },
            verifyBinding,
            canDispatch: () => canDispatch(state),
            enabled,
            request,
          },
          reference,
        )
      } catch {
        return refuse('DELEGATION_BUILD_UNVERIFIED')
      } finally {
        state.approving = false
      }
    },
    async cancel(state) {
      state.closed = true
      if (state.approving) return null // the approval path decides uncertain after its durable claim
      if (!state.preparation) return rejectedDelegation()
      const abandoned = await store.abandon(state.key, state.preparation.review)
      return abandoned ? delegationReceipt(abandoned) : null
    },
  }
}
