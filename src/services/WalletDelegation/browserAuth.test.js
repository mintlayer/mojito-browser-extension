import {
  createBrowserDelegationAuth,
  publicConnectedSite,
  readDelegationSession,
} from './browserAuth'

const origin = 'https://babbage.explorer.mintlayer.org'
const session = {
  accountId: '17',
  epoch: 'c5719f10-1122-4334-8534-744a0ba6d1e7',
}
const network = {
  kind: 'testnet',
  genesisId: 'acf37a3f1745238c45db2e4a6e0f087989e4bfcc1c431dbe31028299f485cd97',
}
const now = 1600000000000
const wallet = {
  session,
  network: 'testnet',
  lockAt: now - 1000,
  revokedAt: now - 3000,
}
const grant = {
  delegationSession: session,
  network: 'testnet',
  timestamp: now - 2000,
  address: {},
  addressesByChain: {},
}
const setup = (overrides = {}) => {
  const reads = {
    readWallet: jest.fn(async () => wallet),
    readGrant: jest.fn(() => grant),
    verifyGenesis: jest.fn(async () => network.genesisId),
    now: () => now,
    enabled: { testnet: true },
    ...overrides,
  }
  return { reads, auth: createBrowserDelegationAuth(reads) }
}

test('normalizes only a valid wallet-internal session stamp and never returns it to sites', () => {
  expect(readDelegationSession(session)).toEqual(session)
  expect(
    readDelegationSession({ accountId: 17, epoch: session.epoch }),
  ).toBeNull()
  expect(readDelegationSession({ ...session, epoch: 'stale' })).toBeNull()
  expect(publicConnectedSite(grant)).toEqual({
    address: {},
    addressesByChain: {},
    network: 'testnet',
    timestamp: now - 2000,
  })
})

test('advertises only the verified, live active chain for this origin', async () => {
  const { auth, reads } = setup()
  await expect(auth.describe(origin)).resolves.toEqual({
    walletDelegation: {
      version: 1,
      method: 'delegate',
      amountUnit: 'atoms',
      chains: { testnet: { genesisId: network.genesisId } },
    },
  })
  expect(reads.verifyGenesis).toHaveBeenCalledWith(network)
  expect(reads.readGrant).toHaveBeenCalledWith(origin)
  const checked = await auth.check(origin, network)
  expect(checked).toEqual({
    network,
    session,
    origin,
    grantTimestamp: grant.timestamp,
  })
})

test('both-off discovery verifies nothing and stays empty', async () => {
  const { auth, reads } = setup({ enabled: { testnet: false, mainnet: false } })
  expect(await auth.describe(origin)).toEqual({})
  expect(reads.verifyGenesis).not.toHaveBeenCalled()
})

test.each([
  [null, 'WALLET_LOCKED'],
  [{ ...wallet, lockAt: now - 30 * 60 * 1000 }, 'WALLET_LOCKED'],
  [{ ...wallet, lockAt: now + 1 }, 'WALLET_LOCKED'],
  [{ ...wallet, network: 'mainnet' }, 'NETWORK_MISMATCH'],
  [{ ...wallet, revokedAt: now - 1500 }, 'SESSION_MISMATCH'],
  [{ ...wallet, session: { ...session, accountId: '18' } }, 'SESSION_MISMATCH'],
  [
    {
      ...wallet,
      session: { ...session, epoch: '26e955a8-8803-4440-ba68-1fd7f9c3b14d' },
    },
    'SESSION_MISMATCH',
  ],
])(
  'invalidates a stale wallet before genesis fetch',
  async (snapshot, code) => {
    const { auth, reads } = setup({ readWallet: jest.fn(async () => snapshot) })
    await expect(auth.check(origin, network)).rejects.toMatchObject({ code })
    expect(reads.verifyGenesis).not.toHaveBeenCalled()
  },
)

test('checks live epoch after genesis read and refuses a replaced grant from the same origin', async () => {
  const { auth, reads } = setup()
  reads.readGrant
    .mockReturnValueOnce(grant)
    .mockReturnValueOnce({ ...grant, timestamp: now - 5 })
  await expect(auth.check(origin, network)).rejects.toMatchObject({
    code: 'SESSION_MISMATCH',
  })
})

test('rejects a mismatched real genesis even on an otherwise live grant', async () => {
  const { auth } = setup({ verifyGenesis: jest.fn(async () => '0'.repeat(64)) })
  await expect(auth.check(origin, network)).rejects.toMatchObject({
    code: 'NETWORK_MISMATCH',
  })
})
