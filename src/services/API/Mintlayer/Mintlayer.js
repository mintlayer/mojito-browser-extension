import { EnvVars } from '@Constants'
import { isAbortError } from 'src/utils/Helpers/AbortError/AbortError'
import { LocalStorageService } from '@Storage'
import { AppInfo } from '@Constants'
import { requestServices, unavailableTestnetRead } from './ServicesApi'

const MINTLAYER_ENDPOINTS = {
  GET_ADDRESS_DATA: '/address/:address',
  GET_TRANSACTION_DATA: '/transaction/:txid',
  GET_ADDRESS_UTXO: '/address/:address/all-utxos',
  GET_ADDRESS_SPENDABLE_UTXO: '/address/:address/spendable-utxos',
  POST_TRANSACTION: '/transaction',
  GET_FEES_ESTIMATES: '/feerate',
  GET_ADDRESS_DELEGATIONS: '/address/:address/delegations',
  GET_DELEGATION: '/delegation/:address',
  GET_CHAIN_TIP: '/chain/tip',
  GET_BLOCK_HASH: '/chain/:address',
  GET_BLOCK_DATA: '/block/:address',
  GET_POOL_DATA: '/pool/:address',
  GET_NFT: '/nft/:tokenId',
  GET_ORDER_DATA: '/order/:hash',
  GET_TOKEN: '/token/:tokenId',
  GET_ORDERS_PAIR: '/order/pair/:pair',
  POST_BATCH: '/batch',
  GET_BATCH_DEX_TOKENS: '/batch/dex_tokens',
}

const REQUEST_TIMEOUT_MS = 15000

const abortControllers = new Set()

// Server fallback chain for the active network. Deliberately does NOT honor
// any localStorage 'customAPIServers' override: an unvalidated entry would
// silently redirect every request — including transaction broadcasts — to an
// arbitrary endpoint serving spoofed UTXOs/fees.
const getMintlayerServers = (networkType) =>
  networkType === AppInfo.NETWORK_TYPES.TESTNET
    ? EnvVars.TESTNET_MINTLAYER_SERVERS
    : EnvVars.MAINNET_MINTLAYER_SERVERS

const getNetwork = (forced) => {
  const network =
    forced ??
    LocalStorageService.getItem('networkType') ??
    AppInfo.NETWORK_TYPES.MAINNET
  if (network !== 'mainnet' && network !== 'testnet')
    throw new Error('Unknown Mintlayer network')
  return network
}

const getServicesAppKey = (network) =>
  network === 'testnet'
    ? EnvVars.TESTNET_MINTLAYER_SERVICES_APP_KEY
    : EnvVars.MAINNET_MINTLAYER_SERVICES_APP_KEY

const servicesError = (status, body) => {
  switch (body?.error?.code) {
    case 'broadcast_disabled':
      return new Error(
        'Mintlayer transaction submission is disabled on this network',
      )
    case 'invalid_api_key':
      return new Error('Mintlayer Services API did not accept the app key')
    case 'rate_limited':
      return new Error(
        'Mintlayer Services API rate limit exceeded; try again later',
      )
    default:
      return new Error(`Mintlayer Services API request failed (HTTP ${status})`)
  }
}

const requestMintlayer = async (
  url,
  body = null,
  request = fetch,
  { headers = {}, services = false } = {},
) => {
  const method = body ? 'POST' : 'GET'
  const preventRedirect =
    services || (method === 'POST' && url.endsWith('/transaction'))
  const controller = new AbortController()
  abortControllers.add(controller)

  try {
    const result = await request(url, {
      method,
      body,
      headers,
      ...(preventRedirect ? { redirect: 'error', credentials: 'omit' } : {}),
      ...(services ? { cache: 'no-store' } : {}),
      // Wire the signal: without it cancelAllRequests() aborts nothing and
      // stale responses land after a network switch. The timeout releases
      // hung connections so tryServers can advance to the next server.
      signal: AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ]),
    })
    if (!result.ok) {
      // The error body is not guaranteed to be JSON with a string `error`
      // field (502 HTML pages, etc.) — never let the parser mask the HTTP
      // failure.
      let errorBody = null
      try {
        errorBody = await result.json()
      } catch {
        errorBody = null
      }
      if (services) throw servicesError(result.status, errorBody)
      const message =
        typeof errorBody?.error === 'string' ? errorBody.error : ''

      if (message === 'Address not found') {
        return Promise.resolve(
          JSON.stringify({
            unused: true,
            coin_balance: 0,
            transaction_history: [],
          }),
        )
      }

      // handle RPC error
      if (
        message.includes(
          'Mempool error: Transaction does not pay sufficient fees to be relayed',
        )
      ) {
        const errorMessage = message
          .split('Mempool error: ')[1]
          .split(')')[0]
          .replace('(tx_fee:', '. estimated fee')
          .replace('min_relay_fee:', 'minimum fee')
        throw new Error(errorMessage)
      }

      // handle RPC error
      if (message.includes('Mempool error:')) {
        const errorMessage = message.split('Mempool error: ')[1].split('(')[0]
        throw new Error(errorMessage)
      }

      throw new Error('Request not successful')
    }
    const content = await result.text()
    return Promise.resolve(content)
  } catch (error) {
    // Superseded requests (network switch, refresh) abort by design —
    // not an API failure. Callers still receive the throw and decide.
    if (!isAbortError(error)) console.error(error)
    throw error
  } finally {
    abortControllers.delete(controller)
  }
}

export const batchRequestMintlayer = async ({ ids, type, network }) => {
  if (!ids || !ids.length) {
    return []
  }
  // Capture the chain once for both the URL and the legacy batch selector.
  const networkType = getNetwork(network)

  const response = await tryServers(
    MINTLAYER_ENDPOINTS.POST_BATCH,
    JSON.stringify({
      ids,
      type,
      network: networkType === AppInfo.NETWORK_TYPES.MAINNET ? 0 : 1,
    }),
    networkType,
    { 'Content-Type': 'application/json' },
  )

  const json = JSON.parse(response)
  const results = (json.results ?? []).flat()
  return results
}

const tryServers = async (
  endpoint,
  body = null,
  forceNetwork,
  headers = {},
) => {
  const networkType = getNetwork(forceNetwork)
  const key = getServicesAppKey(networkType)
  // Mainnet submits never enter the v1 transport: its public relay is disabled.
  const mainnetSubmit = networkType === 'mainnet' && endpoint === '/transaction'
  if (key && !mainnetSubmit) {
    const response = await requestServices({
      network: networkType,
      key,
      endpoint,
      body,
      request: (url, payload, headers) =>
        requestMintlayer(url, payload, fetch, { headers, services: true }),
    })
    if (response !== null) return response
  }
  const servers = getMintlayerServers(networkType)
  if (!servers?.length)
    throw new Error('No Mintlayer API configured for this network')
  // A timeout/rejection does not tell us if an earlier server already relayed a
  // signed transaction. Submit only to the preselected endpoint, once.
  const combinedMintlayerServers =
    endpoint === '/transaction' ? servers.slice(0, 1) : servers
  for (let i = 0; i < combinedMintlayerServers.length; i++) {
    try {
      const response = await requestMintlayer(
        combinedMintlayerServers[i] + endpoint,
        body,
        fetch,
        { headers },
      )
      return response
    } catch (error) {
      // A cancelled request must not be resurrected against the next server.
      if (isAbortError(error)) throw error
      console.warn(
        `${combinedMintlayerServers[i] + endpoint} request failed: `,
        error,
      )
      if (i === combinedMintlayerServers.length - 1) {
        throw error
      }
    }
  }
}

const getAddressData = (address, network) => {
  const data = tryServers(
    MINTLAYER_ENDPOINTS.GET_ADDRESS_DATA.replace(
      ':address',
      encodeURIComponent(address),
    ),
    null,
    network,
  )
  return data
}

// Failures are rethrown: an offline wallet must surface fetchError in the
// provider instead of rendering a 0.00 balance that reads as "funds gone".
const getAddressBalance = async (address) => {
  const response = await getAddressData(address)
  const data = JSON.parse(response)
  const balance = {
    balanceInAtoms:
      data && data.coin_balance && data.coin_balance.atoms
        ? data.coin_balance.atoms
        : 0,
  }
  const balanceLocked = {
    balanceInAtoms:
      data && data.locked_coin_balance && data.locked_coin_balance.atoms
        ? data.locked_coin_balance.atoms
        : 0,
  }
  return { balance, balanceLocked }
}

// Sums atom strings with BigInt math: values above 2^53 keep their
// precision and non-numeric atom strings cannot poison the total.
const sumAtomStrings = (values) =>
  values.reduce((total, value) => {
    const atoms = String(value ?? '').trim()
    return /^-?\d+$/.test(atoms) ? total + BigInt(atoms) : total
  }, 0n)

export const getWalletBalance = async (addresses) => {
  const balancePromises = addresses.map((address) => getAddressBalance(address))
  const balances = await Promise.all(balancePromises)
  const totalBalance = {
    balanceInAtoms: Number(
      sumAtomStrings(balances.map((entry) => entry.balance.balanceInAtoms)),
    ),
  }
  const lockedBalance = {
    balanceInAtoms: Number(
      sumAtomStrings(
        balances.map((entry) => entry.balanceLocked.balanceInAtoms),
      ),
    ),
  }
  return { totalBalance, lockedBalance }
}

const getAddressTransactionIds = async (address) => {
  const response = await getAddressData(address)
  const data = JSON.parse(response)
  return data.transaction_history
}

const getWalletTransactionIds = async (addresses) => {
  const receivingTransactionsPromises = addresses.map((address) =>
    getAddressTransactionIds(address),
  )
  const receivingTransactions = await Promise.all(receivingTransactionsPromises)
  return receivingTransactions.flat()
}

const getWalletTransactions = async (addresses) => {
  const txids = await getWalletTransactionIds(addresses)
  const transactionsPromises = txids.map((txid) => getTransactionData(txid))
  const transactionsData = await Promise.all(transactionsPromises)
  return transactionsData
}

const getTransactionData = async (txid) => {
  try {
    const responce = await tryServers(
      MINTLAYER_ENDPOINTS.GET_TRANSACTION_DATA.replace(
        ':txid',
        encodeURIComponent(txid),
      ),
    )
    const data = JSON.parse(responce)
    return { txid, ...data }
  } catch (error) {
    console.warn(`Failed to get data for transaction ${txid}: `, error)
    throw error
  }
}

const getAddressTransactions = async (address) => {
  try {
    const txids = await getAddressTransactionIds(address)
    const transactionsPromises = txids.map((txid) => getTransactionData(txid))
    const transactionsData = await Promise.all(transactionsPromises)
    return transactionsData
  } catch (error) {
    console.error('Failed to get data for transactions: ', error)
    throw error
  }
}

const getAddressUtxo = (address) =>
  tryServers(
    MINTLAYER_ENDPOINTS.GET_ADDRESS_UTXO.replace(
      ':address',
      encodeURIComponent(address),
    ),
  )

const getWalletUtxos = (addresses) => {
  const utxosPromises = addresses.map((address) => getAddressUtxo(address))
  return Promise.all(utxosPromises)
}

const getAddressSpendableUtxo = (address) =>
  tryServers(
    MINTLAYER_ENDPOINTS.GET_ADDRESS_SPENDABLE_UTXO.replace(
      ':address',
      encodeURIComponent(address),
    ),
  )

const getWalletSpendableUtxos = (addresses) => {
  const utxosPromises = addresses.map((address) =>
    getAddressSpendableUtxo(address),
  )
  return Promise.all(utxosPromises)
}

const getTokenById = async (tokenId) => {
  try {
    const response = await tryServers(
      MINTLAYER_ENDPOINTS.GET_TOKEN.replace(
        ':tokenId',
        encodeURIComponent(tokenId),
      ),
    )
    return JSON.parse(response)
  } catch (error) {
    console.error(`Failed to fetch data for token ${tokenId}:`, error)
    throw error
  }
}

const getTokensData = async (tokens) => {
  const tokensData = {}
  tokens.forEach((token) => {
    tokensData[token] = {}
  })

  const tokensPromises = tokens.map(async (token) => {
    try {
      const text = await tryServers(`/token/${encodeURIComponent(token)}`)
      const data = await JSON.parse(text)
      tokensData[token] = data
    } catch (error) {
      console.error(`Failed to fetch data for token ${token}:`, error)
    }
  })

  await Promise.allSettled(tokensPromises)
  return tokensData
}

const getNftsData = async (tokens) => {
  const tokensData = {}
  const excludedTokenIds = {} // to send tokens that had zero decimal and 1/1 atoms/decimals value (which is looks like NFT)
  tokens.forEach((token) => {
    tokensData[token] = {}
  })

  const tokensPromises = tokens.map(async (token) => {
    try {
      const text = await tryServers(`/nft/${encodeURIComponent(token)}`)
      const data = await JSON.parse(text)
      tokensData[token] = data
    } catch (error) {
      if (error.message.includes('Request not successful')) {
        excludedTokenIds[token] = 1
      }
      console.error(`Failed to fetch data for token ${token}:`, error)
    }
  })

  await Promise.allSettled(tokensPromises)
  return { tokensData, excludedTokenIds }
}

// Mintlayer tokens carry no on-chain icon: the token points at a metadata
// document (metadata_uri, usually ipfs://) whose JSON holds the icon under
// `tokenIcon` (also tolerate `icon_uri`/`icon`). The icon itself is often an
// ipfs:// uri again (or a gateway-hosted https spelling of one).
// The raw ipfs:// scheme is never fetched or rendered: every uri is mapped
// to one of these gateways. Public gateway availability varies per network
// and providers have multi-hour outages (2026-09-09: ipfs.io hung,
// dweb.link answered 429 with its service-worker-only migration notice,
// w3s.link 301'd straight into dweb.link), so the list is ordered
// verified-working first and all of them are RACED in parallel — the first
// usable JSON wins and a dead gateway loses the race without adding serial
// latency.
const IPFS_GATEWAYS = [
  'https://gateway.pinata.cloud/ipfs',
  'https://4everland.io/ipfs',
  'https://ipfs.io/ipfs',
]
// Token metadata is issuer-controlled: only ipfs:// metadata documents are
// resolved (through the fixed gateway list) and only first-party-resolved
// icons are returned (explorer proxy first, fixed gateway race as fallback).
// Arbitrary https/http metadata or icon urls would turn token issuance into
// a request-forgery/tracking vector from the wallet UI.
const isAllowedIpfsUri = (uri) =>
  typeof uri === 'string' && uri.startsWith('ipfs://')

// The hosts above, for recognizing https:// spellings of ipfs content in
// issuer-controlled icon fields.
const IPFS_GATEWAY_HOSTS = new Set(
  IPFS_GATEWAYS.map((gateway) => new URL(gateway).host),
)

const NEGATIVE_CACHE_TTL_MS = 5 * 60 * 1000
// Client-side backstop applied to issuer image bytes on every leg (proxy
// and public gateway race); both buffer fully before rejecting. The
// explorer proxy contract itself serves PNG/JPEG/WebP ≤1MB — the wider 5MB
// cap only bounds what the fallback gateway leg may buffer.
const ICON_MAX_BYTES = 5 * 1024 * 1024
// Issuer-controlled metadata documents are tiny JSON (name, ticker, icon
// pointers) — real ones sit far below 256KB. The cap bounds ingest AND
// retention of every raced leg: an over-cap document fails its gateway leg
// exactly like a dead gateway (see readMetadataTextCapped: rejected on
// content-length before download, cut off mid-stream when headerless), and
// when every leg exceeds the cap the lookup is a failed lookup, which is
// negative-cached with the TTL below. Measured on the decoded text (UTF-16
// code units — the string actually retained in memory); the same budget is
// applied to wire bytes via the content-length pre-check.
const METADATA_MAX_BYTES = 256 * 1024
// metadata uri -> { value: blobUrl, expires? } (negative entries carry a TTL)
const tokenIconCache = new Map()
// metadata uri -> parsed JSON. Ipfs content is content-addressed, so a
// resolved metadata document never needs to be fetched again. The Map is
// bounded (see setBounded/getCachedMetadata): a session-long unbounded Map
// would let the wallet retain every issuer document it ever displayed.
const metadataCache = new Map()
// metadata uri -> { value: null, expires } — failed (null) lookups, same
// shape and TTL as the tokenIconCache negatives. Every leg having failed
// (HTTP errors, timeouts, size cap) is futile to re-race: ipfs content is
// content-addressed, a dead document stays dead for the TTL window.
const failedMetadataCache = new Map()
// Session bound shared by the metadata-uri-keyed Maps: 500 entries keeps
// worst-case retention at ~500 × METADATA_MAX_BYTES and stops unbounded
// growth across every token the wallet ever displays.
const METADATA_CACHE_MAX_ENTRIES = 500

// Bounded insert for insertion-ordered Maps: evict the oldest entry before
// setting, so no collection can grow past maxEntries. delete-then-set also
// moves an existing key to the newest slot.
const setBounded = (map, key, value, maxEntries) => {
  map.delete(key)
  while (map.size >= maxEntries) {
    map.delete(map.keys().next().value)
  }
  map.set(key, value)
}

// Metadata cache read with an LRU touch: re-inserting the entry moves it
// to the newest slot, so eviction drops the least-RECENTLY-used document,
// not a merely old-but-hot one.
const getCachedMetadata = (metadataUri) => {
  const cached = metadataCache.get(metadataUri)
  if (cached !== undefined) {
    metadataCache.delete(metadataUri)
    metadataCache.set(metadataUri, cached)
  }
  return cached
}

// First failed lookup per uri is logged once (bounded Map, see setBounded)
// so a dead gateway does not spam the console every refresh cycle.
const failedLookupsLogged = new Map()
const logFailedMetadataLookup = (metadataUri) => {
  if (failedLookupsLogged.has(metadataUri)) return
  setBounded(failedLookupsLogged, metadataUri, true, METADATA_CACHE_MAX_ENTRIES)
  console.error(
    `Failed to resolve usable token metadata from the gateways: ${metadataUri}`,
  )
}

// fetchJsonWithGatewayFallback resolves Promise.any over parallel gateway
// requests: ANY 200-with-parseable-JSON response wins — a captive portal or
// a gateway error page can answer first. Only docs naming at least one
// recognized metadata field count as content; junk is not cached (a
// permanent metadataCache entry would poison icon resolution for the whole
// session) and is retried on the next refresh. Every leg is byte-budgeted
// (readMetadataTextCapped): an honestly-announced over-cap document is
// rejected before its body is downloaded, a headerless one is cut off
// mid-stream.
const METADATA_FIELDS = [
  'tokenIcon',
  'icon_uri',
  'icon',
  'name',
  'token_ticker',
  'ticker',
  'symbol',
  'description',
]
const isPlausibleTokenMetadata = (metadata) =>
  metadata !== null &&
  typeof metadata === 'object' &&
  !Array.isArray(metadata) &&
  METADATA_FIELDS.some((field) => field in metadata)

// Reads a metadata response body under a hard BYTE budget:
// 1. The content-length header is bytes and is checked BEFORE any body
//    transfer — an honestly-announced over-cap document costs a header
//    round-trip, not a download. (Wire bytes ≥ decoded UTF-16 units, so
//    the byte pre-check is the strict one; the unit backstop below can
//    only re-confirm it.)
// 2. Headerless responses stream through a cumulative byte budget: past
//    the budget the reader is cancelled — the connection is dropped, not
//    drained — and the leg fails like any dead gateway.
// 3. The decoded text is re-checked in UTF-16 code units (the string
//    actually retained) so a lying short header, or a runtime with no
//    streaming body, cannot smuggle an oversized string through.
const readMetadataTextCapped = async (response, maxBytes) => {
  const contentLength = Number(response.headers?.get?.('content-length'))
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new Error(`Metadata too large: content-length ${contentLength}`)
  }
  const reader = response.body?.getReader?.()
  if (!reader) {
    // No streaming body available (mocked/exotic responses): buffer fully
    // and let the code-unit backstop below decide.
    const buffered = await response.text()
    if (buffered.length > maxBytes) {
      throw new Error('Metadata too large')
    }
    return buffered
  }
  const decoder = new TextDecoder()
  let received = 0
  let text = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    received += value.byteLength
    if (received > maxBytes) {
      await reader.cancel?.()
      throw new Error('Metadata too large')
    }
    text += decoder.decode(value, { stream: true })
  }
  text += decoder.decode()
  if (text.length > maxBytes) {
    throw new Error('Metadata too large')
  }
  return text
}

const fetchJsonWithGatewayFallback = async (metadataUri) => {
  const candidates = IPFS_GATEWAYS.map(
    (gateway) => `${gateway}/${metadataUri.slice('ipfs://'.length)}`,
  )

  const attempts = candidates.map(async (candidate) => {
    // Timeout: this runs inside the wallet data refresh and gateways can
    // hang — never block the whole refresh on an icon.
    const response = await fetch(candidate, {
      signal: AbortSignal.timeout(10000),
    })
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }
    const text = await readMetadataTextCapped(response, METADATA_MAX_BYTES)
    return JSON.parse(text)
  })

  try {
    return await Promise.any(attempts)
  } catch {
    return null
  }
}

// Races the gateways for the icon BYTES and returns an in-memory object
// URL. Once fetched, the icon never touches a gateway again — it renders
// from the blob, so the periodic refresh stops hammering public gateways
// (they rate-limit aggressively).
// Only ever called with ipfs:// uris (see toAllowedIconIpfsUri and
// resolveNftImage's entry check): gateway hosts are wallet-fixed, so no
// issuer input can choose the fetch target here.
const fetchIconBlobUrl = async (iconUri) => {
  const candidates = IPFS_GATEWAYS.map(
    (gateway) => `${gateway}/${iconUri.slice('ipfs://'.length)}`,
  )

  const attempts = candidates.map(async (candidate) => {
    const response = await fetch(candidate, {
      signal: AbortSignal.timeout(10000),
    })
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }
    const type = response.headers?.get?.('content-type') || ''
    if (type && !type.startsWith('image/')) {
      throw new Error(`Not an image: ${type}`)
    }
    const blob = await response.blob()
    if (blob.size > ICON_MAX_BYTES) {
      throw new Error('Icon too large')
    }
    return URL.createObjectURL(blob)
  })

  try {
    return await Promise.any(attempts)
  } catch {
    return null
  }
}

// Issuer-supplied icon field → the ipfs:// uri the resolver may fetch, or
// null. ipfs:// passes through; an https url on one of the wallet's own ipfs
// gateways is a gateway spelling of ipfs content and is converted
// (https://ipfs.io/ipfs/Qm… ⇔ ipfs://Qm…). Everything else — most
// importantly an arbitrary https origin — is rejected without any network
// request: displaying a token must never make the wallet fetch an
// attacker-chosen url.
const toAllowedIconIpfsUri = (raw) => {
  if (isAllowedIpfsUri(raw)) return raw
  if (typeof raw !== 'string' || !raw.startsWith('https://')) return null
  let url
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (!IPFS_GATEWAY_HOSTS.has(url.host)) return null
  if (!url.pathname.startsWith('/ipfs/')) return null
  const cidPath = url.pathname.slice('/ipfs/'.length)
  return cidPath ? `ipfs://${cidPath}` : null
}

const resolveTokenIcon = async (metadataUri, networkType) => {
  if (!isAllowedIpfsUri(metadataUri)) return undefined
  // Same invariant as the image legs: the issuer-controlled remainder of
  // ipfs://... must be a safe cid path. '../' segments normalize at fetch
  // resolution (ipfs://a/../../x reaches https://gateway/x), which would
  // let the issuer shape arbitrary paths on the fixed gateway hosts.
  if (!isSafeCidPath(metadataUri.slice('ipfs://'.length))) return undefined

  const cached = tokenIconCache.get(metadataUri)
  if (cached) {
    // Negative entries carry a TTL; positive results are permanent.
    if (cached.expires && cached.expires < Date.now()) {
      tokenIconCache.delete(metadataUri)
    } else {
      return cached.value ?? undefined
    }
  }

  const failedMetadata = failedMetadataCache.get(metadataUri)
  if (failedMetadata) {
    // Negative entries carry a TTL; expiry drops the entry so the gateways
    // are re-raced instead of short-circuiting forever.
    if (failedMetadata.expires && failedMetadata.expires < Date.now()) {
      failedMetadataCache.delete(metadataUri)
    } else {
      return undefined
    }
  }

  const metadata =
    getCachedMetadata(metadataUri) ??
    (await fetchJsonWithGatewayFallback(metadataUri))
  if (metadata === null) {
    // Every gateway leg failed (HTTP error, timeout, size cap): the race
    // is futile for the TTL window — ipfs content is content-addressed, a
    // dead document stays dead — so the failure is negative-cached like a
    // definitive no-icon answer instead of re-raced on every refresh.
    setBounded(
      failedMetadataCache,
      metadataUri,
      { value: null, expires: Date.now() + NEGATIVE_CACHE_TTL_MS },
      METADATA_CACHE_MAX_ENTRIES,
    )
    logFailedMetadataLookup(metadataUri)
    return undefined
  }
  if (!isPlausibleTokenMetadata(metadata)) {
    // The race winner was junk JSON (captive portal / gateway error page
    // answering 200): log once per uri, do NOT cache — a junk winner must
    // be retried on the next refresh, not trusted for the TTL window.
    logFailedMetadataLookup(metadataUri)
    return undefined
  }
  // Ipfs content is content-addressed: cache the document for the session
  // (bounded, LRU-touched, oldest-evicted) so the refresh loop never
  // re-fetches it.
  setBounded(metadataCache, metadataUri, metadata, METADATA_CACHE_MAX_ENTRIES)

  const raw = metadata.tokenIcon || metadata.icon_uri || metadata.icon
  // Issuer-controlled icon field: resolve ONLY ipfs content — ipfs:// uris,
  // plus gateway-hosted https spellings of ipfs content — through the
  // explorer proxy first and the fixed gateway race as fallback (the same
  // first-party path as NFT media). Every other https origin, http://
  // (cleartext/internal-network) and exotic scheme is rejected WITHOUT any
  // request: the issuer could otherwise aim the wallet's fetch at an
  // arbitrary origin (request forgery + IP/timing disclosure from the
  // wallet UI).
  const iconIpfsUri = toAllowedIconIpfsUri(raw)
  if (!iconIpfsUri) {
    // Definitive "document has no usable icon": cache with a TTL so the
    // gateways are not hammered on every refresh.
    tokenIconCache.set(metadataUri, {
      value: null,
      expires: Date.now() + NEGATIVE_CACHE_TTL_MS,
    })
    return undefined
  }

  const blobUrl = await fetchImageBlobUrl(iconIpfsUri, networkType)
  if (blobUrl) {
    tokenIconCache.set(metadataUri, { value: blobUrl })
    return blobUrl
  }

  // Icon bytes unreachable right now: not cached, retried next refresh.
  return undefined
}

// ── NFT media ─────────────────────────────────────────────────────────────
// NFT icon_uri/media_uri point at ipfs:// content. Images resolve through
// the explorer's first-party proxy first (GET /api/ipfs-media/{cid}: the
// explorer does the fetching; responses are PNG/JPEG/WebP ≤1MB, immutably
// cached), falling back to the public gateway race token icons use. Only
// ipfs:// uris are resolved — issuer-controlled https urls stay a
// request-forgery vector.
// The IP guarantee is browser-conditional: on Firefox the proxy hosts are
// in host_permissions, so the proxy leg genuinely shields the user's IP
// from the public gateways. On Chrome the host contract is locked (the
// manifest deliberately excludes the explorer), making the proxy fetch
// CORS-dependent under MV3 — if /api/ipfs-media lacks CORS headers the
// proxy leg silently fails and the fallback race DOES expose the user's IP
// to the fixed public gateways. Server-side CORS support for the endpoint
// still needs verifying.
const EXPLORER_IPFS_PROXY_HOSTS = {
  [AppInfo.NETWORK_TYPES.MAINNET]: 'https://explorer.mintlayer.org',
  [AppInfo.NETWORK_TYPES.TESTNET]: 'https://lovelace.explorer.mintlayer.org',
}

// Same shape the explorer proxy allow-lists (CID + optional filename, no
// '..'): reject anything else instead of building a junk url.
const isSafeCidPath = (path) =>
  path.length <= 256 &&
  /^[A-Za-z0-9][A-Za-z0-9._-]*(\/[A-Za-z0-9][A-Za-z0-9._-]*)*$/.test(path)

const explorerIpfsMediaUrl = (ipfsUri, networkType) => {
  if (!isAllowedIpfsUri(ipfsUri)) return null
  const cidPath = ipfsUri.slice('ipfs://'.length)
  if (!isSafeCidPath(cidPath)) return null
  const host =
    EXPLORER_IPFS_PROXY_HOSTS[networkType] ||
    EXPLORER_IPFS_PROXY_HOSTS[AppInfo.NETWORK_TYPES.MAINNET]
  return `${host}/api/ipfs-media/${cidPath}`
}

// Issuer ipfs content is fetched FOR the wallet, never aimed at
// issuer-chosen targets: the explorer's first-party proxy does the fetching
// (GET /api/ipfs-media/{cid}), and the public gateway race is only the
// fallback. Both NFT media and token icons resolve through this one path;
// both legs enforce the image content-type and the ICON_MAX_BYTES cap.
// The proxy's IP shielding is Firefox-conditional: proxy hosts are in the
// Firefox host_permissions, but Chrome's locked host contract makes the
// proxy fetch CORS-dependent — without CORS headers on /api/ipfs-media the
// fallback race exposes the user's IP to the fixed gateways (see the NFT
// media section above).
const fetchImageBlobUrl = async (ipfsUri, networkType) => {
  // One validation up front: the proxy allow-lists the cid path and the
  // gateway-race fallback must be exactly as strict — a junk path must
  // reach neither leg.
  if (!isSafeCidPath(ipfsUri.slice('ipfs://'.length))) return null
  const proxyUrl = explorerIpfsMediaUrl(ipfsUri, networkType)
  const viaProxy = proxyUrl
    ? fetch(proxyUrl, { signal: AbortSignal.timeout(10000) }).then(
        async (response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const type = (response.headers?.get?.('content-type') || '')
            .split(';')[0]
            .trim()
          if (type && !type.startsWith('image/')) {
            throw new Error(`Not an image: ${type}`)
          }
          const blob = await response.blob()
          if (blob.size > ICON_MAX_BYTES) throw new Error('Image too large')
          return URL.createObjectURL(blob)
        },
      )
    : Promise.reject(new Error('no proxy url'))

  return viaProxy.catch(() => fetchIconBlobUrl(ipfsUri))
}

// uri+network -> { value: blobUrl | null, expires? } (negative entries TTL)
const nftImageCache = new Map()

const resolveNftImage = async (ipfsUri, networkType) => {
  if (!isAllowedIpfsUri(ipfsUri)) return null

  const cacheKey = `${networkType || AppInfo.NETWORK_TYPES.MAINNET}|${ipfsUri}`
  const cached = nftImageCache.get(cacheKey)
  if (cached) {
    if (cached.value === null && cached.expires < Date.now()) {
      nftImageCache.delete(cacheKey)
    } else {
      return cached.value
    }
  }

  const blobUrl = await fetchImageBlobUrl(ipfsUri, networkType)

  if (blobUrl) {
    // Content-addressed: a resolved image never needs fetching again.
    nftImageCache.set(cacheKey, { value: blobUrl })
  } else {
    // Unreachable right now: negative-cache with a TTL so grid renders
    // don't hammer the proxy on every refresh; retried after it expires.
    nftImageCache.set(cacheKey, {
      value: null,
      expires: Date.now() + NEGATIVE_CACHE_TTL_MS,
    })
  }
  return blobUrl
}

const getAddressDelegations = (address) =>
  tryServers(
    MINTLAYER_ENDPOINTS.GET_ADDRESS_DELEGATIONS.replace(
      ':address',
      encodeURIComponent(address),
    ),
  )

const getDelegation = (delegation) =>
  tryServers(
    MINTLAYER_ENDPOINTS.GET_DELEGATION.replace(
      ':address',
      encodeURIComponent(delegation),
    ),
  )

const getPool = (pool) =>
  tryServers(
    MINTLAYER_ENDPOINTS.GET_POOL_DATA.replace(
      ':address',
      encodeURIComponent(pool),
    ),
  )

const getBlockDataByHeight = (height) => {
  return tryServers(
    MINTLAYER_ENDPOINTS.GET_BLOCK_HASH.replace(
      ':address',
      encodeURIComponent(height),
    ),
  )
    .then(JSON.parse)
    .then((response) => {
      return tryServers(
        MINTLAYER_ENDPOINTS.GET_BLOCK_DATA.replace(
          ':address',
          encodeURIComponent(response),
        ),
      )
    })
}

const getBlockDataByHash = (hash) => {
  return tryServers(
    MINTLAYER_ENDPOINTS.GET_BLOCK_DATA.replace(
      ':address',
      encodeURIComponent(hash),
    ),
  )
}

const getWalletDelegations = (addresses) => {
  const delegationsPromises = addresses.map((address) =>
    getAddressDelegations(address),
  )
  return Promise.all(delegationsPromises).then((results) =>
    results.flatMap(JSON.parse),
  )
}
const getDelegationDetails = (delegations) => {
  const delegationsPromises = delegations.map((delegation) =>
    getDelegation(delegation),
  )
  return Promise.all(delegationsPromises).then((results) =>
    results.flatMap(JSON.parse),
  )
}
const getBlocksData = (heights) => {
  const heightsPromises = heights.map((height) => getBlockDataByHeight(height))
  return Promise.all(heightsPromises).then((results) =>
    results.flatMap(JSON.parse),
  )
}

const getPoolsData = (pools) => {
  const poolsPromises = pools.map((pool) => getPool(pool))
  return Promise.all(poolsPromises).then((results) =>
    results.flatMap(JSON.parse),
  )
}

const getChainTip = async () => {
  return tryServers(MINTLAYER_ENDPOINTS.GET_CHAIN_TIP)
}

const getFeesEstimates = async () => {
  return tryServers(MINTLAYER_ENDPOINTS.GET_FEES_ESTIMATES)
}

const getOrderById = (orderHash) =>
  tryServers(
    MINTLAYER_ENDPOINTS.GET_ORDER_DATA.replace(
      ':hash',
      encodeURIComponent(orderHash),
    ),
  )

const broadcastTransaction = (transaction, network) => {
  if (network !== 'mainnet' && network !== 'testnet')
    throw new Error('Expected the signed Mintlayer transaction network')
  if (
    typeof transaction !== 'string' ||
    !/^(?:[0-9a-fA-F]{2})+$/.test(transaction)
  ) {
    throw new Error('Expected signed Mintlayer transaction hex')
  }
  return tryServers(MINTLAYER_ENDPOINTS.POST_TRANSACTION, transaction, network)
}

// SDK 1.0.38's built-in provider hardcodes Core v2 paths, including its
// startup chain tip. Route it through the same network-scoped adapter as the UI.
export const createMintlayerSdkProvider = (network) => {
  const fixedNetwork = getNetwork(network)
  const get = async (endpoint) =>
    JSON.parse(await tryServers(endpoint, null, fixedNetwork))
  const encode = encodeURIComponent
  return {
    getChainTip: () => get('/chain/tip'),
    getAddress: (id) => get(`/address/${encode(id)}`),
    getAddressDelegations: (id) => get(`/address/${encode(id)}/delegations`),
    getAddressTokenAuthority: (id) =>
      get(`/address/${encode(id)}/token-authority`),
    getToken: (id) => get(`/token/${encode(id)}`),
    getNft: (id) => get(`/nft/${encode(id)}`),
    getOrder: (id) => get(`/order/${encode(id)}`),
    getOrders: () => get('/order'),
    getPoolDelegations: (id) => get(`/pool/${encode(id)}/delegations`),
    getDelegation: (id) => get(`/delegation/${encode(id)}`),
    getTransaction: (id) => get(`/transaction/${encode(id)}`),
    broadcastTransaction: async (tx) =>
      JSON.parse(
        await broadcastTransaction(
          typeof tx === 'string' ? tx : tx.hex,
          fixedNetwork,
        ),
      ),
    getAccountUtxos: (ids, networkNumber) => {
      if (networkNumber !== (fixedNetwork === 'testnet' ? 1 : 0)) {
        throw new Error('Mismatched Mintlayer SDK network')
      }
      return batchRequestMintlayer({
        ids,
        type: MINTLAYER_ENDPOINTS.GET_ADDRESS_SPENDABLE_UTXO,
        network: fixedNetwork,
      })
    },
  }
}

const cancelAllRequests = () => {
  abortControllers.forEach((controller) => controller.abort())
  abortControllers.clear()
}

const getAllTokensData = async (networkType) => {
  const selectedNetwork = getNetwork(networkType)
  if (selectedNetwork === 'testnet' && getServicesAppKey(selectedNetwork)) {
    throw unavailableTestnetRead()
  }
  try {
    const network = selectedNetwork === AppInfo.NETWORK_TYPES.MAINNET ? 0 : 1
    // The dex_tokens route lives at the proxy ROOT with a `network` query
    // selector (network=0 mainnet / 1 testnet) — it is NOT served under
    // /mintlayer/<network>/ (404), so derive the origin from the configured
    // server instead of reusing its network-prefixed path.
    const server = getMintlayerServers(selectedNetwork)[0]
    const root = new URL(server).origin
    const response = await fetch(
      `${root}${MINTLAYER_ENDPOINTS.GET_BATCH_DEX_TOKENS}?network=${network}`,
      { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
    )
    if (!response.ok) {
      throw new Error('Failed to fetch all tokens data')
    }
    const data = await response.json()
    return data
  } catch (error) {
    console.error('Error in getAllTokensData:', error)
    throw error
  }
}

const getOrdersListByPair = async (pair) => {
  try {
    const response = await tryServers(
      MINTLAYER_ENDPOINTS.GET_ORDERS_PAIR.replace(
        ':pair',
        encodeURIComponent(pair),
      ),
    )
    return JSON.parse(response)
  } catch (error) {
    console.error(`Failed to fetch orders for pair ${pair}:`, error)
    throw error
  }
}

export {
  getAddressData,
  getAddressBalance,
  getAddressTransactionIds,
  getWalletTransactionIds,
  getWalletTransactions,
  getTransactionData,
  getAddressTransactions,
  requestMintlayer,
  getAddressUtxo,
  getWalletUtxos,
  getAddressSpendableUtxo,
  getWalletSpendableUtxos,
  getAddressDelegations,
  getWalletDelegations,
  getDelegationDetails,
  getChainTip,
  broadcastTransaction,
  getFeesEstimates,
  getBlocksData,
  getBlockDataByHash,
  getTokenById,
  getTokensData,
  resolveTokenIcon,
  resolveNftImage,
  getPoolsData,
  getNftsData,
  getOrderById,
  MINTLAYER_ENDPOINTS,
  abortControllers,
  cancelAllRequests,
  getAllTokensData,
  getOrdersListByPair,
}
