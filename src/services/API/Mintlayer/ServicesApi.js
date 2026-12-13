const ORIGINS = new Map([
  ['mainnet', 'https://api.services.mintlayer.org'],
  ['testnet', 'https://testnet-api.services.mintlayer.org'],
])

const MAX_BATCH = 100
const MAX_TRANSACTION_BATCH = 20
const HEX_ID = /^[0-9a-f]{64}$/
const APP_KEY = /^mlsk_app_ext_[A-Za-z0-9_-]{43}$/

export const isServicesAppKey = (key) => APP_KEY.test(key)

export const unavailableTestnetRead = () =>
  new Error('This wallet read is not available on Testnet Services API')

const legacyRead = (network) => {
  if (network === 'testnet') throw unavailableTestnetRead()
  return null
}

const missingResult = () => new Error('Invalid Services API wallet result')
const isAmount = (data) =>
  typeof data?.atoms === 'string' && /^[0-9]+$/.test(data.atoms)

const accountSummary = (account) => {
  const { coin_balance, locked_coin_balance, tokens, transaction_history } =
    account
  if (
    !isAmount(coin_balance) ||
    !isAmount(locked_coin_balance) ||
    !Array.isArray(tokens) ||
    !Array.isArray(transaction_history)
  )
    throw missingResult()
  const unused =
    coin_balance.atoms === '0' &&
    locked_coin_balance.atoms === '0' &&
    tokens.length === 0 &&
    transaction_history.length === 0
  return { ...account, unused }
}

const utxos = (data) => {
  if (!Array.isArray(data)) throw missingResult()
  return data
}

const rawTransaction = (data, txid) => {
  if (
    data.id !== txid ||
    !Array.isArray(data.inputs) ||
    !Array.isArray(data.outputs)
  ) {
    throw missingResult()
  }
  return data
}

const TYPES = new Map([
  [
    '/transaction/:txid',
    [
      'transaction-details',
      'txids',
      'txid',
      {},
      rawTransaction,
      { limit: MAX_TRANSACTION_BATCH, anonymous: true },
    ],
  ],
  [
    '/address/:address',
    ['accounts', 'addresses', 'address', {}, accountSummary],
  ],
  [
    '/address/:address/all-utxos',
    ['utxos', 'addresses', 'address', { spendable_only: false }, utxos],
  ],
  [
    '/address/:address/spendable-utxos',
    ['utxos', 'addresses', 'address', { spendable_only: true }, utxos],
  ],
  [
    '/address/:address/delegations',
    [
      'batch-data',
      'addresses',
      'address',
      { include: ['delegations'] },
      (data) => {
        if (!Array.isArray(data.delegations))
          throw new Error('Invalid Services API delegation results')
        return data.delegations
      },
    ],
  ],
  [
    '/delegation/:address',
    ['delegation-details', 'delegation_ids', 'delegation_id'],
  ],
  ['/pool/:address', ['pools', 'pool_ids', 'pool_id']],
  ['/block/:address', ['blocks', 'block_ids', 'block_id']],
  [
    '/chain/:address',
    [
      'block-hashes',
      'heights',
      'height',
      {},
      ({ block_id }) => {
        if (!HEX_ID.test(block_id)) throw missingResult()
        return block_id
      },
    ],
  ],
  ['/order/:hash', ['orders', 'order_ids', 'order_id']],
])

// These v2 reads have no equivalent v1 contract; never turn a Services error
// into a fallback. In particular, the tracked DEX registry is not the legacy
// all-tradable-token catalog, and /wallet/transactions is a write, not a lookup.
const LEGACY_TYPES = new Set(['/token/:tokenId', '/nft/:tokenId'])
const LEGACY_READ =
  /^\/(?:token\/[^/]+|nft\/[^/]+|order|pool\/[^/]+\/delegations|address\/[^/]+\/token-authority)$/

const routeForRead = (endpoint) => {
  for (const route of TYPES.keys()) {
    const pattern = route.replace(/:(?:address|hash|txid)/g, '([^/]+)')
    const match = new RegExp(`^${pattern}$`).exec(endpoint)
    if (match) return { type: route, ids: [decodeURIComponent(match[1])] }
  }
  throw new Error('Unsupported Mintlayer API route')
}

const normalizeId = (key, id) => {
  if (key === 'txids') {
    const txid = typeof id === 'string' ? id.toLowerCase() : ''
    if (!HEX_ID.test(txid)) throw new Error('Invalid Mintlayer transaction ID')
    return txid
  }
  if (key !== 'heights') {
    if (typeof id !== 'string' || !id)
      throw new Error('Invalid Mintlayer lookup id')
    return id
  }
  const height = typeof id === 'string' && /^[0-9]+$/.test(id) ? Number(id) : id
  if (!Number.isSafeInteger(height) || height < 0)
    throw new Error('Invalid Mintlayer block height')
  return height
}

const lookup = async (type, ids, send) => {
  const route = TYPES.get(type)
  if (!route) throw new Error('Unsupported Mintlayer API route')
  const [
    path,
    key,
    idField,
    settings,
    normalize = (value) => value,
    policy = {},
  ] = route
  const { limit = MAX_BATCH, anonymous = false } = policy
  const keys = ids.map((id) => normalizeId(key, id))
  const output = []
  for (let start = 0; start < keys.length; start += limit) {
    const batch = keys.slice(start, start + limit)
    const { results } = await send(
      `/wallet/${path}`,
      { [key]: batch, ...settings },
      anonymous,
    )
    if (!Array.isArray(results) || results.length !== batch.length)
      throw missingResult()
    for (let i = 0; i < batch.length; i++) {
      const row = results[i]
      if (
        row?.[idField] !== batch[i] ||
        (row.data != null && row.error != null)
      )
        throw missingResult()
      if (row.error) {
        const code =
          typeof row.error.code === 'string' ? row.error.code : 'unavailable'
        throw new Error(`Services API wallet result failed: ${code}`)
      }
      if (!row.data || typeof row.data !== 'object') throw missingResult()
      output.push(normalize(row.data, batch[i]))
    }
  }
  return output
}

export async function requestServices({
  network,
  key,
  endpoint,
  body,
  request,
}) {
  const origin = ORIGINS.get(network)
  if (!origin) throw new Error('Unknown Mintlayer network')
  if (!isServicesAppKey(key))
    throw new Error('Invalid Services API extension app key')
  const send = async (path, payload = null, anonymous = false) =>
    JSON.parse(
      await request(
        `${origin}/v1${path}`,
        payload === null ? null : JSON.stringify(payload),
        payload === null
          ? {}
          : {
              ...(!anonymous ? { Authorization: `Bearer ${key}` } : {}),
              'Content-Type': 'application/json',
            },
      ),
    )

  if (endpoint === '/chain/tip') {
    const { tip_height, tip_id } = await send('/chain/tip')
    if (
      !Number.isSafeInteger(tip_height) ||
      tip_height < 0 ||
      !HEX_ID.test(tip_id)
    ) {
      throw new Error('Invalid Services API chain tip')
    }
    return JSON.stringify({ block_height: tip_height, block_id: tip_id })
  }
  if (endpoint === '/transaction') {
    if (network === 'mainnet') return null
    if (typeof body !== 'string' || !/^(?:[0-9a-fA-F]{2})+$/.test(body)) {
      throw new Error('Expected signed Mintlayer transaction hex')
    }
    // Check the live switch without attaching either the key or the signed
    // bytes. A disabled/misrouted service is not a reason to relay elsewhere.
    const meta = await send('/meta')
    if (meta.network !== network)
      throw new Error('Mintlayer Services API network mismatch')
    if (meta.broadcast_enabled !== true) {
      throw new Error(
        'Mintlayer transaction submission is disabled on this network',
      )
    }
    const { txid } = await send('/wallet/transactions', { transaction: body })
    if (!HEX_ID.test(txid))
      throw new Error('Invalid Services API broadcast receipt')
    return JSON.stringify({ tx_id: txid })
  }
  if (endpoint === '/batch') {
    const { type, ids, network: batchNetwork } = JSON.parse(body)
    if (batchNetwork !== (network === 'testnet' ? 1 : 0))
      throw new Error('Mismatched Mintlayer batch network')
    if (LEGACY_TYPES.has(type)) return legacyRead(network)
    if (!Array.isArray(ids)) throw new Error('Invalid Mintlayer batch ids')
    const results = (await lookup(type, ids, send)).flat()
    return JSON.stringify({ results })
  }
  if (endpoint === '/feerate') {
    const { feerate } = await send('/wallet/feerate', {})
    if (typeof feerate !== 'string' || !/^[0-9]+$/.test(feerate))
      throw new Error('Invalid Services API fee rate')
    return JSON.stringify(feerate)
  }
  const orderPair = /^\/order\/pair\/([^/]+)$/.exec(endpoint)
  if (orderPair) {
    const pair = decodeURIComponent(orderPair[1])
    const response = await send('/wallet/order-pairs', { pair })
    if (response.pair !== pair || !Array.isArray(response.orders))
      throw missingResult()
    return JSON.stringify(response.orders)
  }
  if (LEGACY_READ.test(endpoint)) return legacyRead(network)
  const { type, ids } = routeForRead(endpoint)
  const [data] = await lookup(type, ids, send)
  return JSON.stringify(data)
}
