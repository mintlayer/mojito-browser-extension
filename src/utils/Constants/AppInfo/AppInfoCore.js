/**
 * UI-free application constants.
 *
 * SECURITY/BUNDLE NOTE: this module must never import React components (or
 * anything else that drags UI into the bundle). It is imported by Web
 * Workers (BTC/Cipher) via the @Helpers barrel — JSX in the worker graph
 * cannot be compiled by the worker build pipeline. The JSX-bearing parts
 * (`walletTypes` icons) live in AppInfo.js, which re-exports everything
 * from here for the regular app import path.
 */
import { IndexedDB } from '@Databases'

const appAccounts = async () => {
  const store = await IndexedDB.loadAccounts()
  const accounts = await IndexedDB.getAll(store)
  return accounts
}

const decimalSeparator = '.'
const thousandsSeparator = ' '
const DEFAULT_WALLETS_TO_CREATE = ['btc', 'ml']
const ML_ATOMS_PER_COIN = 100000000000
const ML_DECIMALS = 11
const BTC_DECIMALS = 8
const DEFAULT_ML_WALLET_OFFSET = 21
const APPROPRIATE_COST_PER_BLOCK = 190
const APPROPRIATE_MARGIN_RATIO_PER_THOUSAND = 80
const PENDING_TRANSACTIONS_NAME = 'ml_pending_transactions'
const HIDE_BALANCES_KEY = 'hideBalances'
const MAX_UPLOAD_FILE_SIZE = 64 * 1024
const BATCH_REQUEST_MINTLAYER_LIMIT = 150
const BATCH_REQUEST_BITCOIN_LIMIT = 10
const ML_EXPLORER_MAINNET = 'https://explorer.mintlayer.org/'
const ML_EXPLORER_TESTNET = 'https://lovelace.explorer.mintlayer.org/'
const BTC_EXPLORER_MAINNET = 'https://blockstream.info/'
const BTC_EXPLORER_TESTNET = 'https://explorer.gomaestro.org/bitcoin/testnet/'
const PRIVACY_POLICY_URL =
  'https://www.mintlayer.org/tc/mojito-browser-extension-privacy-policy/'
const CONTACT_US_URL = 'mailto:support@mintlayer.org'
const BTC_DEFAULT_ADDRESSES_BATCH = 3
const BTC_MAX_TRANSACTION_FEE = 100000 // 0.001 BTC
const BTC_MAX_FEERATE = 200

const NETWORK_TYPES = {
  MAINNET: 'mainnet',
  TESTNET: 'testnet',
}

const WALLET_NAME_ERROR = 'The wallet name should have at least 4 characters.'

const REFRESH_INTERVAL = 1000 * 60 * 2 // one per two minutes

export {
  appAccounts,
  decimalSeparator,
  thousandsSeparator,
  DEFAULT_WALLETS_TO_CREATE,
  NETWORK_TYPES,
  ML_ATOMS_PER_COIN,
  ML_DECIMALS,
  BTC_DECIMALS,
  DEFAULT_ML_WALLET_OFFSET,
  PENDING_TRANSACTIONS_NAME,
  APPROPRIATE_COST_PER_BLOCK,
  APPROPRIATE_MARGIN_RATIO_PER_THOUSAND,
  REFRESH_INTERVAL,
  MAX_UPLOAD_FILE_SIZE,
  HIDE_BALANCES_KEY,
  BATCH_REQUEST_MINTLAYER_LIMIT,
  BATCH_REQUEST_BITCOIN_LIMIT,
  ML_EXPLORER_MAINNET,
  ML_EXPLORER_TESTNET,
  BTC_EXPLORER_MAINNET,
  BTC_EXPLORER_TESTNET,
  BTC_DEFAULT_ADDRESSES_BATCH,
  BTC_MAX_TRANSACTION_FEE,
  BTC_MAX_FEERATE,
  WALLET_NAME_ERROR,
  PRIVACY_POLICY_URL,
  CONTACT_US_URL,
}
