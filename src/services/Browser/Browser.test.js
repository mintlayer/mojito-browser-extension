/* eslint-disable no-undef */
const loadBrowserModule = () => {
  let moduleUnderTest

  jest.isolateModules(() => {
    // eslint-disable-next-line global-require
    moduleUnderTest = require('./Browser')
  })

  return moduleUnderTest
}

describe('Browser', () => {
  afterEach(() => {
    delete global.chrome
    delete global.browser
  })

  it('picks the chrome APIs when browser is not available', () => {
    const windows = { getCurrent: jest.fn() }
    const chromeMock = {
      runtime: { id: 'test-id', sendMessage: jest.fn() },
      storage: { local: { remove: jest.fn() } },
      windows,
    }
    global.chrome = chromeMock

    const { runtime, storage, windows: windowsApi } = loadBrowserModule()

    expect(runtime).toBe(chromeMock.runtime)
    expect(storage).toBe(chromeMock.storage)
    expect(windowsApi).toBe(chromeMock.windows)
  })

  it('picks the browser APIs when available', () => {
    const browserMock = {
      runtime: { id: 'ff-id', sendMessage: jest.fn() },
      storage: { local: { remove: jest.fn() } },
    }
    global.browser = browserMock

    const { runtime, storage } = loadBrowserModule()

    expect(runtime).toBe(browserMock.runtime)
    expect(storage).toBe(browserMock.storage)
  })

  it('exposes null APIs outside an extension', () => {
    const { runtime, storage } = loadBrowserModule()

    expect(runtime).toBeNull()
    expect(storage).toBeNull()
  })

  it('sends a result response tagged with the popup window id', async () => {
    const windows = { getCurrent: jest.fn((cb) => cb({ id: 42 })) }
    const chromeMock = {
      runtime: { id: 'test-id', sendMessage: jest.fn() },
      storage: { local: { remove: jest.fn() } },
      windows,
    }
    global.chrome = chromeMock

    const { sendPopupResponse } = loadBrowserModule()

    sendPopupResponse({
      method: 'connect',
      requestId: 'r1',
      origin: 'https://dapp.example',
      result: { address: {} },
    })
    await Promise.resolve() // flush the windows.getCurrent callback

    expect(windows.getCurrent).toHaveBeenCalled()
    expect(chromeMock.runtime.sendMessage).toHaveBeenCalledWith(
      {
        action: 'popupResponse',
        method: 'connect',
        requestId: 'r1',
        origin: 'https://dapp.example',
        windowId: 42,
        result: { address: {} },
      },
      expect.any(Function),
    )
  })

  it('sends an error response without a result field', async () => {
    const chromeMock = {
      runtime: { id: 'test-id', sendMessage: jest.fn() },
      storage: { local: { remove: jest.fn() } },
      windows: { getCurrent: jest.fn((cb) => cb({ id: 7 })) },
    }
    global.chrome = chromeMock

    const { sendPopupResponse } = loadBrowserModule()

    sendPopupResponse({
      method: 'signTransaction_reject',
      requestId: 'r2',
      origin: 'https://dapp.example',
      error: 'Transaction rejected',
    })
    await Promise.resolve()

    const payload = chromeMock.runtime.sendMessage.mock.calls[0][0]
    expect(payload.error).toBe('Transaction rejected')
    expect(payload).not.toHaveProperty('result')
  })

  it('does nothing when no extension APIs are available', () => {
    const { sendPopupResponse } = loadBrowserModule()

    expect(() =>
      sendPopupResponse({ method: 'connect', requestId: 'r3', origin: 'x' }),
    ).not.toThrow()
  })

  describe('notifyApprovalDisplayed', () => {
    it('sends exactly the approvalDisplayed ack for the request', () => {
      const chromeMock = {
        runtime: { id: 'test-id', sendMessage: jest.fn() },
        storage: { local: { remove: jest.fn() } },
      }
      global.chrome = chromeMock

      const { notifyApprovalDisplayed } = loadBrowserModule()

      notifyApprovalDisplayed('req-1')

      expect(chromeMock.runtime.sendMessage).toHaveBeenCalledTimes(1)
      const [payload, callback] = chromeMock.runtime.sendMessage.mock.calls[0]
      // exactly { action, requestId }: no extra fields
      expect(payload).toEqual({
        action: 'approvalDisplayed',
        requestId: 'req-1',
      })
      expect(callback).toEqual(expect.any(Function))

      // the fire-and-forget reply callback must tolerate a lastError
      // response (no responder is expected for this message)
      chromeMock.runtime.lastError = { message: 'No responder' }
      expect(() => callback()).not.toThrow()
    })

    it('is a no-op when the requestId is missing', () => {
      const chromeMock = {
        runtime: { id: 'test-id', sendMessage: jest.fn() },
        storage: { local: { remove: jest.fn() } },
      }
      global.chrome = chromeMock

      const { notifyApprovalDisplayed } = loadBrowserModule()

      expect(() => notifyApprovalDisplayed()).not.toThrow()
      expect(() => notifyApprovalDisplayed('')).not.toThrow()
      expect(chromeMock.runtime.sendMessage).not.toHaveBeenCalled()
    })

    it('swallows sendMessage throwing (messaging unavailable)', () => {
      const chromeMock = {
        runtime: {
          id: 'test-id',
          sendMessage: jest.fn(() => {
            throw new Error('Extension context invalidated')
          }),
        },
        storage: { local: { remove: jest.fn() } },
      }
      global.chrome = chromeMock

      const { notifyApprovalDisplayed } = loadBrowserModule()

      expect(() => notifyApprovalDisplayed('req-1')).not.toThrow()
      expect(chromeMock.runtime.sendMessage).toHaveBeenCalledTimes(1)
    })
  })

  describe('stampWalletAccount', () => {
    const withStorage = () => {
      const chromeMock = {
        runtime: { id: 'test-id', lastError: null },
        storage: { local: { set: jest.fn() } },
      }
      global.chrome = chromeMock
      return chromeMock
    }

    it('publishes the unlocked wallet as text', () => {
      const chromeMock = withStorage()
      const { stampWalletAccount } = loadBrowserModule()

      stampWalletAccount(7)

      expect(chromeMock.storage.local.set).toHaveBeenCalledTimes(1)
      expect(chromeMock.storage.local.set.mock.calls[0][0]).toEqual({
        walletAccount: '7',
      })
    })

    it('writes it once more when the write fails, and no more', () => {
      const chromeMock = withStorage()
      chromeMock.runtime.lastError = { message: 'Storage unavailable' }
      chromeMock.storage.local.set.mockImplementation((_payload, callback) =>
        callback(),
      )
      const { stampWalletAccount } = loadBrowserModule()

      stampWalletAccount('7')

      expect(chromeMock.storage.local.set).toHaveBeenCalledTimes(2)
      expect(chromeMock.storage.local.set.mock.calls[1][0]).toEqual({
        walletAccount: '7',
      })
    })

    it('writes nothing more after a write that lands', () => {
      const chromeMock = withStorage()
      chromeMock.storage.local.set.mockImplementation((_payload, callback) =>
        callback(),
      )
      const { stampWalletAccount } = loadBrowserModule()

      stampWalletAccount('7')

      expect(chromeMock.storage.local.set).toHaveBeenCalledTimes(1)
    })

    it.each([[undefined], [null], ['']])('publishes no wallet for %p', (id) => {
      const chromeMock = withStorage()
      const { stampWalletAccount } = loadBrowserModule()

      stampWalletAccount(id)

      expect(chromeMock.storage.local.set).not.toHaveBeenCalled()
    })

    it('survives a storage that throws', () => {
      const chromeMock = withStorage()
      chromeMock.storage.local.set.mockImplementation(() => {
        throw new Error('Extension context invalidated.')
      })
      const { stampWalletAccount } = loadBrowserModule()

      expect(() => stampWalletAccount('7')).not.toThrow()
    })

    it('is a no-op outside an extension', () => {
      const { stampWalletAccount } = loadBrowserModule()

      expect(() => stampWalletAccount('7')).not.toThrow()
    })
  })

  describe('notifyAccountDeleted', () => {
    const withRuntime = () => {
      const chromeMock = {
        runtime: { id: 'test-id', sendMessage: jest.fn(), lastError: null },
      }
      global.chrome = chromeMock
      return chromeMock
    }

    it('names the deleted wallet to the background', () => {
      const chromeMock = withRuntime()
      const { notifyAccountDeleted } = loadBrowserModule()

      notifyAccountDeleted(3)

      expect(chromeMock.runtime.sendMessage).toHaveBeenCalledTimes(1)
      expect(chromeMock.runtime.sendMessage.mock.calls[0][0]).toEqual({
        action: 'accountDeleted',
        account: '3',
      })
    })

    it.each([
      ['the background reports an error', { error: 'quota exceeded' }, null],
      ['the message is not delivered', undefined, { message: 'No receiver' }],
    ])('sends it once more when %s, and no more', (_case, reply, lastError) => {
      const chromeMock = withRuntime()
      chromeMock.runtime.lastError = lastError
      chromeMock.runtime.sendMessage.mockImplementation((_payload, callback) =>
        callback(reply),
      )
      const { notifyAccountDeleted } = loadBrowserModule()

      notifyAccountDeleted('3')

      expect(chromeMock.runtime.sendMessage).toHaveBeenCalledTimes(2)
    })

    it('does not send it again once the grants are revoked', () => {
      const chromeMock = withRuntime()
      chromeMock.runtime.sendMessage.mockImplementation((_payload, callback) =>
        callback({ result: { revoked: 2 } }),
      )
      const { notifyAccountDeleted } = loadBrowserModule()

      notifyAccountDeleted('3')

      expect(chromeMock.runtime.sendMessage).toHaveBeenCalledTimes(1)
    })

    it('survives messaging that throws', () => {
      const chromeMock = withRuntime()
      chromeMock.runtime.sendMessage.mockImplementation(() => {
        throw new Error('Extension context invalidated.')
      })
      const { notifyAccountDeleted } = loadBrowserModule()

      expect(() => notifyAccountDeleted('3')).not.toThrow()
    })

    it('is a no-op outside an extension', () => {
      const { notifyAccountDeleted } = loadBrowserModule()

      expect(() => notifyAccountDeleted('3')).not.toThrow()
    })
  })

  describe('refreshSiteSession', () => {
    const MINTLAYER = { receiving: ['tmt1qr'], change: ['tmt1qc'] }

    it('gives the background the wallet’s addresses', () => {
      const chromeMock = {
        runtime: { id: 'test-id', sendMessage: jest.fn(), lastError: null },
      }
      chromeMock.runtime.sendMessage.mockImplementation(
        (_payload, callback) => {
          chromeMock.runtime.lastError = { message: 'No receiver' }
          callback()
        },
      )
      global.chrome = chromeMock
      const { refreshSiteSession } = loadBrowserModule()

      refreshSiteSession({
        account: 4,
        network: 'testnet',
        mintlayer: MINTLAYER,
      })

      expect(chromeMock.runtime.sendMessage).toHaveBeenCalledTimes(1)
      expect(chromeMock.runtime.sendMessage.mock.calls[0][0]).toEqual({
        action: 'refreshSession',
        account: '4',
        network: 'testnet',
        mintlayer: MINTLAYER,
      })
    })

    it('survives messaging that throws', () => {
      global.chrome = {
        runtime: {
          sendMessage: jest.fn(() => {
            throw new Error('Extension context invalidated.')
          }),
        },
      }
      const { refreshSiteSession } = loadBrowserModule()

      expect(() =>
        refreshSiteSession({ account: 4, network: 'testnet', mintlayer: {} }),
      ).not.toThrow()
    })

    it('is a no-op outside an extension', () => {
      const { refreshSiteSession } = loadBrowserModule()

      expect(() =>
        refreshSiteSession({ account: 4, network: 'testnet', mintlayer: {} }),
      ).not.toThrow()
    })
  })

  describe('holdApprovalPanel', () => {
    const portMock = () => {
      const listeners = []
      return {
        listeners,
        onDisconnect: { addListener: jest.fn((fn) => listeners.push(fn)) },
      }
    }
    const withPorts = (...ports) => {
      const chromeMock = {
        runtime: {
          id: 'test-id',
          lastError: null,
          connect: jest.fn(() => ports.shift()),
        },
      }
      global.chrome = chromeMock
      return chromeMock
    }

    it('opens one port named after the panel’s window', () => {
      const chromeMock = withPorts(portMock())
      const { holdApprovalPanel } = loadBrowserModule()

      holdApprovalPanel(12)
      holdApprovalPanel(12)

      expect(chromeMock.runtime.connect).toHaveBeenCalledTimes(1)
      expect(chromeMock.runtime.connect).toHaveBeenCalledWith({
        name: 'approval-panel:12',
      })
    })

    it('opens it again once the background has gone', () => {
      const first = portMock()
      const chromeMock = withPorts(first, portMock())
      const { holdApprovalPanel } = loadBrowserModule()

      holdApprovalPanel(12)
      first.listeners[0]()
      holdApprovalPanel(12)

      expect(chromeMock.runtime.connect).toHaveBeenCalledTimes(2)
    })

    it('opens nothing without a window id', () => {
      const chromeMock = withPorts(portMock())
      const { holdApprovalPanel } = loadBrowserModule()

      holdApprovalPanel(null)

      expect(chromeMock.runtime.connect).not.toHaveBeenCalled()
    })

    it.each([
      [
        'the port cannot be opened',
        () => {
          throw new Error('Extension context invalidated.')
        },
      ],
      [
        'the port cannot be watched',
        () => ({
          onDisconnect: {
            addListener: () => {
              throw new Error('Extension context invalidated.')
            },
          },
        }),
      ],
    ])('tries again later when %s', (_case, firstConnect) => {
      const chromeMock = withPorts(portMock())
      chromeMock.runtime.connect
        .mockImplementationOnce(firstConnect)
        .mockImplementationOnce(() => portMock())
      const { holdApprovalPanel } = loadBrowserModule()

      expect(() => holdApprovalPanel(12)).not.toThrow()
      holdApprovalPanel(12)

      expect(chromeMock.runtime.connect).toHaveBeenCalledTimes(2)
    })

    it('is a no-op outside an extension', () => {
      const { holdApprovalPanel } = loadBrowserModule()

      expect(() => holdApprovalPanel(12)).not.toThrow()
    })
  })
})
