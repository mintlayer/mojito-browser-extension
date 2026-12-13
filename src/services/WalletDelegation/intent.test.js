import {
  parseDelegationIntent,
  requireDelegationNetwork,
  formatMlAtoms,
  validateWalletStake,
} from './intent'

const poolId =
  'tpool1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqza035u'
const mainnetPool =
  'mpool1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqd2ew4w'
const delegationId =
  'tdelg1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqnu8zn4'
const genesisId =
  'acf37a3f1745238c45db2e4a6e0f087989e4bfcc1c431dbe31028299f485cd97'
const intent = {
  poolId,
  network: { kind: 'testnet', genesisId },
  amountAtoms: '100000000001',
}

test('accepts an exact pinned identity, canonical pool and atom string', () => {
  expect(parseDelegationIntent(intent)).toEqual(intent)
  expect(formatMlAtoms(intent.amountAtoms)).toBe('1.00000000001')
  expect(formatMlAtoms('4000000000000000')).toBe('40000')
})

test.each([
  'testnet',
  { kind: 'testnet' },
  { kind: 'testnet', genesisId: 'b'.repeat(64) },
  { kind: 'testnet', genesisId, base: 'ignored' },
  { kind: 'mainnet', genesisId: genesisId },
])('rejects an unpinned, wrong, or widened network intent', (network) => {
  expect(() => parseDelegationIntent({ ...intent, network })).toThrow(
    'Invalid delegation network',
  )
})

test.each(['inputs', 'outputs', 'change', 'txData', 'fee', 'delegationId'])(
  'rejects caller-supplied %s',
  (key) => {
    expect(() => parseDelegationIntent({ ...intent, [key]: [] })).toThrow(
      'Invalid delegation intent',
    )
  },
)

test.each([
  '0',
  '003',
  '1.1',
  '1e3',
  1,
  '-1',
  ' 1',
  '340282366920938463463374607431768211456',
])('rejects noncanonical or overflowing amount %s', (amountAtoms) => {
  expect(() => parseDelegationIntent({ ...intent, amountAtoms })).toThrow(
    'Invalid delegation amount',
  )
})

test('rejects unknown, mismatched or checksum-invalid pools and unbound network grants', () => {
  expect(() =>
    parseDelegationIntent({ ...intent, network: 'regtest' }),
  ).toThrow('Invalid delegation network')
  expect(() =>
    parseDelegationIntent({ ...intent, poolId: mainnetPool }),
  ).toThrow('Invalid delegation pool')
  expect(() =>
    parseDelegationIntent({ ...intent, poolId: poolId.slice(0, -1) + 'q' }),
  ).toThrow('Invalid delegation pool')
  expect(() =>
    requireDelegationNetwork(intent, 'testnet', 'testnet'),
  ).not.toThrow()
  expect(() => requireDelegationNetwork(intent, 'testnet', null)).toThrow(
    'Delegation network does not match',
  )
  expect(() => requireDelegationNetwork(intent, 'mainnet', 'testnet')).toThrow(
    'Delegation network does not match',
  )
  expect(() => requireDelegationNetwork(intent, 'testnet', 'mainnet')).toThrow(
    'Delegation network does not match',
  )
})

const outpoint = {
  source_type: 'Transaction',
  source_id: 'a'.repeat(64),
  index: 1,
}
const coin = (atoms) => ({ type: 'Coin', amount: { atoms } })
const spendable = [
  { outpoint, utxo: { type: 'Transfer', value: coin('200000000000') } },
]
const knownChange = ['wallet-request-context-change']
const change = {
  type: 'Transfer',
  destination: knownChange[0],
  value: coin('99999999900'),
}
const stake = {
  type: 'DelegateStaking',
  delegation_id: delegationId,
  amount: { atoms: intent.amountAtoms },
}
const built = {
  inputs: [
    { input: { ...outpoint, input_type: 'UTXO' }, utxo: spendable[0].utxo },
  ],
  outputs: [stake, change],
  fee: { atoms: '99' },
}
const check = (candidate) =>
  validateWalletStake(candidate, {
    intent,
    delegationId,
    privateChange: knownChange,
    spendable,
  })

test('derives display fee from a matching native stake and verified private inputs and change', () => {
  expect(check(built)).toEqual({
    amountAtoms: intent.amountAtoms,
    feeAtoms: '99',
  })
})

test('rejects rounding, an extra stake, wrong change, fee mismatch or unrecognized inputs', () => {
  const invalid = [
    {
      ...built,
      outputs: [{ ...stake, amount: { atoms: '100000000000' } }, change],
    },
    { ...built, outputs: [{ ...stake, delegation_id: 'different' }, change] },
    { ...built, outputs: [stake, stake, change] },
    {
      ...built,
      outputs: [stake, { ...change, destination: 'caller-destination' }],
    },
    { ...built, fee: { atoms: '100' } },
    {
      ...built,
      inputs: [
        { ...built.inputs[0], input: { ...built.inputs[0].input, index: 2 } },
      ],
    },
    { ...built, inputs: [built.inputs[0], built.inputs[0]] },
  ]
  for (const candidate of invalid)
    expect(() => check(candidate)).toThrow('Invalid wallet-built delegation')
})
