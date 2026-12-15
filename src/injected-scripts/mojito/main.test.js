/**
 * Tests for the injected `window.mojito` provider (src/injected-scripts/mojito/main.js)
 * against the @mintlayer/sdk contract:
 * - connect() resolves the session (SDK reads `addressesByChain.mintlayer`)
 * - restore() resolves the stored session or null, unique request ids
 * - errors carry a machine-readable `code`
 * - disconnect() revokes the wallet-side session and clears page state
 */
const { initMojito } = require('./main.js')
const { version: APP_VERSION } = require('../../../package.json')

// jsdom's MessageEvent.source is a different wrapper object than the global
// window (in browsers they are identical), which would make the provider's
// `event.source !== window` guard drop every message.
Object.defineProperty(MessageEvent.prototype, 'source', {
  get: () => window,
  configurable: true,
})

describe('window.mojito provider', () => {
  let responses // requestId -> result/error queued by the fake content script
  let seenRequestIds // emulates the content script duplicate-request guard
  let postedEvents
  const messageListeners = new Set()

  const onMessage = (fn) => {
    messageListeners.add(fn)
    window.addEventListener('message', fn)
  }

  // Fake content script: answers MINTLAYER_REQUEST messages from the queue,
  // with the same duplicate-request semantics as the real one. The queued
  // payload is looked up after a tick so listeners registered later in a
  // test can still queue a reply for the request they just observed.
  const installContentScript = () => {
    onMessage((event) => {
      if (event.data?.type !== 'MINTLAYER_REQUEST') return
      const { requestId } = event.data
      if (seenRequestIds.has(requestId)) return
      seenRequestIds.add(requestId)

      setTimeout(() => {
        const payload = responses.get(requestId)
        if (!payload) return
        window.postMessage(
          { type: 'MINTLAYER_RESPONSE', requestId, ...payload },
          '*',
        )
      }, 0)
    })
  }

  // Answers every getSession with the given session (like a connected
  // background would).
  const answerGetSessions = (session) => {
    onMessage((event) => {
      if (event.data?.type !== 'MINTLAYER_REQUEST') return
      if (event.data.method !== 'getSession') return
      const { requestId } = event.data
      setTimeout(() => {
        window.postMessage(
          { type: 'MINTLAYER_RESPONSE', requestId, result: session },
          '*',
        )
      }, 0)
    })
  }

  const flushMessages = () => new Promise((resolve) => setTimeout(resolve, 0))

  beforeEach(() => {
    responses = new Map()
    seenRequestIds = new Set()
    postedEvents = []
    window.mojito = undefined

    onMessage((event) => {
      if (event.data?.type === 'MINTLAYER_EVENT') postedEvents.push(event.data)
    })
    installContentScript()
    // The WXT entrypoint wraps the original IIFE body in a factory that
    // receives the extension version (APP_VERSION from package.json).
    initMojito(APP_VERSION)
  })

  afterEach(() => {
    for (const fn of messageListeners) {
      window.removeEventListener('message', fn)
    }
    messageListeners.clear()
  })

  describe('surface', () => {
    it('exposes the methods the @mintlayer/sdk provider calls', () => {
      expect(typeof window.mojito.connect).toBe('function')
      expect(typeof window.mojito.restore).toBe('function')
      expect(typeof window.mojito.disconnect).toBe('function')
      expect(typeof window.mojito.request).toBe('function')
      expect(typeof window.mojito.isConnected).toBe('function')
      // Client.create({ autoRestore: !!window.mojito?.restore })
      expect(!!window.mojito?.restore).toBe(true)
    })
  })

  describe('network', () => {
    const injectOn = (network) => {
      window.mojito = undefined
      initMojito(APP_VERSION, network)
    }

    const announce = async (data, type = 'MINTLAYER_EVENT') => {
      window.postMessage({ type, event: 'networkChanged', data }, '*')
      await flushMessages()
    }

    it('starts on the network the site was connected on', () => {
      injectOn('mainnet')

      expect(window.mojito.network).toBe('mainnet')
    })

    it('starts on testnet when the wallet’s network is not known', () => {
      injectOn('constructor')
      expect(window.mojito.network).toBe('testnet')

      injectOn(undefined)
      expect(window.mojito.network).toBe('testnet')
    })

    it('does not move on a network event a page can post itself', async () => {
      injectOn('testnet')

      await announce({ network: 'mainnet' })

      expect(window.mojito.network).toBe('testnet')
    })

    it('ignores messages that are not wallet events', async () => {
      injectOn('testnet')

      await announce({ network: 'mainnet' }, 'SOMETHING_ELSE')
      window.postMessage(null, '*')
      await flushMessages()

      expect(window.mojito.network).toBe('testnet')
    })
  })

  describe('waiting for the wallet', () => {
    afterEach(() => {
      jest.useRealTimers()
    })

    const outcome = (promise) => {
      const seen = { settled: false, error: null }
      promise.catch((error) => {
        seen.settled = true
        seen.error = error
      })
      return seen
    }

    it.each(['requestSecretHash', 'signTransaction'])(
      'gives the user five minutes to answer %s',
      async (method) => {
        jest.useFakeTimers()
        const seen = outcome(window.mojito.request(method, {}))

        await jest.advanceTimersByTimeAsync(5 * 60 * 1000)
        expect(seen.settled).toBe(false)

        await jest.advanceTimersByTimeAsync(5000)
        expect(seen.error.code).toBe('WALLET_NOT_FOUND')
      },
    )

    it('gives up on a quick question after a minute', async () => {
      jest.useFakeTimers()
      const seen = outcome(window.mojito.request('version', {}))

      await jest.advanceTimersByTimeAsync(60000)
      expect(seen.error.code).toBe('WALLET_NOT_FOUND')
    })
  })

  describe('wallet events', () => {
    const ADDRESSES = { testnet: { receiving: ['tmt1qabc'], change: [] } }

    const walletEvent = async (event, data) => {
      window.postMessage({ type: 'MINTLAYER_EVENT', event, data }, '*')
      await flushMessages()
    }

    it('forgets the addresses when the wallet revokes the session', async () => {
      window.mojito.connectedAddresses = ADDRESSES
      expect(window.mojito.isConnected()).toBe(true)

      await walletEvent('disconnect', { origin: window.location.origin })

      expect(window.mojito.connectedAddresses).toStrictEqual([])
      expect(window.mojito.isConnected()).toBe(false)
    })

    it('keeps the addresses through other wallet events', async () => {
      window.mojito.connectedAddresses = ADDRESSES

      await walletEvent('networkChanged', { network: 'testnet' })
      await walletEvent('accountsChanged', ADDRESSES)

      expect(window.mojito.connectedAddresses).toBe(ADDRESSES)
    })
  })

  describe('connect', () => {
    it('resolves the session and tracks the per-network address map', async () => {
      const session = {
        address: {
          testnet: { receiving: ['tmtc1qabc'], change: ['tmtc1qchg'] },
        },
        addressesByChain: {
          mintlayer: { receiving: ['tmtc1qabc'], change: ['tmtc1qchg'] },
        },
        network: 'testnet',
      }
      onMessage((event) => {
        if (event.data?.type !== 'MINTLAYER_REQUEST') return
        if (event.data.method !== 'connect') return
        const { requestId } = event.data
        setTimeout(() => {
          window.postMessage(
            { type: 'MINTLAYER_RESPONSE', requestId, result: session },
            '*',
          )
        }, 0)
      })

      const result = await window.mojito.connect()

      // SDK Client.connect(): addresses.addressesByChain.mintlayer
      expect(result.addressesByChain.mintlayer.receiving).toEqual(['tmtc1qabc'])
      expect(window.mojito.connectedAddresses.testnet.receiving).toEqual([
        'tmtc1qabc',
      ])
      expect(window.mojito.network).toBe('testnet')
    })

    it('synthesizes addressesByChain for stale popups that respond with the map under `address` only', async () => {
      // Regression: a stale extension build responds without
      // `addressesByChain`; the @mintlayer/sdk Client.connect() reads
      // `addresses.addressesByChain.mintlayer` unguarded and would crash
      // the dApp with "Cannot read properties of undefined (reading
      // 'mintlayer')".
      onMessage((event) => {
        if (event.data?.type !== 'MINTLAYER_REQUEST') return
        if (event.data.method !== 'connect') return
        const { requestId } = event.data
        setTimeout(() => {
          window.postMessage(
            {
              type: 'MINTLAYER_RESPONSE',
              requestId,
              result: {
                address: {
                  testnet: { receiving: ['tmtc1qold'], change: ['tmtc1qocg'] },
                },
                network: 'testnet',
              },
            },
            '*',
          )
        }, 0)
      })

      const result = await window.mojito.connect()

      // SDK Client.connect() survives and gets a usable address map.
      expect(result.addressesByChain.mintlayer.receiving).toEqual(['tmtc1qold'])
      expect(result.addressesByChain.mintlayer.change).toEqual(['tmtc1qocg'])
      expect(result.addressesByChain.mintlayer.publicKeys).toEqual({
        receiving: [],
        change: [],
      })
      // Page-side tracking keeps working from the raw map.
      expect(window.mojito.isConnected()).toBe(true)
    })

    it('rejects with the structured error code when the user denies', async () => {
      onMessage((event) => {
        if (event.data?.type !== 'MINTLAYER_REQUEST') return
        const { requestId } = event.data
        setTimeout(() => {
          window.postMessage(
            {
              type: 'MINTLAYER_RESPONSE',
              requestId,
              error: {
                code: 'USER_REJECTED',
                message: 'User rejected the request',
              },
            },
            '*',
          )
        }, 0)
      })

      await expect(window.mojito.connect()).rejects.toMatchObject({
        code: 'USER_REJECTED',
        message: 'User rejected the request',
      })
    })
  })

  describe('restore', () => {
    it('resolves the full session (SDK reads addressesByChain) after reload', async () => {
      const session = {
        address: {
          mainnet: { receiving: ['mtc1qxyz'], change: ['mtc1qchg'] },
        },
        addressesByChain: {
          mintlayer: { receiving: ['mtc1qxyz'], change: ['mtc1qchg'] },
        },
        network: 'mainnet',
      }
      answerGetSessions(session)

      const restored = await window.mojito.restore()

      expect(restored.addressesByChain.mintlayer.receiving).toEqual([
        'mtc1qxyz',
      ])
      expect(window.mojito.network).toBe('mainnet')
      expect(window.mojito.isConnected()).toBe(true)
    })

    it('resolves null when no grant exists (no auto-restore)', async () => {
      answerGetSessions(null)

      await expect(window.mojito.restore()).resolves.toBeNull()
    })

    it('two concurrent restores both resolve (no fixed request id)', async () => {
      const session = {
        address: { testnet: { receiving: ['tmtc1qabc'], change: [] } },
        addressesByChain: {
          mintlayer: { receiving: ['tmtc1qabc'], change: [] },
        },
        network: 'testnet',
      }
      answerGetSessions(session)

      // The duplicate-request guard used to hang the second call when the
      // id was the fixed '__restore' string.
      const [first, second] = await Promise.all([
        window.mojito.restore(),
        window.mojito.restore(),
      ])
      expect(first).toEqual(session)
      expect(second).toEqual(session)
    })
  })

  describe('disconnect', () => {
    it('clears page state, notifies the page and asks the wallet to revoke', async () => {
      window.mojito.connectedAddresses = {
        testnet: { receiving: ['tmtc1qabc'], change: [] },
      }

      onMessage((event) => {
        if (event.data?.type !== 'MINTLAYER_REQUEST') return
        const { requestId, method } = event.data
        expect(method).toBe('disconnect')
        setTimeout(() => {
          window.postMessage(
            { type: 'MINTLAYER_RESPONSE', requestId, result: true },
            '*',
          )
        }, 0)
      })

      await window.mojito.disconnect()
      // allow the posted MINTLAYER_EVENT to dispatch
      await flushMessages()

      expect(window.mojito.isConnected()).toBe(false)
      expect(
        postedEvents.some(
          (e) => e.event === 'disconnect' && e.type === 'MINTLAYER_EVENT',
        ),
      ).toBe(true)
    })
  })
})
