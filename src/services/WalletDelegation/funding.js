import {
  hasDelegationConfirmations,
  mapDelegationReads,
  openDelegationCore,
} from './core'
import { readDelegationAtoms } from './intent'

const TX_ID = /^[a-f0-9]{64}$/
const SEARCH_INPUT_LIMIT = 128
const MAX_ADDRESS_OUTPUTS = 5000
const hashId = (id) => typeof id === 'string' && TX_ID.test(id)
const ownershipUnverified = () =>
  Object.assign(
    new Error('The wallet could not verify confirmed delegation funding.'),
    { code: 'DELEGATION_OWNERSHIP_UNVERIFIED' },
  )

const coinTransfer = (utxo) =>
  utxo?.type === 'Transfer' && utxo.value?.type === 'Coin'
const matchesOutput = (utxo, expected) =>
  coinTransfer(utxo) &&
  utxo.destination === expected.destination &&
  utxo.value.amount?.atoms === expected.value.amount.atoms

async function readAddressFunding(read, address) {
  const entries = await read(
    `/address/${encodeURIComponent(address)}/spendable-utxos`,
  )
  if (!Array.isArray(entries) || entries.length > MAX_ADDRESS_OUTPUTS)
    throw ownershipUnverified()
  return entries
    .filter(
      (entry) =>
        coinTransfer(entry?.utxo) &&
        entry.outpoint?.source_type !== 'BlockReward',
    )
    .map(({ outpoint, utxo }) => {
      const atoms = readDelegationAtoms(utxo.value.amount?.atoms)
      if (
        utxo.destination !== address ||
        atoms === null ||
        atoms === 0n ||
        outpoint?.source_type !== 'Transaction' ||
        !hashId(outpoint.source_id) ||
        !Number.isInteger(outpoint.index) ||
        outpoint.index < 0 ||
        outpoint.index > 0xffffffff
      ) {
        throw ownershipUnverified()
      }
      return {
        outpoint,
        utxo,
        atoms,
        key: `${outpoint.source_id}:${outpoint.index}`,
      }
    })
}

const strongestFundingFirst = (a, b) => {
  if (a.atoms !== b.atoms) return a.atoms > b.atoms ? -1 : 1
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0
}

/** Never use the balance summary or spendable index alone as signing prevouts. */
export async function readConfirmedDelegationFunding(value, session, request) {
  const { read, addresses } = await openDelegationCore(value, session, request)
  const candidates = (
    await mapDelegationReads(addresses, (addr) =>
      readAddressFunding(read, addr),
    )
  ).flat()
  if (new Set(candidates.map(({ key }) => key)).size !== candidates.length)
    throw ownershipUnverified()
  const selection = candidates
    .sort(strongestFundingFirst)
    .slice(0, SEARCH_INPUT_LIMIT)
  const ids = [...new Set(selection.map(({ outpoint }) => outpoint.source_id))]
  const parents = new Map(
    await mapDelegationReads(ids, async (sourceId) => {
      const parent = await read(`/transaction/${sourceId}`)
      if (
        parent?.id !== sourceId ||
        !hashId(parent.block_id) ||
        !hasDelegationConfirmations(parent.confirmations) ||
        !Array.isArray(parent.outputs)
      )
        throw ownershipUnverified()
      return [sourceId, parent.outputs]
    }),
  )
  return selection.map(({ outpoint, utxo }) => {
    const parent = parents.get(outpoint.source_id)[outpoint.index]
    if (!matchesOutput(parent, utxo)) throw ownershipUnverified()
    return { outpoint, utxo: parent }
  })
}
