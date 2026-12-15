import { getBtcAddressString } from '../BTC/BTC'

const UNKNOWN_WEBSITE = 'Unknown Website'

const listOf = (value) => (Array.isArray(value) ? value : [])

const hexOf = (key) =>
  Object.values(key)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')

const btcPubKeyOf = (entry) => {
  const { pubkey } = Object.values(entry ?? {})[0] ?? {}
  return pubkey ? hexOf(pubkey) : undefined
}

const nextFirst = (addresses, next) => {
  const indices = addresses.map((_, index) => index)
  const at = addresses.indexOf(next)
  if (at < 1) return indices
  return [at, ...indices.filter((index) => index !== at)]
}

const siteOf = (origin) => {
  try {
    const { host } = new URL(origin)
    return host ? { host, origin } : null
  } catch {
    return null
  }
}

const mintlayerOf = (ml, nextChange) => {
  const change = listOf(ml?.mlChangeAddresses)
  const changeKeys = listOf(ml?.mlChangePublicKeys)
  const order = nextFirst(change, nextChange)
  return {
    receiving: listOf(ml?.mlReceivingAddresses),
    change: order.map((index) => change[index]),
    publicKeys: {
      receiving: listOf(ml?.mlReceivingPublicKeys).map(hexOf),
      change: order
        .map((index) => changeKeys[index])
        .filter(Boolean)
        .map(hexOf),
    },
  }
}

const bitcoinOf = (btc) => {
  const receiving = listOf(btc.btcReceivingAddresses)
  return {
    receiving: receiving.map(getBtcAddressString).filter(Boolean),
    publicKeys: {
      receiving: receiving.map(btcPubKeyOf).filter(Boolean),
    },
  }
}

const hasBitcoin = (btc) =>
  listOf(btc?.btcReceivingAddresses).length +
    listOf(btc?.btcChangeAddresses).length >
  0

const sessionOf = ({
  origin,
  network,
  ml,
  nextChange,
  btc,
  shareBitcoin,
  timestamp,
}) => {
  const mintlayer = mintlayerOf(ml, nextChange)
  return {
    origin,
    connected: true,
    network,
    address: {
      [network]: { receiving: mintlayer.receiving, change: mintlayer.change },
    },
    addressesByChain: {
      mintlayer,
      ...(shareBitcoin && hasBitcoin(btc) && { bitcoin: bitcoinOf(btc) }),
    },
    timestamp,
  }
}

export { UNKNOWN_WEBSITE, mintlayerOf, siteOf, sessionOf }
