import { prepareAtomicDelegationReview } from './atomicSigner'
import { buildAtomicDelegation } from './atomic'
import { getTransactionHEX } from '../../utils/Helpers/ML/SignTransaction'
import {
  createAtomicDelegationCodec,
  getSignedDelegationTxid,
} from './atomicCodec'
import { advanceDelegation, createDelegationJournal } from './journal'

jest.mock('./atomic', () => ({ buildAtomicDelegation: jest.fn() }))
jest.mock('./atomicCodec', () => ({
  createAtomicDelegationCodec: jest.fn(),
  getSignedDelegationTxid: jest.fn(),
}))
jest.mock('../../utils/Helpers/ML/SignTransaction', () => ({
  getTransactionHEX: jest.fn(),
}))

const network = {
  kind: 'testnet',
  genesisId: 'acf37a3f1745238c45db2e4a6e0f087989e4bfcc1c431dbe31028299f485cd97',
}
const poolId =
  'tpool1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqza035u'
const delegationId =
  'tdelg1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqnu8zn4'
const intent = { poolId, amountAtoms: '100000000000', network }
const wallet = { accountId: 'acc-1', origin: 'https://explorer.mintlayer.org' }
const txid = 'a'.repeat(64)
const approvalId = 'b'.repeat(32)
const feeAtoms = '50'
const feeRateAtomsPerKb = '1000'
const signedHex = 'ff'.repeat(34)
const keys = Object.create(null)
const fixture = () => ({
  delegationId,
  tx: {
    transaction_id: txid,
    HEXRepresentation_unsigned: '00',
    JSONRepresentation: {
      id: txid,
      inputs: [{}, {}],
      outputs: [],
      fee: { atoms: feeAtoms },
    },
    BINRepresentation: {
      inputs: [Uint8Array.of(1), Uint8Array.of(2)],
      outputs: [Uint8Array.of(3)],
    },
  },
})
function setup() {
  const pending = prepareAtomicDelegationReview({
    intent,
    wallet,
    confirmedInputs: [],
    feeRateAtomsPerKb,
    blockHeight: 896n,
    approvalId,
  })
  const reviewed = advanceDelegation(
    createDelegationJournal({ intent, wallet }),
    { ...pending.review, type: 'review' },
  )
  const claim = advanceDelegation(reviewed, {
    type: 'approve',
    approvalId,
    txid,
  })
  return { pending, reviewed, claim }
}
beforeEach(() => {
  jest.resetAllMocks()
  buildAtomicDelegation.mockReturnValue(fixture())
  getTransactionHEX.mockReturnValue(signedHex)
  getSignedDelegationTxid.mockReturnValue(txid)
})

test('exposes only approval terms and signs exact ordered bytes after a matching claim', () => {
  const { pending, claim } = setup()
  expect(pending.review).toEqual({
    approvalId,
    txid,
    delegationId,
    feeAtoms,
    mode: 'atomic_create_stake',
    intent,
    wallet,
  })
  expect(pending.sign(claim, keys)).toEqual({ network, txid, signedHex })
  expect(getTransactionHEX).toHaveBeenCalledWith(
    {
      transactionBINrepresentation: {
        inputs: [Uint8Array.of(1), Uint8Array.of(2)],
        outputs: [Uint8Array.of(3)],
      },
      transactionJSONrepresentation: expect.objectContaining({ id: txid }),
      addressesPrivateKeys: keys,
    },
    1,
    896n,
    {},
  )
  expect(() => pending.sign(claim, keys)).toThrow(
    'Wallet delegation approval does not match',
  )
  expect(getTransactionHEX).toHaveBeenCalledTimes(1)
})

test('mutating a plan or review shown to the caller cannot change what the signer sees', () => {
  const built = fixture()
  buildAtomicDelegation.mockReturnValueOnce(built)
  const { pending, claim } = setup()
  built.tx.BINRepresentation.inputs.reverse()
  built.tx.JSONRepresentation.fee.atoms = '1'
  expect(Object.isFrozen(pending.review.intent.network)).toBe(true)
  pending.sign(claim, keys)
  const [options] = getTransactionHEX.mock.calls[0]
  expect(
    Array.from(
      options.transactionBINrepresentation.inputs,
      (value) => value[0],
    ),
  ).toEqual([1, 2])
  expect(options.transactionJSONrepresentation.fee.atoms).toBe(feeAtoms)
})

test('rejects pre-approval, wrong grant, changed amount, changed plan, and stale approval without signing', () => {
  const { pending, claim, reviewed } = setup()
  for (const wrong of [
    reviewed,
    { ...claim, wallet: { ...wallet, origin: 'https://second.example' } },
    { ...claim, wallet: { ...wallet, accountId: 'acc-2' } },
    { ...claim, intent: { ...intent, amountAtoms: '1' } },
    {
      ...claim,
      intent: { ...intent, network: { ...network, kind: 'mainnet' } },
    },
    { ...claim, attempt: { ...claim.attempt, txid: 'c'.repeat(64) } },
    { ...claim, attempt: { ...claim.attempt, approvalId: 'd'.repeat(32) } },
    { ...claim, attempt: { ...claim.attempt, feeAtoms: '1' } },
    { ...claim, attempt: { ...claim.attempt, delegationId: 'wrong' } },
  ]) {
    expect(() => pending.sign(wrong, keys)).toThrow(
      'Wallet delegation approval does not match',
    )
  }
  expect(getTransactionHEX).not.toHaveBeenCalled()
})

test.each([
  ['output hash changed', signedHex, 'f'.repeat(64)],
  ['signed fee below minimum', 'ff'.repeat(51), txid],
  ['invalid signed bytes', 'not hex', txid],
])('refuses a relay payload if %s', (_reason, hex, hash) => {
  const { pending, claim } = setup()
  getTransactionHEX.mockReturnValue(hex)
  getSignedDelegationTxid.mockReturnValue(hash)
  expect(() => pending.sign(claim, keys)).toThrow(
    'Wallet delegation signing could not be verified',
  )
  expect(() => pending.sign(claim, keys)).toThrow(
    'Wallet delegation approval does not match',
  )
})

test('an existing deposit can only use the delegation observed by the wallet', () => {
  const pending = prepareAtomicDelegationReview({
    intent,
    wallet,
    confirmedInputs: [],
    feeRateAtomsPerKb,
    blockHeight: 1n,
    approvalId,
    existingDelegationId: delegationId,
  })
  expect(pending.review.mode).toBe('stake_existing')
  expect(buildAtomicDelegation).toHaveBeenCalledWith(
    expect.objectContaining({ existingDelegationId: delegationId }),
    undefined,
  )
  const reviewed = advanceDelegation(
    createDelegationJournal({
      intent,
      wallet,
      existingDelegationId: delegationId,
    }),
    { type: 'review', ...pending.review },
  )
  const claim = advanceDelegation(reviewed, {
    type: 'approve',
    approvalId,
    txid,
  })
  expect(pending.sign(claim, keys)).toEqual({ network, txid, signedHex })
})

test('binds the reviewed plan to the pinned chain codec', () => {
  const mainnet = {
    kind: 'mainnet',
    genesisId:
      '2cf01f196066bb6f3a4856deb7999294ff520f633fe48e118e8044390e409870',
  }
  prepareAtomicDelegationReview({
    intent: {
      ...intent,
      network: mainnet,
      poolId:
        'mpool1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqd2ew4w',
    },
    wallet,
    confirmedInputs: [],
    feeRateAtomsPerKb,
    blockHeight: 1n,
    approvalId,
  })
  expect(createAtomicDelegationCodec).toHaveBeenCalledWith(mainnet)
})
