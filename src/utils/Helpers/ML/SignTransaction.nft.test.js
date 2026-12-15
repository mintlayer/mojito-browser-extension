import {
  encode_output_issue_nft,
  encode_witness,
  get_token_id,
} from '../../../services/Crypto/Mintlayer/@mintlayerlib-js/wasm_wrappers.js'

import {
  getTransactionBINrepresentation,
  getTransactionHEX,
} from './SignTransaction'

const NFT_MARK = 0x4e
const DERIVED_ID = 'tmltk1derivedfrominputs'
const OWNER = 'tmt1q9874wgx6enm2mzfu0yxhzleu84pp00l95l7er5z'
const SOURCE_ID = 'ab'.repeat(32)
const TESTNET = 1

jest.mock('../../../services/API/Mintlayer/Mintlayer', () => ({
  batchRequestMintlayer: jest.fn(),
}))

jest.mock(
  '../../../services/Crypto/Mintlayer/@mintlayerlib-js/wasm_wrappers.js',
  () => ({
    __esModule: true,
    default: jest.fn(),
    SourceId: { Transaction: 0 },
    SignatureHashType: { ALL: 1 },
    Amount: { from_atoms: jest.fn((atoms) => ({ atoms: String(atoms) })) },
    encode_outpoint_source_id: jest.fn(() => new Uint8Array([0x09])),
    encode_input_for_utxo: jest.fn(
      (source, index) => new Uint8Array([0x10 + index]),
    ),
    get_token_id: jest.fn(() => 'tmltk1derivedfrominputs'),
    encode_output_issue_nft: jest.fn(() => new Uint8Array([0x4e])),
    encode_output_transfer: jest.fn(() => new Uint8Array([0x70])),
    encode_output_token_transfer: jest.fn(() => new Uint8Array([0x71])),
    encode_output_data_deposit: jest.fn(() => new Uint8Array([0xdd])),
    encode_lock_for_block_count: jest.fn(() => new Uint8Array([0x0b])),
    encode_output_lock_then_transfer: jest.fn(() => new Uint8Array([0x7a])),
    estimate_transaction_size: jest.fn(() => 300),
    encode_transaction: jest.fn(
      (inputs, outputs) => new Uint8Array([...inputs, ...outputs]),
    ),
    encode_witness: jest.fn(() => new Uint8Array([0xee])),
    encode_signed_transaction: jest.fn(
      (transaction, witnesses) =>
        new Uint8Array([...transaction, ...witnesses]),
    ),
  }),
)

const text = (value) => ({ hex: '', string: value })
const NFT_DATA = {
  name: text('Name'),
  ticker: text('PPP'),
  description: text('Description'),
  media_hash: { hex: '316336', string: '1c6' },
  media_uri: text('ipfs://media'),
  icon_uri: text('ipfs://icon'),
  additional_metadata_uri: text('ipfs://meta'),
  creator: 'tmt1qxrwc3gy2lgf4kvqwwfa388vn3cavgrqyyrgswe6',
}

const coinInput = {
  input: {
    index: 0,
    input_type: 'UTXO',
    source_id: SOURCE_ID,
    source_type: 'Transaction',
  },
  utxo: {
    type: 'Transfer',
    destination: OWNER,
    value: { type: 'Coin', amount: { atoms: '100000000000', decimal: '1' } },
  },
}
const issuance = (token_id) => ({
  type: 'IssueNft',
  destination: OWNER,
  token_id,
  data: NFT_DATA,
})
const issuing = (...outputs) => ({ inputs: [coinInput], outputs })

const bytesOf = (value) => Array.from(value)

beforeEach(() => {
  jest.clearAllMocks()
})

describe('getTransactionBINrepresentation issuing an NFT', () => {
  test('encodes the NFT under the id the inputs derive', () => {
    const result = getTransactionBINrepresentation(
      issuing(issuance(DERIVED_ID)),
      TESTNET,
      12345n,
    )

    expect(get_token_id).toHaveBeenCalledTimes(1)
    const [inputs, height, network] = get_token_id.mock.calls[0]
    expect(bytesOf(inputs)).toEqual([0x10])
    expect(height).toBe(12345n)
    expect(network).toBe(TESTNET)

    const args = encode_output_issue_nft.mock.calls[0]
    expect(args.slice(0, 5)).toEqual([
      DERIVED_ID,
      OWNER,
      'Name',
      'PPP',
      'Description',
    ])
    expect(bytesOf(args[5])).toEqual([0x31, 0x63, 0x36])
    expect(args.slice(6)).toEqual([
      null,
      'ipfs://media',
      'ipfs://icon',
      'ipfs://meta',
      12345n,
      TESTNET,
    ])
    expect(result.outputs.map(bytesOf)).toEqual([[NFT_MARK]])
  })

  test('fills in the id when the request leaves it empty', () => {
    getTransactionBINrepresentation(issuing(issuance('')), TESTNET, 7n, {
      chainTip: 900n,
    })

    expect(get_token_id.mock.calls[0][1]).toBe(900n)
    expect(encode_output_issue_nft.mock.calls[0][0]).toBe(DERIVED_ID)
    expect(encode_output_issue_nft.mock.calls[0][10]).toBe(900n)
  })

  test('refuses an id the inputs do not derive', () => {
    expect(() =>
      getTransactionBINrepresentation(
        issuing(issuance('tmltk1someoneelse')),
        TESTNET,
        1n,
      ),
    ).toThrow('The NFT token id does not match the transaction inputs')
    expect(encode_output_issue_nft).not.toHaveBeenCalled()
  })

  test('refuses two NFT issuances in one transaction', () => {
    expect(() =>
      getTransactionBINrepresentation(
        issuing(issuance(DERIVED_ID), issuance(DERIVED_ID)),
        TESTNET,
        1n,
      ),
    ).toThrow('Only one NFT can be issued per transaction')
    expect(get_token_id).not.toHaveBeenCalled()
  })

  test('derives no NFT id for a transaction that issues none', () => {
    const transfer = {
      type: 'Transfer',
      destination: OWNER,
      value: { type: 'Coin', amount: { atoms: '5', decimal: '0' } },
    }
    const deposit = { type: 'DataDeposit', data: 'note' }
    const result = getTransactionBINrepresentation(
      issuing(transfer, deposit),
      TESTNET,
      1n,
    )

    expect(get_token_id).not.toHaveBeenCalled()
    expect(encode_output_issue_nft).not.toHaveBeenCalled()
    expect(result.outputs.map(bytesOf)).toEqual([[0x70], [0xdd]])
  })
})

describe('getTransactionHEX spending a freshly issued NFT', () => {
  const NFT_ID =
    'tmltk1xvjg47rcn6j9afcpwzcv8rut5edys8yakgktrkjpzpw5ys83v4tqtqzrd4'
  const nftInput = {
    input: {
      index: 0,
      input_type: 'UTXO',
      source_id: SOURCE_ID,
      source_type: 'Transaction',
    },
    utxo: {
      type: 'IssueNft',
      token_id: NFT_ID,
      destination: OWNER,
      data: {
        ...NFT_DATA,
        name: text('VespaDog'),
        media_hash: { hex: '363333', string: '633' },
        creator: null,
      },
      value: {
        type: 'TokenV1',
        token_id: NFT_ID,
        amount: { atoms: '1', decimal: '1' },
      },
    },
  }

  test('commits to the NFT output it spends when signing', () => {
    const key = new Uint8Array([7])
    const hex = getTransactionHEX(
      {
        transactionBINrepresentation: {
          inputs: [new Uint8Array([0x10])],
          outputs: [new Uint8Array([0x71])],
        },
        transactionJSONrepresentation: {
          inputs: [nftInput],
          outputs: [],
        },
        addressesPrivateKeys: { [OWNER]: key },
      },
      TESTNET,
      500n,
      { pool_info: {}, order_info: {} },
    )

    const args = encode_output_issue_nft.mock.calls[0]
    expect(args.slice(0, 5)).toEqual([
      NFT_ID,
      OWNER,
      'VespaDog',
      'PPP',
      'Description',
    ])
    expect(bytesOf(args[5])).toEqual([0x36, 0x33, 0x33])
    expect(args.slice(6)).toEqual([
      null,
      'ipfs://media',
      'ipfs://icon',
      'ipfs://meta',
      500n,
      TESTNET,
    ])

    const witness = encode_witness.mock.calls[0]
    expect(witness[1]).toBe(key)
    expect(witness[2]).toBe(OWNER)
    expect(witness[4]).toEqual([1, NFT_MARK])
    expect(hex).toBe('1071ee')
  })

  test('still commits to a locked coin it spends', () => {
    const lockedInput = {
      input: nftInput.input,
      utxo: {
        type: 'LockThenTransfer',
        destination: OWNER,
        lock: { type: 'ForBlockCount', content: '7200' },
        value: { type: 'Coin', amount: { atoms: '5', decimal: '0' } },
      },
    }
    getTransactionHEX(
      {
        transactionBINrepresentation: {
          inputs: [new Uint8Array([0x10])],
          outputs: [new Uint8Array([0x70])],
        },
        transactionJSONrepresentation: { inputs: [lockedInput], outputs: [] },
        addressesPrivateKeys: { [OWNER]: new Uint8Array([7]) },
      },
      TESTNET,
      500n,
      { pool_info: {}, order_info: {} },
    )

    expect(encode_output_issue_nft).not.toHaveBeenCalled()
    expect(encode_witness.mock.calls[0][4]).toEqual([1, 0x7a])
  })
})

describe('getTransactionHEX signing a delegation withdrawal', () => {
  const DELEGATION_OWNER = 'tmt1qdelegationowner'
  const withdrawal = {
    input: {
      input_type: 'Account',
      account_type: 'DelegationBalance',
      delegation_id: 'tdelg1withdrawn',
      nonce: 0,
      amount: { atoms: '500000000000', decimal: '5' },
    },
  }
  const sign = (inputs) =>
    getTransactionHEX(
      {
        transactionBINrepresentation: {
          inputs: inputs.map((_, index) => new Uint8Array([0x10 + index])),
          outputs: [new Uint8Array([0x7a])],
        },
        transactionJSONrepresentation: {
          inputs,
          outputs: [
            {
              type: 'LockThenTransfer',
              destination: DELEGATION_OWNER,
              lock: { type: 'ForBlockCount', content: '7200' },
              value: { type: 'Coin', amount: { atoms: '5', decimal: '0' } },
            },
          ],
        },
        addressesPrivateKeys: {
          [DELEGATION_OWNER]: 'owner-key',
          [OWNER]: 'coin-key',
        },
      },
      TESTNET,
      500n,
      { pool_info: {}, order_info: {} },
    )

  test('signs the withdrawal with the delegation owner’s key', () => {
    sign([withdrawal])

    const [witness] = encode_witness.mock.calls
    expect(witness.slice(1, 3)).toEqual(['owner-key', DELEGATION_OWNER])
  })

  test('signs a coin spent beside it with the coin’s own key', () => {
    sign([withdrawal, coinInput])

    const [first, second] = encode_witness.mock.calls
    expect(first.slice(1, 3)).toEqual(['owner-key', DELEGATION_OWNER])
    expect(second.slice(1, 3)).toEqual(['coin-key', OWNER])
  })
})
