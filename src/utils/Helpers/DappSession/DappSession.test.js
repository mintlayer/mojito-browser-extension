import { UNKNOWN_WEBSITE, sessionOf, siteOf } from './DappSession'

const ML = {
  mlReceivingAddresses: ['tmt1r0', 'tmt1r1'],
  mlChangeAddresses: ['tmt1c0', 'tmt1c1', 'tmt1c2'],
  mlReceivingPublicKeys: [{ 0: 1, 1: 255 }, { 0: 2 }],
  mlChangePublicKeys: [{ 0: 10 }, { 0: 11 }, { 0: 12 }],
}
const BTC = {
  btcReceivingAddresses: [{ tb1qnew: { pubkey: { 0: 3 } } }, 'tb1qold'],
  btcChangeAddresses: [{ tb1qchange: { pubkey: { 0: 4 } } }],
}

const session = (overrides) =>
  sessionOf({
    origin: 'https://bridge.example',
    network: 'testnet',
    ml: ML,
    nextChange: 'tmt1c1',
    btc: BTC,
    shareBitcoin: false,
    timestamp: 42,
    ...overrides,
  })

describe('sessionOf', () => {
  test('hands a site both branches, the next change address first', () => {
    expect(session()).toEqual({
      origin: 'https://bridge.example',
      connected: true,
      network: 'testnet',
      address: {
        testnet: {
          receiving: ['tmt1r0', 'tmt1r1'],
          change: ['tmt1c1', 'tmt1c0', 'tmt1c2'],
        },
      },
      addressesByChain: {
        mintlayer: {
          receiving: ['tmt1r0', 'tmt1r1'],
          change: ['tmt1c1', 'tmt1c0', 'tmt1c2'],
          publicKeys: {
            receiving: ['01ff', '02'],
            change: ['0b', '0a', '0c'],
          },
        },
      },
      timestamp: 42,
    })
  })

  test.each([
    ['is the first already', 'tmt1c0'],
    ['is not one of them', 'tmt1unknown'],
    ['is not known yet', undefined],
  ])('keeps the change order when the next one %s', (_case, nextChange) => {
    const { mintlayer } = session({ nextChange }).addressesByChain

    expect(mintlayer.change).toEqual(['tmt1c0', 'tmt1c1', 'tmt1c2'])
    expect(mintlayer.publicKeys.change).toEqual(['0a', '0b', '0c'])
  })

  test('copes with an old store that kept no public keys', () => {
    const { mintlayer } = session({
      ml: { mlReceivingAddresses: ['tmt1r0'], mlChangeAddresses: ['tmt1c0'] },
    }).addressesByChain

    expect(mintlayer).toEqual({
      receiving: ['tmt1r0'],
      change: ['tmt1c0'],
      publicKeys: { receiving: [], change: [] },
    })
  })

  test('copes with no wallet addresses at all', () => {
    const result = session({ ml: undefined, btc: undefined })

    expect(result.address).toEqual({ testnet: { receiving: [], change: [] } })
    expect(result.addressesByChain).toEqual({
      mintlayer: {
        receiving: [],
        change: [],
        publicKeys: { receiving: [], change: [] },
      },
    })
  })

  test('shares the Bitcoin receiving addresses only when the user lets it', () => {
    expect(session({ shareBitcoin: true }).addressesByChain.bitcoin).toEqual({
      receiving: ['tb1qnew', 'tb1qold'],
      publicKeys: { receiving: ['03'] },
    })
    expect(session().addressesByChain).not.toHaveProperty('bitcoin')
  })

  test.each([
    [
      'no Bitcoin addresses',
      { btcReceivingAddresses: [], btcChangeAddresses: [] },
    ],
    ['no Bitcoin data', undefined],
  ])('shares no Bitcoin block when the wallet has %s', (_case, btc) => {
    expect(
      session({ shareBitcoin: true, btc }).addressesByChain,
    ).not.toHaveProperty('bitcoin')
  })

  test('shares a Bitcoin block when only change addresses exist', () => {
    expect(
      session({
        shareBitcoin: true,
        btc: { btcChangeAddresses: ['tb1qchange'] },
      }).addressesByChain.bitcoin,
    ).toEqual({ receiving: [], publicKeys: { receiving: [] } })
  })

  test('skips Bitcoin entries it cannot read', () => {
    expect(
      session({
        shareBitcoin: true,
        btc: { btcReceivingAddresses: [null, {}, { tb1qbare: {} }] },
      }).addressesByChain.bitcoin,
    ).toStrictEqual({ receiving: ['tb1qbare'], publicKeys: { receiving: [] } })
  })

  test('names the network the addresses belong to', () => {
    expect(session({ network: 'mainnet' }).address).toHaveProperty('mainnet')
  })
})

describe('siteOf', () => {
  test('names a site by its host', () => {
    expect(siteOf('https://bridge.mintlayer.org')).toEqual({
      host: 'bridge.mintlayer.org',
      origin: 'https://bridge.mintlayer.org',
    })
    expect(siteOf('http://localhost:8080')).toEqual({
      host: 'localhost:8080',
      origin: 'http://localhost:8080',
    })
  })

  test.each([
    ['an unknown website', UNKNOWN_WEBSITE],
    ['not an address', 'not a url'],
    ['an address without a host', 'data:text/plain,hi'],
    ['not text', 42],
    ['missing', undefined],
  ])('names no site for %s', (_case, origin) => {
    expect(siteOf(origin)).toBeNull()
  })
})
