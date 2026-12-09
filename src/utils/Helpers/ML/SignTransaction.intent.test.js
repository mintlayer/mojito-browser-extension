import {
  encode_transaction,
  encode_witness,
  encode_witness_htlc_refund_single_sig,
  encode_witness_htlc_spend,
  encode_witness_no_signature,
  get_transaction_id,
  sign_challenge,
} from '../../../services/Crypto/Mintlayer/@mintlayerlib-js/wasm_wrappers.js'

import {
  INTENT_WITH_ORDER_FILL,
  INTENT_WITHOUT_KEY,
  fillsOrder,
  getTransactionHEX,
  getTransactionId,
  getTransactionIntent,
} from './SignTransaction'

jest.mock('../../../services/API/Mintlayer/Mintlayer', () => ({
  batchRequestMintlayer: jest.fn(),
}))

jest.mock(
  '../../../services/Crypto/Mintlayer/@mintlayerlib-js/wasm_wrappers.js',
  () => ({
    __esModule: true,
    default: jest.fn(),
    SignatureHashType: { ALL: 1 },
    Amount: { from_atoms: jest.fn((atoms) => ({ atoms: String(atoms) })) },
    encode_transaction: jest.fn(
      (inputs, outputs) => new Uint8Array([...inputs, ...outputs]),
    ),
    get_transaction_id: jest.fn(() => 'tx-id'),
    make_transaction_intent_message_to_sign: jest.fn(
      (intent, id) => `${id}:${intent}`,
    ),
    sign_challenge: jest.fn((key) => new Uint8Array([key.length])),
    encode_signed_transaction_intent: jest.fn(
      (message, signatures) => new Uint8Array([signatures.length]),
    ),
    encode_output_htlc: jest.fn(() => new Uint8Array([0x48])),
    encode_witness: jest.fn(() => new Uint8Array([0xa3])),
    encode_witness_no_signature: jest.fn(() => new Uint8Array([0xa0])),
    encode_witness_htlc_spend: jest.fn(() => new Uint8Array([0xa1])),
    encode_witness_htlc_refund_single_sig: jest.fn(
      () => new Uint8Array([0xa2]),
    ),
    encode_signed_transaction: jest.fn(
      (transaction, witnesses) =>
        new Uint8Array([...transaction, ...witnesses]),
    ),
  }),
)

const OWNER = 'tmt1qcoinowner'
const CLAIM_KEY = 'tmt1qclaimkey'
const REFUND_KEY = 'tmt1qrefundkey'
const DELEGATION_OWNER = 'tmt1qdelegationowner'

const KEYS = {
  [OWNER]: 'coin-key',
  [CLAIM_KEY]: 'claim-key',
  [REFUND_KEY]: 'refund-key',
  [DELEGATION_OWNER]: 'owner-key',
}

const coinInput = {
  input: { input_type: 'UTXO', index: 0 },
  utxo: { type: 'Transfer', destination: OWNER },
}
const htlcInput = {
  input: { input_type: 'UTXO', index: 1 },
  utxo: {
    type: 'Htlc',
    value: { amount: { atoms: '5' } },
    htlc: {
      secret_hash: { hex: 'ab' },
      spend_key: CLAIM_KEY,
      refund_key: REFUND_KEY,
      refund_timelock: { type: 'Other' },
    },
  },
}
const withdrawalInput = {
  input: { input_type: 'Account', account_type: 'DelegationBalance' },
}
const fillInput = {
  input: {
    input_type: 'AccountCommand',
    command: 'FillOrder',
    destination: OWNER,
  },
}
const mintInput = {
  input: {
    input_type: 'AccountCommand',
    command: 'MintTokens',
    authority: OWNER,
  },
}
const concludeInput = {
  input: {
    input_type: 'AccountCommand',
    command: 'ConcludeOrder',
    destination: DELEGATION_OWNER,
  },
}
const OUTPUTS = [{ type: 'Transfer', destination: DELEGATION_OWNER }]

const binaryOf = (inputs) => ({
  inputs: inputs.map((_, index) => new Uint8Array([index])),
  outputs: [new Uint8Array([0x70])],
})

const intentFor = (inputs, { keys = KEYS, ...withSecret } = {}) =>
  getTransactionIntent({
    intent: 'bridge-intent',
    transactionBINrepresentation: binaryOf(inputs),
    transactionJSONrepresentation: { inputs, outputs: OUTPUTS },
    addressesPrivateKeys: keys,
    ...withSecret,
  })

const signers = () => sign_challenge.mock.calls.map(([key]) => key)

beforeEach(() => {
  jest.clearAllMocks()
})

describe('getTransactionIntent', () => {
  test('signs the intent of each input with the key that signs the input', () => {
    intentFor([coinInput, withdrawalInput, htlcInput])

    expect(signers()).toEqual(['coin-key', 'owner-key', 'refund-key'])
  })

  test('signs an HTLC input claimed with its secret by the claim key', () => {
    intentFor([htlcInput], { secret: new Uint8Array([1]) })

    expect(signers()).toEqual(['claim-key'])
  })

  test('signs an account command by its authority, or else its destination', () => {
    intentFor([mintInput, concludeInput])

    expect(signers()).toEqual(['coin-key', 'owner-key'])
  })

  test('signs the message the intent and the transaction id make', () => {
    intentFor([coinInput])

    expect(sign_challenge).toHaveBeenCalledWith(
      'coin-key',
      'tx-id:bridge-intent',
    )
  })

  test('refuses a transaction that fills an order, which no key signs', () => {
    expect(() => intentFor([coinInput, fillInput])).toThrow(
      INTENT_WITH_ORDER_FILL,
    )
    expect(sign_challenge).not.toHaveBeenCalled()
  })

  test.each([
    ['a coin', coinInput],
    ['an HTLC', htlcInput],
  ])('refuses %s input the wallet holds no key for', (_kind, input) => {
    expect(() => intentFor([input], { keys: {} })).toThrow(INTENT_WITHOUT_KEY)
    expect(sign_challenge).not.toHaveBeenCalled()
  })
})

describe('fillsOrder', () => {
  test.each([
    [{ inputs: [coinInput, fillInput] }, true],
    [{ inputs: [coinInput, withdrawalInput] }, false],
    [{ inputs: [null] }, false],
    [{ inputs: [{}] }, false],
    [{ inputs: 'not-a-list' }, false],
    [undefined, false],
  ])('tells whether %j fills an order', (transaction, expected) => {
    expect(fillsOrder(transaction)).toBe(expected)
  })
})

describe('getTransactionHEX witnesses', () => {
  const NO_INFO = { pool_info: {}, order_info: {} }
  const sign = (keys, secret, inputs = [htlcInput], info = NO_INFO) =>
    getTransactionHEX(
      {
        transactionBINrepresentation: binaryOf(inputs),
        transactionJSONrepresentation: { inputs, outputs: OUTPUTS },
        addressesPrivateKeys: keys,
        secret,
      },
      1,
      500n,
      info,
    )

  test('claims with the secret by the claim key', () => {
    sign(KEYS, new Uint8Array([1]))

    expect(encode_witness_htlc_spend.mock.calls[0].slice(1, 3)).toEqual([
      'claim-key',
      CLAIM_KEY,
    ])
    expect(encode_witness_htlc_spend.mock.calls[0][7]).toEqual(NO_INFO)
    expect(encode_witness_htlc_refund_single_sig).not.toHaveBeenCalled()
  })

  test('refunds by the refund key without a secret', () => {
    sign(KEYS, null)

    expect(
      encode_witness_htlc_refund_single_sig.mock.calls[0].slice(1, 3),
    ).toEqual(['refund-key', REFUND_KEY])
    expect(encode_witness_htlc_refund_single_sig.mock.calls[0][6]).toEqual(
      NO_INFO,
    )
    expect(encode_witness_htlc_spend).not.toHaveBeenCalled()
  })

  test('refunds when the wallet holds the refund key only', () => {
    sign({ [REFUND_KEY]: 'refund-key' }, new Uint8Array([1]))

    expect(
      encode_witness_htlc_refund_single_sig.mock.calls[0].slice(1, 3),
    ).toEqual(['refund-key', REFUND_KEY])
  })

  test('signs nothing for an HTLC the wallet holds no key of', () => {
    expect(() => sign({}, null)).toThrow()
    expect(encode_witness_htlc_spend).not.toHaveBeenCalled()
    expect(encode_witness_htlc_refund_single_sig).not.toHaveBeenCalled()
  })

  test('signs an account command by its authority with the pool and order info', () => {
    const info = { pool_info: { pool: 1 }, order_info: { order: 2 } }

    sign(KEYS, null, [mintInput], info)

    expect(encode_witness.mock.calls[0].slice(1, 3)).toEqual([
      'coin-key',
      OWNER,
    ])
    expect(encode_witness.mock.calls[0][6]).toEqual(info)
  })

  test('leaves an order fill unsigned', () => {
    sign(KEYS, null, [fillInput])

    expect(encode_witness_no_signature).toHaveBeenCalledTimes(1)
    expect(encode_witness).not.toHaveBeenCalled()
  })
})

describe('getTransactionId', () => {
  it('reads the id of exactly the transaction its inputs and outputs make', () => {
    expect(
      getTransactionId({
        inputs: [new Uint8Array([1, 2]), new Uint8Array([3])],
        outputs: [new Uint8Array([4]), new Uint8Array([5, 6])],
      }),
    ).toBe('tx-id')

    expect(encode_transaction).toHaveBeenLastCalledWith(
      new Uint8Array([1, 2, 3]),
      new Uint8Array([4, 5, 6]),
      0n,
    )
    expect(get_transaction_id).toHaveBeenLastCalledWith(
      new Uint8Array([1, 2, 3, 4, 5, 6]),
      true,
    )
  })
})
