// The wallet's established Mojito chain origins; never supplied by a site.
const CHAINS = new Map([
  [
    'mainnet',
    Object.freeze({
      base: 'https://mojito-api.mintlayer.org/mintlayer/mainnet',
      genesisId:
        '2cf01f196066bb6f3a4856deb7999294ff520f633fe48e118e8044390e409870',
      addressPrefixes: Object.freeze(['mtc', 'mmtc']),
      pkhPrefix: 'mtc',
      poolPrefix: 'mpool',
      delegationPrefix: 'mdelg',
    }),
  ],
  [
    'testnet',
    Object.freeze({
      base: 'https://mojito-api.mintlayer.org/mintlayer/testnet',
      genesisId:
        'acf37a3f1745238c45db2e4a6e0f087989e4bfcc1c431dbe31028299f485cd97',
      addressPrefixes: Object.freeze(['tmt', 'tmtc']),
      pkhPrefix: 'tmt',
      poolPrefix: 'tpool',
      delegationPrefix: 'tdelg',
    }),
  ],
])

export const getWalletDelegationChain = (network) => CHAINS.get(network)

/** Exact identity is an assertion against pinned wallet config, never a route override. */
export const getBoundWalletDelegationChain = (identity) => {
  if (
    identity === null ||
    typeof identity !== 'object' ||
    Object.getPrototypeOf(identity) !== Object.prototype ||
    Object.keys(identity).length !== 2 ||
    !Object.hasOwn(identity, 'kind') ||
    !Object.hasOwn(identity, 'genesisId')
  )
    return undefined
  const chain = CHAINS.get(identity.kind)
  return chain?.genesisId === identity.genesisId ? chain : undefined
}

export const isWalletDelegationEnabled = (enabled, kind) =>
  CHAINS.has(kind) &&
  enabled != null &&
  Object.hasOwn(enabled, kind) &&
  enabled[kind] === true
