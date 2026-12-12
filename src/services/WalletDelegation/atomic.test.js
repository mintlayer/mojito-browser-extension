import { buildAtomicDelegation } from './atomic'

const network = {
  kind: 'testnet',
  genesisId: 'acf37a3f1745238c45db2e4a6e0f087989e4bfcc1c431dbe31028299f485cd97',
}
const poolId =
  'tpool1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqza035u'
const delegationId =
  'tdelg1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqnu8zn4'
const owner = 'tmt1q8nmgnsn2cu35250rcz3ct65mp4fm08tsc5k42y3'
const change = 'tmt1qxrwc3gy2lgf4kvqwwfa388vn3cavgrqyyrgswe6'
const amountAtoms = '90071992547409930001'
const intent = { poolId, network, amountAtoms }
const selected = (id, atoms, destination = owner) => ({
  outpoint: { source_type: 'Transaction', source_id: id.repeat(64), index: 0 },
  utxo: {
    type: 'Transfer',
    destination,
    value: { type: 'Coin', amount: { atoms } },
  },
})

const toolkit = () => ({
  network,
  input: jest.fn((i) => Uint8Array.of(parseInt(i.source_id[0], 16))),
  delegationId: jest.fn(() => delegationId),
  create: jest.fn(() => Uint8Array.of(1)),
  stake: jest.fn(() => Uint8Array.of(2)),
  change: jest.fn(() => Uint8Array.of(3)),
  size: jest.fn((_inputs, _destinations, outputs) =>
    outputs.length === 2 ? 199 : 229,
  ),
  transaction: jest.fn((inputs, outputs) =>
    Uint8Array.of(...inputs, ...outputs),
  ),
  txid: jest.fn(() => 'a'.repeat(64)),
})

const build = (confirmedInputs, codec = toolkit(), overrides = {}) =>
  buildAtomicDelegation(
    {
      intent,
      wallet: { receiving: [owner], change: [change] },
      confirmedInputs,
      feeRateAtomsPerKb: '1001',
      ...overrides,
    },
    codec,
  )

test('binds stake to the first frozen input and preserves exact order and atom accounting', () => {
  const codec = toolkit()
  const result = build(
    [selected('2', amountAtoms), selected('1', '1230', change)],
    codec,
  )
  expect(codec.delegationId).toHaveBeenCalledTimes(1)
  expect(codec.delegationId).toHaveBeenCalledWith(Uint8Array.of(2, 1))
  for (const [inputs, destinations] of codec.size.mock.calls) {
    expect(inputs).toEqual(Uint8Array.of(2, 1))
    expect(destinations).toEqual([owner, change])
  }
  expect(result.delegationId).toBe(delegationId)
  expect(result.tx.JSONRepresentation.outputs).toEqual([
    { type: 'CreateDelegationId', pool_id: poolId, destination: owner },
    {
      type: 'DelegateStaking',
      delegation_id: delegationId,
      amount: { atoms: amountAtoms, decimal: '900719925.47409930001' },
    },
    {
      type: 'Transfer',
      destination: change,
      value: { type: 'Coin', amount: { atoms: '1000', decimal: '0.00000001' } },
    },
  ])
  expect(result.tx.JSONRepresentation.fee).toEqual({
    atoms: '230',
    decimal: '0.0000000023',
  })
  expect(result.tx.HEXRepresentation_unsigned).toBe('0201010203')
})

test('deposits to a verified existing delegation without deriving or creating an ID', () => {
  const codec = toolkit()
  const result = build(
    [selected('2', amountAtoms), selected('1', '1230', change)],
    codec,
    { existingDelegationId: delegationId },
  )
  expect(codec.delegationId).not.toHaveBeenCalled()
  expect(codec.create).not.toHaveBeenCalled()
  expect(result.delegationId).toBe(delegationId)
  expect(result.tx.JSONRepresentation.outputs.map(({ type }) => type)).toEqual([
    'DelegateStaking',
    'Transfer',
  ])
  expect(() =>
    build([selected('2', amountAtoms)], codec, { existingDelegationId: '' }),
  ).toThrow('Invalid wallet-derived delegation ID')
})

test('canonicalizes selected prevouts to the exact signer fields and snapshots them', () => {
  const prevout = selected('2', (BigInt(amountAtoms) + 200n).toString())
  prevout.outpoint.command = 'FillOrder'
  prevout.utxo.htlc = { unexpected: true }
  prevout.utxo.value.token_id = 'unexpected'
  const { tx } = build([prevout])
  prevout.utxo.value.amount.atoms = '1'
  expect(tx.JSONRepresentation.inputs).toEqual([
    {
      input: {
        input_type: 'UTXO',
        source_type: 'Transaction',
        source_id: '2'.repeat(64),
        index: 0,
      },
      utxo: {
        type: 'Transfer',
        destination: owner,
        value: {
          type: 'Coin',
          amount: {
            atoms: (BigInt(amountAtoms) + 200n).toString(),
            decimal: '900719925.47409930201',
          },
        },
      },
    },
  ])
})

test('supports exact funding without inventing a change output', () => {
  const codec = toolkit()
  const exact = (BigInt(amountAtoms) + 200n).toString()
  const result = build([selected('2', exact)], codec)
  expect(codec.change).not.toHaveBeenCalled()
  expect(result.tx.JSONRepresentation.outputs).toHaveLength(2)
  expect(result.tx.JSONRepresentation.fee.atoms).toBe('200')
})

test('rejects funding that cannot cover a change output; never reselects inputs or burns the remainder', () => {
  const codec = toolkit()
  const total = (BigInt(amountAtoms) + 201n).toString()
  expect(() => build([selected('2', total)], codec)).toThrow(
    'Insufficient confirmed funding',
  )
  expect(codec.delegationId).toHaveBeenCalledTimes(1)
  expect(codec.transaction).not.toHaveBeenCalled()
})

test('rejects repeated outpoints, foreign input destinations or reused receiving change', () => {
  const u = selected('2', amountAtoms)
  expect(() => build([u, u])).toThrow('Invalid confirmed funding input')
  expect(() => build([selected('2', amountAtoms, 'not-owned')])).toThrow(
    'Invalid confirmed funding input',
  )
  expect(() =>
    build([u], toolkit(), { wallet: { receiving: [owner], change: [owner] } }),
  ).toThrow('Invalid private delegation addresses')
})
