/**
 * Tests for the injected content script (src/content-scripts/explorer/main.js):
 * relays page requests to the background and — critically — answers the page
 * with a structured error when the extension context is invalidated (the
 * extension was reloaded/updated/disabled while the page stayed open),
 * instead of leaving the page's promise hanging forever.
 */
const { initExplorerContentScript } = require('./main.js')

// jsdom's MessageEvent.source is a different wrapper object than the global
// window (in browsers they are identical), which would make the script's
// `event.source !== window` guard drop every message.
Object.defineProperty(MessageEvent.prototype, 'source', {
  get: () => window,
  configurable: true,
})

const sendMessageCalls = []
let messageListeners = []
let addSpy
// Listeners the content script registers on chrome.runtime.onMessage
// (the self-healing MOJITO_PING responder and the MOJITO_SESSION_REVOKED
// relay), so tests can dispatch background messages to them.
let onMessageListeners = []

const setup = ({ sendMessageImpl }) => {
  sendMessageCalls.length = 0
  global.browser = undefined
  onMessageListeners = []
  global.chrome = {
    runtime: {
      id: 'ext-id',
      getURL: (p) => `chrome-extension://ext-id/${p}`,
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      sendMessage: (message, callback) => {
        sendMessageCalls.push(message)
        sendMessageImpl(message, callback)
      },
      onMessage: {
        addListener: jest.fn((listener) => onMessageListeners.push(listener)),
      },
      lastError: null,
    },
  }

  // Track the content script's message listener so it can be removed after
  // the test (the script registers it on the shared jsdom window). Call
  // through so test-side listeners still register normally.
  messageListeners = []
  addSpy?.mockRestore()
  const originalAddEventListener = window.addEventListener.bind(window)
  addSpy = jest
    .spyOn(window, 'addEventListener')
    .mockImplementation((type, fn, opts) => {
      if (type === 'message') messageListeners.push(fn)
      return originalAddEventListener(type, fn, opts)
    })

  // The WXT entrypoint wraps the original IIFE body in a factory; boot a
  // fresh instance per setup.
  initExplorerContentScript()
}

afterEach(() => {
  for (const fn of messageListeners) {
    window.removeEventListener('message', fn)
  }
  messageListeners = []
  addSpy?.mockRestore()
})

const nextMessage = () =>
  new Promise((resolve) => {
    const listener = (event) => {
      if (event.data?.type === 'MINTLAYER_RESPONSE') {
        window.removeEventListener('message', listener)
        resolve(event.data)
      }
    }
    window.addEventListener('message', listener)
  })

// Chrome delivers a runtime message to EVERY listener the context has
// registered, each with its own sendResponse; unrelated listeners simply
// ignore messages that are not theirs. The content script registers more
// than one handler (the MOJITO_PING responder and the revocation relay),
// so tests must dispatch to all of them instead of poking one by index.
const dispatchFromBackground = (message) => {
  for (const listener of onMessageListeners) {
    listener(message, { id: 'ext-id' }, jest.fn())
  }
}

describe('content script relay', () => {
  it('relays a page request to the background and back', async () => {
    setup({
      sendMessageImpl: (_message, callback) => {
        callback({ result: { isConnected: true } })
      },
    })

    const incoming = nextMessage()
    window.postMessage(
      { type: 'MINTLAYER_REQUEST', requestId: 'r1', method: 'checkConnection' },
      '*',
    )

    await expect(incoming).resolves.toEqual({
      type: 'MINTLAYER_RESPONSE',
      requestId: 'r1',
      result: { isConnected: true },
      error: undefined,
    })
    // [0] is the load-time getSession probe, the relay forwards the request
    expect(sendMessageCalls[sendMessageCalls.length - 1]).toMatchObject({
      requestId: 'r1',
      method: 'checkConnection',
    })
  })

  it('answers CONTEXT_INVALIDATED when sendMessage throws (extension reloaded)', async () => {
    setup({
      sendMessageImpl: () => {
        // Chrome throws synchronously once the extension context is gone.
        throw new Error('Extension context invalidated.')
      },
    })

    const incoming = nextMessage()
    window.postMessage(
      { type: 'MINTLAYER_REQUEST', requestId: 'r1', method: 'connect' },
      '*',
    )

    await expect(incoming).resolves.toMatchObject({
      type: 'MINTLAYER_RESPONSE',
      requestId: 'r1',
      error: {
        code: 'CONTEXT_INVALIDATED',
        message: expect.stringContaining('Reload this page'),
      },
    })

    // Subsequent requests fail fast with the same code, without touching the
    // dead runtime again.
    const second = nextMessage()
    window.postMessage(
      { type: 'MINTLAYER_REQUEST', requestId: 'r2', method: 'connect' },
      '*',
    )
    await expect(second).resolves.toMatchObject({
      error: { code: 'CONTEXT_INVALIDATED' },
    })
    // after invalidation no further runtime calls are attempted
    expect(sendMessageCalls.filter((m) => m.requestId === 'r2')).toHaveLength(0)
  })
})

describe('runtime lastError path', () => {
  const nextResponse = () =>
    new Promise((resolve) => {
      const listener = (event) => {
        if (event.data?.type === 'MINTLAYER_RESPONSE') {
          window.removeEventListener('message', listener)
          resolve(event.data)
        }
      }
      window.addEventListener('message', listener)
    })

  it('answers the page with EXTENSION_ERROR when the background errors', async () => {
    global.browser = undefined
    global.chrome = {
      runtime: {
        id: 'ext-id',
        getURL: (p) => `chrome-extension://ext-id/${p}`,
        sendMessage: (message, callback) => {
          // MV3 sets lastError instead of throwing when the port dies
          Object.defineProperty(chrome.runtime, 'lastError', {
            value: {
              message:
                'The message port closed before a response was received.',
            },
            configurable: true,
          })
          callback(undefined)
        },
        onMessage: { addListener: jest.fn() },
        lastError: null,
      },
    }

    initExplorerContentScript()

    const incoming = nextResponse()
    window.postMessage(
      { type: 'MINTLAYER_REQUEST', requestId: 'e1', method: 'connect' },
      '*',
    )

    await expect(incoming).resolves.toMatchObject({
      requestId: 'e1',
      error: { code: 'EXTENSION_ERROR' },
    })
    delete chrome.runtime.lastError
  })
})

describe('reload ownership', () => {
  const bootInstance = () => {
    initExplorerContentScript()
  }

  it('lets a freshly injected instance take over from an orphaned one', async () => {
    const responses = []
    const listener = (event) => {
      if (event.data?.type === 'MINTLAYER_RESPONSE') responses.push(event.data)
    }
    window.addEventListener('message', listener)

    // instance 1 (later orphaned)
    setup({
      sendMessageImpl: (_m, cb) => cb({ result: { from: 'old' } }),
    })

    // instance 2 (fresh injection after extension reload)
    setup({
      sendMessageImpl: (_m, cb) => cb({ result: { from: 'new' } }),
    })

    window.postMessage(
      { type: 'MINTLAYER_REQUEST', requestId: 'own1', method: 'connect' },
      '*',
    )
    await new Promise((resolve) => setTimeout(resolve, 10))

    // exactly one answer, from the current owner — the orphan must not
    // poison the fresh channel with a stale error
    expect(responses).toHaveLength(1)
    expect(responses[0].result).toEqual({ from: 'new' })
    window.removeEventListener('message', listener)
  })
})

describe('session revocation relay', () => {
  it('relays MOJITO_SESSION_REVOKED from the background to the page as a disconnect event', async () => {
    setup({
      sendMessageImpl: (_message, callback) => {
        callback({ result: null })
      },
    })

    // The script registers the self-healing MOJITO_PING responder plus
    // this revocation relay; the background message reaches every listener
    expect(onMessageListeners.length).toBeGreaterThanOrEqual(2)

    const disconnects = []
    const listener = (event) => {
      if (
        event.data?.type === 'MINTLAYER_EVENT' &&
        event.data.event === 'disconnect'
      ) {
        disconnects.push(event.data)
      }
    }
    window.addEventListener('message', listener)

    dispatchFromBackground({
      type: 'MOJITO_SESSION_REVOKED',
      origin: window.location.origin,
    })
    await new Promise((resolve) => setTimeout(resolve, 10))
    window.removeEventListener('message', listener)

    // Exactly one listener reacts — the revocation relay, not the ping
    // responder — and it relays the origin to the page.
    expect(disconnects).toHaveLength(1)
    expect(disconnects[0]).toMatchObject({
      type: 'MINTLAYER_EVENT',
      event: 'disconnect',
      data: { origin: window.location.origin },
    })
  })

  it('ignores revocation messages for other origins or of other types', async () => {
    setup({
      sendMessageImpl: (_message, callback) => {
        callback({ result: null })
      },
    })

    const disconnects = []
    const listener = (event) => {
      if (
        event.data?.type === 'MINTLAYER_EVENT' &&
        event.data.event === 'disconnect'
      ) {
        disconnects.push(event.data)
      }
    }
    window.addEventListener('message', listener)

    // Dispatch to every registered listener (as Chrome does): the ping
    // responder ignores these messages, and the revocation relay must
    // filter by type and origin.
    dispatchFromBackground({
      type: 'MOJITO_SESSION_REVOKED',
      origin: 'https://other-origin.example',
    })
    dispatchFromBackground({
      type: 'SOMETHING_ELSE',
      origin: window.location.origin,
    })
    await new Promise((resolve) => setTimeout(resolve, 10))
    window.removeEventListener('message', listener)

    expect(disconnects).toHaveLength(0)
  })

  it('caps concurrent pending requests: the 11th gets TOO_MANY_REQUESTS', async () => {
    setup({
      sendMessageImpl: (_message, callback) => {
        // never answer: requests stay pending
      },
    })

    const responses = []
    const collect = (id) => {
      const p = new Promise((resolve) => {
        const listener = (event) => {
          if (
            event.data?.type === 'MINTLAYER_RESPONSE' &&
            event.data.requestId === id
          ) {
            window.removeEventListener('message', listener)
            resolve(event.data)
          }
        }
        window.addEventListener('message', listener)
      })
      responses.push(p)
    }

    // 10 requests fit under the cap and are all relayed to the background
    for (let i = 0; i < 10; i += 1) {
      collect(`slot-${i}`)
      window.postMessage(
        {
          type: 'MINTLAYER_REQUEST',
          requestId: `slot-${i}`,
          method: 'checkConnection',
        },
        '*',
      )
    }
    // window message events are macrotasks: let them dispatch
    await new Promise((resolve) => setTimeout(resolve, 0))
    // 10 relayed + the load-time getSession probe
    expect(sendMessageCalls).toHaveLength(11)

    // the 11th is answered immediately with a structured error
    const eleventh = nextMessage()
    window.postMessage(
      {
        type: 'MINTLAYER_REQUEST',
        requestId: 'over-the-cap',
        method: 'checkConnection',
      },
      '*',
    )
    await expect(eleventh).resolves.toMatchObject({
      requestId: 'over-the-cap',
      error: { code: 'TOO_MANY_REQUESTS' },
    })
    // the rejected request never hit the background
    expect(sendMessageCalls).toHaveLength(11)
  })
})

describe('wallet network', () => {
  const PROVIDER_SRC = 'chrome-extension://ext-id/mojito.js'
  const ADDRESSES = { mainnet: { receiving: ['mtc1qsite'], change: [] } }
  const sessionOn = (network) => (message, callback) =>
    callback(
      message.method === 'getSession'
        ? { result: { network, address: ADDRESSES } }
        : { result: null },
    )
  const noSession = (_message, callback) => callback({ result: null })
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
  const provider = () => document.querySelector(`script[src="${PROVIDER_SRC}"]`)

  const walletEvents = () => {
    const events = []
    const listener = (event) => {
      if (event.data?.type === 'MINTLAYER_EVENT') events.push(event.data)
    }
    window.addEventListener('message', listener)
    return {
      events,
      stop: () => window.removeEventListener('message', listener),
    }
  }

  const removeScripts = () =>
    document.querySelectorAll('script').forEach((script) => script.remove())

  beforeEach(removeScripts)
  afterEach(removeScripts)

  it.each(['mainnet', 'testnet'])(
    'gives a connected site the network its session is on (%s)',
    async (network) => {
      const { events, stop } = walletEvents()
      setup({ sendMessageImpl: sessionOn(network) })
      await settle()
      stop()

      expect(sendMessageCalls[0]).toEqual({
        method: 'getSession',
        origin: window.location.origin,
      })
      expect(provider().dataset.network).toBe(network)
      expect(events).toStrictEqual([
        { type: 'MINTLAYER_EVENT', event: 'accountsChanged', data: ADDRESSES },
      ])
    },
  )

  it.each([
    ['a site that is not connected', noSession],
    ['a wallet that gives no answer', (_message, callback) => callback()],
  ])('tells %s nothing of the wallet', async (_case, sendMessageImpl) => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    const { events, stop } = walletEvents()
    setup({ sendMessageImpl })
    await settle()
    stop()

    expect(provider()).not.toBeNull()
    expect(provider().dataset.network).toBeUndefined()
    expect(events).toStrictEqual([])
    expect(error).not.toHaveBeenCalled()
    error.mockRestore()
  })

  it('injects the provider without a network it does not know', async () => {
    setup({ sendMessageImpl: sessionOn('regtest') })
    await settle()

    expect(provider()).not.toBeNull()
    expect(provider().dataset.network).toBeUndefined()
  })

  it('still injects the provider when the wallet cannot be reached', async () => {
    setup({
      sendMessageImpl: (_message, callback) => {
        global.chrome.runtime.lastError = { message: 'No receiver' }
        callback(undefined)
        global.chrome.runtime.lastError = null
      },
    })
    await settle()

    expect(provider()).not.toBeNull()
    expect(provider().dataset.network).toBeUndefined()
  })

  it('still injects the provider when the extension context is gone', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    const failure = new Error('Extension context invalidated.')
    setup({
      sendMessageImpl: () => {
        throw failure
      },
    })
    await settle()

    expect(provider()).not.toBeNull()
    expect(provider().dataset.network).toBeUndefined()
    expect(error).toHaveBeenCalledWith(
      '[Mojito] Extension context unavailable:',
      failure.message,
    )
    error.mockRestore()
  })

  it('injects the provider before the page has a head, and tidies it once loaded', async () => {
    const head = document.head
    head.remove()
    setup({ sendMessageImpl: noSession })
    await settle()

    const script = provider()
    expect(script.parentNode).toBe(document.documentElement)
    script.onload()
    expect(provider()).toBeNull()
    document.documentElement.insertBefore(head, document.body)
  })

  it('says so when the provider cannot be injected', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    const failure = new Error('Extension context invalidated.')
    setup({
      sendMessageImpl: (message, callback) => {
        global.chrome.runtime.getURL = () => {
          throw failure
        }
        noSession(message, callback)
      },
    })
    await settle()

    expect(provider()).toBeNull()
    expect(error).toHaveBeenCalledWith(
      '[Mojito] Failed to inject SDK:',
      failure,
    )
    error.mockRestore()
  })
})
