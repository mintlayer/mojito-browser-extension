import { buildAtomicDelegation } from './atomic'
import { describeWalletDelegation } from './capabilities'
import { readDelegationContext } from './core'
import { parseDelegationIntent } from './intent'
import { submitWalletDelegationOnce } from './relay'
import { createDelegationJournal } from './journal'

const mainnet = {
  kind: 'mainnet',
  genesisId: '2cf01f196066bb6f3a4856deb7999294ff520f633fe48e118e8044390e409870',
}
const testnet = {
  kind: 'testnet',
  genesisId: 'acf37a3f1745238c45db2e4a6e0f087989e4bfcc1c431dbe31028299f485cd97',
}
const mainPool =
  'mpool1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqd2ew4w'
const mainDelegation =
  'mdelg1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqut3aj8'
const owner = 'mtc1qy3rcsu4h04mg64v3mvlc79frsvsq7zmpqvr8vtw'
const change = 'mtc1qyx0458er9pf624h8qnxrfyufqm50y4jdqk0dml5'
const origin = 'https://explorer.mintlayer.org'
const intent = { network: mainnet, poolId: mainPool, amountAtoms: '100' }

test('one exact intent validator and journal accept Mainnet without accepting mixed genesis', () => {
  expect(parseDelegationIntent(intent)).toEqual(intent)
  expect(() =>
    parseDelegationIntent({
      ...intent,
      network: { kind: 'mainnet', genesisId: testnet.genesisId },
    }),
  ).toThrow('Invalid delegation network')
  expect(
    createDelegationJournal({
      intent,
      wallet: { accountId: 'wallet', origin },
      existingDelegationId: mainDelegation,
    }),
  ).toMatchObject({
    step: 'needs_review',
    mode: 'stake_existing',
    delegationId: mainDelegation,
  })
})

test('correct Mainnet discovery and signing permission are separately gated from Testnet', async () => {
  const info = {
    origin,
    grant: {
      network: 'mainnet',
      accountId: 'wallet',
      origin,
      genesisId: mainnet.genesisId,
      live: true,
    },
    wallet: {
      network: 'mainnet',
      accountId: 'wallet',
      verifiedGenesisId: mainnet.genesisId,
      unlocked: true,
    },
  }
  expect(
    describeWalletDelegation({ ...info, enabled: { testnet: true } }),
  ).toEqual({})
  expect(
    describeWalletDelegation({ ...info, enabled: { mainnet: true } }),
  ).toEqual({
    walletDelegation: {
      version: 1,
      method: 'delegate',
      amountUnit: 'atoms',
      chains: { mainnet: { genesisId: mainnet.genesisId } },
    },
  })
  const request = jest.fn()
  await expect(
    submitWalletDelegationOnce(
      { network: mainnet, signedHex: '01', txid: 'b'.repeat(64) },
      { request, enabled: { testnet: true } },
    ),
  ).rejects.toMatchObject({ code: 'DELEGATION_UNSUPPORTED' })
  expect(request).not.toHaveBeenCalled()
})

test('Mainnet Core preflight checks its genesis before wallet-private reads and never queries Testnet', async () => {
  const values = {
    '/chain/genesis': { block_id: mainnet.genesisId },
    '/chain/tip': { block_height: 101, block_id: 'b'.repeat(64) },
    [`/pool/${mainPool}`]: {
      pool_id: mainPool,
      staker_balance: { atoms: '10000000000000' },
    },
    '/feerate': '1000',
    [`/address/${owner}/delegations`]: [],
  }
  const base = 'https://mojito-api.mintlayer.org/mintlayer/mainnet'
  const request = jest.fn(async (url) => {
    expect(url.startsWith(base + '/')).toBe(true)
    const body = values[url.slice(base.length)]
    if (body === undefined) throw new Error('unexpected Core path')
    return { ok: true, json: async () => body }
  })
  await expect(
    readDelegationContext(
      intent,
      {
        grantNetwork: 'mainnet',
        walletNetwork: 'mainnet',
        grantGenesisId: mainnet.genesisId,
        walletAddresses: [owner],
      },
      request,
    ),
  ).resolves.toMatchObject({
    genesisId: mainnet.genesisId,
    candidates: [],
    feeRateAtomsPerKb: '1000',
  })
  expect(request.mock.calls[0][0]).toBe(`${base}/chain/genesis`)
})

test('the same atomic builder uses only a matching Mainnet codec and a Mainnet-owned change output', () => {
  const codec = {
    network: mainnet,
    input: () => Uint8Array.of(9),
    delegationId: () => mainDelegation,
    create: () => Uint8Array.of(1),
    stake: () => Uint8Array.of(2),
    change: () => Uint8Array.of(3),
    size: () => 11,
    transaction: () => Uint8Array.of(1),
    txid: () => 'a'.repeat(64),
  }
  const wallet = { receiving: [owner], change: [change] }
  const confirmedInputs = [
    {
      outpoint: {
        source_id: '1'.repeat(64),
        source_type: 'Transaction',
        index: 0,
      },
      utxo: {
        type: 'Transfer',
        destination: owner,
        value: { type: 'Coin', amount: { atoms: '150' } },
      },
    },
  ]
  const args = { intent, wallet, confirmedInputs, feeRateAtomsPerKb: '1000' }
  const built = buildAtomicDelegation(args, codec)
  expect(built.tx.JSONRepresentation.outputs.map((o) => o.type)).toEqual([
    'CreateDelegationId',
    'DelegateStaking',
    'Transfer',
  ])
  expect(built.tx.JSONRepresentation.outputs[1].delegation_id).toBe(
    mainDelegation,
  )
  expect(built.tx.JSONRepresentation.outputs[2]).toMatchObject({
    destination: change,
    value: { amount: { atoms: '39' } },
  })
  expect(() =>
    buildAtomicDelegation(args, { ...codec, network: testnet }),
  ).toThrow('Invalid wallet delegation codec network')
})
