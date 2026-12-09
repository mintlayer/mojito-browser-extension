const RECEIVE_CHAINS = [
  { id: 'Bitcoin', symbol: 'BTC' },
  { id: 'Mintlayer', symbol: 'ML' },
]

const DEFAULT_CHAIN = 'Mintlayer'

const chainOf = (id) =>
  RECEIVE_CHAINS.find((chain) => chain.id === id) ??
  RECEIVE_CHAINS.find((chain) => chain.id === DEFAULT_CHAIN)

const chainName = (id, isTestnet) => (isTestnet ? `${id} testnet` : id)

const addressLabel = (id, isTestnet) => `${chainName(id, isTestnet)} address`

const receiveNote = (id, isTestnet) =>
  id === 'Bitcoin'
    ? `Send only BTC on ${chainName(id, isTestnet)} to this address. Anything else will be lost.`
    : `Send only ML and other ${chainName(id, isTestnet)} assets to this address. Anything else will be lost.`

const receiveAddress = (own, unused) =>
  unused && own.includes(unused) ? unused : (own[0] ?? null)

const isOwnUnused = (own, unused) => Boolean(unused) && own.includes(unused)

export {
  RECEIVE_CHAINS,
  addressLabel,
  chainName,
  chainOf,
  isOwnUnused,
  receiveAddress,
  receiveNote,
}
