import { LocalStorageService } from '@Storage'
import { EnvVars } from '@Constants'
import {
  broadcastTransaction,
  createMintlayerSdkProvider,
  getAllTokensData,
} from './Mintlayer'

jest.mock('src/utils/Constants/EnvironmentVars/EnvironmentVars', () => ({
  ...jest.requireActual('src/utils/Constants/EnvironmentVars/EnvironmentVars'),
  TESTNET_MINTLAYER_SERVICES_APP_KEY: `mlsk_app_ext_${'t'.repeat(42)}A`,
  MAINNET_MINTLAYER_SERVICES_APP_KEY: `mlsk_app_ext_${'m'.repeat(42)}A`,
  TESTNET_MINTLAYER_SERVERS: [
    'https://mojito-api.mintlayer.org/mintlayer/testnet',
  ],
  MAINNET_MINTLAYER_SERVERS: [
    'https://mojito-api.mintlayer.org/mintlayer/mainnet',
  ],
}))

const tip = 'a'.repeat(64)
const mockResponse = (json, status = 200) => ({
  ok: status < 300,
  status,
  json: async () => json,
  text: async () => JSON.stringify(json),
})
const originalFetch = global.fetch

beforeEach(() => {
  global.fetch = jest.fn()
})
afterEach(() => {
  global.fetch = originalFetch
  LocalStorageService.removeItem('networkType')
  jest.restoreAllMocks()
})

test.each([
  ['mainnet', 'testnet', 'https://api.services.mintlayer.org', 0],
  ['testnet', 'mainnet', 'https://testnet-api.services.mintlayer.org', 1],
])(
  'pins SDK startup and batches to %s even when settings say %s',
  async (network, ambient, origin, number) => {
    LocalStorageService.setItem('networkType', ambient)
    const provider = createMintlayerSdkProvider(network)
    global.fetch.mockResolvedValueOnce(
      mockResponse({ tip_height: 321, tip_id: tip }),
    )
    await expect(provider.getChainTip()).resolves.toEqual({
      block_height: 321,
      block_id: tip,
    })
    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      `${origin}/v1/chain/tip`,
      expect.objectContaining({
        method: 'GET',
        headers: {},
        redirect: 'error',
      }),
    )

    expect(() => provider.getAccountUtxos(['account'], 1 - number)).toThrow(
      'network',
    )
    global.fetch.mockResolvedValueOnce(
      mockResponse({ results: [{ address: 'account', data: [] }] }),
    )
    await expect(
      provider.getAccountUtxos(['account'], number),
    ).resolves.toEqual([])
    const key =
      network === 'testnet'
        ? EnvVars.TESTNET_MINTLAYER_SERVICES_APP_KEY
        : EnvVars.MAINNET_MINTLAYER_SERVICES_APP_KEY
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      `${origin}/v1/wallet/utxos`,
      expect.objectContaining({
        method: 'POST',
        credentials: 'omit',
        redirect: 'error',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: '{"addresses":["account"],"spendable_only":true}',
      }),
    )
  },
)

test('a known unsupported Mainnet read stays on its Mainnet backend without the key', async () => {
  LocalStorageService.setItem('networkType', 'testnet')
  global.fetch.mockResolvedValueOnce(mockResponse({ id: 'transaction' }))
  await createMintlayerSdkProvider('mainnet').getToken(tip)
  expect(global.fetch).toHaveBeenCalledTimes(1)
  expect(global.fetch).toHaveBeenCalledWith(
    `https://mojito-api.mintlayer.org/mintlayer/mainnet/token/${tip}`,
    expect.objectContaining({ headers: {} }),
  )
})

test('selecting Testnet Services never falls back to Lovelace for a missing read', async () => {
  LocalStorageService.setItem('networkType', 'mainnet')
  await expect(
    createMintlayerSdkProvider('testnet').getNft(tip),
  ).rejects.toThrow('not available on Testnet Services API')
  await expect(getAllTokensData('testnet')).rejects.toThrow(
    'not available on Testnet Services API',
  )
  expect(global.fetch).not.toHaveBeenCalled()
})

test.each([
  ['mainnet', 'testnet', 'https://api.services.mintlayer.org'],
  ['testnet', 'mainnet', 'https://testnet-api.services.mintlayer.org'],
])(
  'SDK reads raw transaction details anonymously on %s',
  async (network, ambient, origin) => {
    LocalStorageService.setItem('networkType', ambient)
    const data = { id: tip, confirmations: '12', inputs: [], outputs: [] }
    global.fetch.mockResolvedValueOnce(
      mockResponse({ results: [{ txid: tip, data }] }),
    )
    await expect(
      createMintlayerSdkProvider(network).getTransaction(tip),
    ).resolves.toEqual(data)
    expect(global.fetch).toHaveBeenCalledTimes(1)
    expect(global.fetch).toHaveBeenCalledWith(
      `${origin}/v1/wallet/transaction-details`,
      expect.objectContaining({
        method: 'POST',
        credentials: 'omit',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ txids: [tip] }),
      }),
    )
  },
)

test('a Testnet signed submit is never rerouted after a Services failure', async () => {
  LocalStorageService.setItem('networkType', 'mainnet')
  jest.spyOn(console, 'error').mockImplementation(() => {})
  global.fetch
    .mockResolvedValueOnce(
      mockResponse({ network: 'testnet', broadcast_enabled: true }),
    )
    .mockResolvedValueOnce(
      mockResponse({ error: { code: 'broadcast_disabled' } }, 503),
    )
  await expect(broadcastTransaction('Aa00', 'testnet')).rejects.toThrow(
    'submission is disabled',
  )
  expect(global.fetch).toHaveBeenCalledTimes(2)
  expect(global.fetch).toHaveBeenNthCalledWith(
    1,
    'https://testnet-api.services.mintlayer.org/v1/meta',
    expect.objectContaining({ method: 'GET', headers: {} }),
  )
  expect(global.fetch).toHaveBeenNthCalledWith(
    2,
    'https://testnet-api.services.mintlayer.org/v1/wallet/transactions',
    expect.objectContaining({ body: '{"transaction":"Aa00"}' }),
  )
})

test('Mainnet always uses its existing preselected submit route', async () => {
  global.fetch.mockResolvedValueOnce(mockResponse({ tx_id: tip }))
  await expect(broadcastTransaction('Aa00', 'mainnet')).resolves.toContain(tip)
  expect(global.fetch).toHaveBeenCalledTimes(1)
  expect(global.fetch).toHaveBeenCalledWith(
    'https://mojito-api.mintlayer.org/mintlayer/mainnet/transaction',
    expect.objectContaining({ body: 'Aa00', headers: {} }),
  )
})
