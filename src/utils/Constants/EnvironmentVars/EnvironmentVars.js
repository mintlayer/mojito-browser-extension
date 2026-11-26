const USE_WEB_WORKERS =
  process.env.NODE_ENV !== 'test' && process.env.NODE_ENV !== 'development'
const IS_PROD_ENV = process.env.NODE_ENV === 'production'
const MAINNET_ELECTRUM_SERVERS = (process.env.MAINNET_ELECTRUM_SERVERS || '')
  .split(',')
  .filter(Boolean)
const TESTNET_ELECTRUM_SERVERS = (process.env.TESTNET_ELECTRUM_SERVERS || '')
  .split(',')
  .filter(Boolean)
const MAINNET_MINTLAYER_SERVERS = (process.env.MAINNET_MINTLAYER_SERVERS || '')
  .split(',')
  .filter(Boolean)
const TESTNET_MINTLAYER_SERVERS = (process.env.TESTNET_MINTLAYER_SERVERS || '')
  .split(',')
  .filter(Boolean)
const EXCHANGE_RATES_SERVER = process.env.EXCHANGE_RATES_SERVER
const PRICE_FEED_SERVER = process.env.PRICE_FEED_SERVER

export {
  USE_WEB_WORKERS,
  IS_PROD_ENV,
  MAINNET_ELECTRUM_SERVERS,
  TESTNET_ELECTRUM_SERVERS,
  MAINNET_MINTLAYER_SERVERS,
  TESTNET_MINTLAYER_SERVERS,
  EXCHANGE_RATES_SERVER,
  PRICE_FEED_SERVER,
}
