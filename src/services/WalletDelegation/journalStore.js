import {
  advanceDelegation,
  createDelegationJournal,
  delegationJournalKey,
  delegationReceipt,
  recoverDelegation,
} from './journal'

const PREFIX = 'mojito.walletDelegation:'
const CONFIRMED_PREFIX = 'mojito.walletDelegationConfirmed:'
const isReview = (record) => ['needs_review', 'review'].includes(record.step)

/**
 * Owned by one background worker, not constructed in approval windows. The
 * supplied storage area must resolve its get/set promises only on success.
 * Serialize read-modify-write so two tabs cannot acquire the same send claim.
 */
export function createDelegationStore(storage) {
  const workerEpoch = globalThis.crypto.randomUUID()
  const queues = new Map()
  const serialize = (key, action) => {
    const result = (queues.get(key) ?? Promise.resolve()).then(action)
    const tail = result.catch(() => {})
    queues.set(key, tail)
    void tail.then(() => {
      if (queues.get(key) === tail) queues.delete(key)
    })
    return result
  }

  const read = async (key) => {
    const values = await storage.get(PREFIX + key)
    if (!Object.hasOwn(values, PREFIX + key)) return null
    const record = values[PREFIX + key]
    if (
      !record?.intent ||
      !record?.wallet ||
      delegationJournalKey(record) !== key
    ) {
      throw new Error('Wallet delegation journal is invalid')
    }
    return record
  }

  const save = (key, record) => storage.set({ [PREFIX + key]: record })

  const update = (key, transition) =>
    serialize(key, async () => {
      const record = await read(key)
      if (record === null)
        throw new Error('Wallet delegation journal is missing')
      const next = transition(record)
      if (next !== record) await save(key, next)
      return next
    })

  return {
    open(parameters, { confirmedTxid, review } = {}) {
      const fresh = { ...createDelegationJournal(parameters), workerEpoch }
      const record = review
        ? advanceDelegation(fresh, { ...review, type: 'review' })
        : fresh
      const key = delegationJournalKey(record)
      return serialize(key, async () => {
        // A review left by a dead worker cannot have sent a transaction.
        // A claimed send must remain guarded until its exact txid is confirmed.
        const existing = await read(key)
        if (
          existing &&
          !['rejected', 'not_dispatched'].includes(existing.step) &&
          !(isReview(existing) && existing.workerEpoch !== workerEpoch)
        ) {
          if (
            confirmedTxid &&
            existing.attempt?.txid === confirmedTxid &&
            ['sending', 'unknown', 'submitted'].includes(existing.step)
          ) {
            const settled = delegationReceipt({
              ...existing,
              step: 'submitted',
            })
            await storage.set({
              [CONFIRMED_PREFIX + key]: { ...settled, confirmed: true },
              [PREFIX + key]: record,
            })
            return { key, created: true, record }
          }
          if (
            existing.step === 'sending' &&
            existing.workerEpoch !== workerEpoch
          )
            await save(key, recoverDelegation(existing))
          return { key, created: false }
        }
        await save(key, record)
        return { key, created: true, record }
      })
    },
    inspect(key) {
      return serialize(key, async () => {
        const record = await read(key)
        if (record?.step !== 'sending' || record.workerEpoch === workerEpoch)
          return record
        const recovered = recoverDelegation(record)
        await save(key, recovered)
        return recovered
      })
    },
    apply(key, event) {
      // The caller must still verify approval owner and embedded transaction
      // before relay. A failed save cannot return a send authorization.
      return update(key, (record) => advanceDelegation(record, event))
    },
    async abandon(key, { approvalId, txid }) {
      // Only the exact pre-send review held by this surface may be released.
      // Retry one transient storage failure without touching any send claim.
      return serialize(key, async () => {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const record = await read(key)
            if (
              record?.step !== 'review' ||
              record.prepared?.approvalId !== approvalId ||
              record.prepared.txid !== txid
            )
              return null
            const abandoned = advanceDelegation(record, { type: 'reject' })
            await save(key, abandoned)
            return abandoned
          } catch {
            /* Re-read the exact state before retrying. */
          }
        }
        return null
      })
    },
    recover(key) {
      return update(key, recoverDelegation)
    },
  }
}
