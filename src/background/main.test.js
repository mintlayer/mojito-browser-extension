/**
 * Tests for the background service worker (src/background/main.js) covering
 * the bridge-integration contract: connect approval + session persistence
 * (addressesByChain + network), structured error codes, sign-request network
 * stamping, and disconnect actually revoking the session.
 */
const { initBackground } = require('./main.js')

const EXT_ID = 'ext-id-123'

const dappSender = {
  id: 'some-site',
  origin: 'https://bridge.example',
  url: 'https://bridge.example/page',
}
// Chromium content-script senders carry the tab the dApp runs in: the
// side-panel approval surface keys its requests off the tab's WINDOW id.
const tabDappSender = {
  ...dappSender,
  tab: { id: 5, windowId: 3 },
}
const extensionSender = {
  id: EXT_ID,
  origin: `chrome-extension://${EXT_ID}`,
  url: `chrome-extension://${EXT_ID}/index.html`,
}

describe('background service worker', () => {
  let messageListeners
  let storageData
  let createdWindows
  let windowRemovedListeners
  let storageChangeListeners
  let connectListeners

  const loadBackground = () => {
    // The WXT entrypoint wraps the original IIFE body in a factory; each
    // test boots a fresh worker instance by invoking it again.
    initBackground()
  }

  const dispatch = (message, sender) => {
    // The reply object is stable: an async approval answers the ORIGINAL
    // dispatch's channel later (e.g. from a popupResponse dispatch).
    const reply = { current: undefined }
    const sendResponse = (response) => {
      reply.current = response
    }
    let keptOpen = false
    for (const listener of messageListeners) {
      // listeners return true when they will respond asynchronously
      // eslint-disable-next-line no-return-assign
      keptOpen = keptOpen || listener(message, sender, sendResponse) === true
    }
    return { reply, keptOpen }
  }

  beforeEach(() => {
    jest.resetModules()
    messageListeners = []
    storageData = {}
    createdWindows = []
    windowRemovedListeners = []
    storageChangeListeners = []
    connectListeners = []

    global.browser = undefined
    global.chrome = {
      runtime: {
        id: EXT_ID,
        getURL: (p) => `chrome-extension://${EXT_ID}/${p}`,
        getManifest: () => ({ version: '1.6.1' }),
        onMessage: {
          addListener: (fn) => messageListeners.push(fn),
        },
        onConnect: {
          addListener: (fn) => connectListeners.push(fn),
        },
        // self-healing sweep registers itself here on load
        onInstalled: { addListener: jest.fn() },
        onStartup: { addListener: jest.fn() },
        lastError: null,
      },
      // used by the sweep to re-inject dead content scripts
      scripting: {
        executeScript: jest.fn().mockResolvedValue([]),
      },
      storage: {
        local: {
          get: (keys, cb) => {
            const result = {}
            for (const key of keys) {
              if (key in storageData)
                result[key] = JSON.parse(JSON.stringify(storageData[key]))
            }
            cb(result)
          },
          set: (obj, cb) => {
            Object.assign(storageData, JSON.parse(JSON.stringify(obj)))
            cb && cb()
          },
          remove: (key, cb) => {
            delete storageData[key]
            cb && cb()
          },
        },
        // the background tracks the wallet UI's active network through the
        // 'networkType' key it persists to chrome.storage.local
        onChanged: {
          addListener: (fn) => storageChangeListeners.push(fn),
        },
      },
      windows: {
        create: jest.fn((opts, cb) => {
          const win = { id: 700 + createdWindows.length }
          createdWindows.push(win)
          cb(win)
        }),
        get: (id, cb) => cb({ id }),
        update: (id, opts, cb) => cb && cb({ id }),
        // the overlap model DISMISSES the losing surface instead of
        // letting it steal/replace the winner
        remove: jest.fn((id, cb) => cb && cb()),
        // the background registers cleanup here: an approval window closed
        // without a decision must answer (cancel) the waiting dApp instead
        // of hanging it forever
        onRemoved: { addListener: (fn) => windowRemovedListeners.push(fn) },
      },
      sidePanel: {
        open: jest.fn().mockResolvedValue(undefined),
      },
      // used only by notifyOriginRevoked (revocation broadcast to open tabs)
      tabs: {
        query: jest.fn((query, cb) => cb([{ id: 1 }, { id: 2 }])),
        sendMessage: jest.fn(),
      },
    }

    loadBackground()
  })

  const sessionData = {
    address: { testnet: { receiving: ['tmtc1qabc'], change: ['tmtc1qchg'] } },
    addressesByChain: {
      mintlayer: { receiving: ['tmtc1qabc'], change: ['tmtc1qchg'] },
    },
    network: 'testnet',
  }

  // Approvals are routed by a BACKGROUND-GENERATED opaque id (the dApp's
  // requestId is never used for routing). The approval UI echoes the id it
  // was given via storage — tests do the same.
  const internalIdFor = (windowId) =>
    storageData[`pendingRequest:${windowId}`]?.requestId

  describe('connect', () => {
    it('opens one approval window and keeps the channel open', () => {
      const { reply, keptOpen } = dispatch(
        { requestId: 'r1', method: 'connect', params: {} },
        dappSender,
      )

      expect(reply.current).toBeUndefined()
      expect(keptOpen).toBe(true)
      expect(createdWindows).toHaveLength(1)
      // keyed by the window that will show the approval
      expect(storageData['pendingRequest:700']).toMatchObject({
        action: 'connect',
        origin: 'https://bridge.example',
        requestId: expect.any(String),
      })
    })

    it('persists the full session (addressesByChain + network) on approval', () => {
      // the approval answers the ORIGINAL connect channel
      const connect = dispatch(
        { requestId: 'r1', method: 'connect', params: {} },
        dappSender,
      )
      dispatch(
        {
          action: 'popupResponse',
          method: 'connect',
          requestId: internalIdFor(700),
          origin: 'https://bridge.example',
          windowId: 700,
          result: sessionData,
        },
        extensionSender,
      )

      expect(connect.reply.current.result).toEqual(sessionData)
      expect(
        storageData.connectedSites['https://bridge.example'],
      ).toMatchObject({
        address: sessionData.address,
        addressesByChain: sessionData.addressesByChain,
        network: 'testnet',
      })
      // the pending request is consumed
      expect(storageData['pendingRequest:700']).toBeUndefined()
    })

    it('rejects with USER_REJECTED when the wallet denies', () => {
      const connect = dispatch(
        { requestId: 'r2', method: 'connect', params: {} },
        dappSender,
      )
      dispatch(
        {
          action: 'popupResponse',
          method: 'connect',
          requestId: internalIdFor(700),
          origin: 'https://bridge.example',
          windowId: 700,
          result: null,
        },
        extensionSender,
      )

      expect(connect.reply.current.error).toMatchObject({
        code: 'USER_REJECTED',
        message: expect.stringContaining('rejected'),
      })
    })

    it.each([
      [
        'Transaction rejected',
        { code: 'USER_REJECTED', message: 'Transaction rejected' },
      ],
      [
        '',
        {
          code: 'USER_REJECTED',
          message: 'User rejected the request in the wallet',
        },
      ],
      [
        { code: 'WRONG_NETWORK', message: 'Switch the wallet network' },
        { code: 'WRONG_NETWORK', message: 'Switch the wallet network' },
      ],
      [
        { message: 'no code given' },
        {
          code: 'USER_REJECTED',
          message: 'User rejected the request in the wallet',
        },
      ],
    ])(
      'tells the site why it was turned down, with a code (%j)',
      (error, answer) => {
        const connect = dispatch(
          { requestId: 'r3', method: 'connect', params: {} },
          dappSender,
        )
        dispatch(
          {
            action: 'popupResponse',
            method: 'connect_reject',
            requestId: internalIdFor(700),
            origin: 'https://bridge.example',
            windowId: 700,
            error,
          },
          extensionSender,
        )

        expect(connect.reply.current.error).toStrictEqual(answer)
      },
    )

    it('answers an already-connected site immediately, without a popup', () => {
      const connect = dispatch(
        { requestId: 'r1', method: 'connect', params: {} },
        dappSender,
      )
      dispatch(
        {
          action: 'popupResponse',
          method: 'connect',
          requestId: internalIdFor(700),
          origin: 'https://bridge.example',
          windowId: 700,
          result: sessionData,
        },
        extensionSender,
      )

      const { keptOpen } = dispatch(
        { requestId: 'r9', method: 'connect', params: {} },
        dappSender,
      )
      expect(keptOpen).toBe(false)
      expect(createdWindows).toHaveLength(1) // no second window
      // the repeat request is answered synchronously with the stored session
      const repeat = dispatch(
        { requestId: 'r10', method: 'connect', params: {} },
        dappSender,
      )
      expect(
        repeat.reply.current.result.addressesByChain.mintlayer.receiving,
      ).toEqual(['tmtc1qabc'])
    })

    it('ignores popup responses from non-extension senders', () => {
      dispatch({ requestId: 'r1', method: 'connect', params: {} }, dappSender)
      const { reply } = dispatch(
        {
          action: 'popupResponse',
          method: 'connect',
          requestId: internalIdFor(700),
          origin: 'https://bridge.example',
          result: sessionData,
        },
        dappSender, // a web page trying to forge an approval
      )

      expect(reply.current).toBeUndefined()
    })

    // `permissions` is dApp-supplied and the approval page renders it:
    // whatever shape arrives, the pending request carries ONLY an array of
    // strings (non-array values become empty, non-string entries are
    // dropped) on every approval surface.
    describe('dApp-supplied permissions', () => {
      const permissionCases = [
        ['a number', 42, []],
        ['an object', {}, []],
        ['a string', 'bitcoin', []],
        ['null', null, []],
        ['a mixed array', [null, 42, 'bitcoin', {}], ['bitcoin']],
        ['an array of strings', ['bitcoin'], ['bitcoin']],
      ]

      const connectWith = (permissions, sender) =>
        dispatch(
          { requestId: 'r1', method: 'connect', params: { permissions } },
          sender,
        )

      it.each(permissionCases)(
        'popup approval: permissions given as %s',
        (_shape, permissions, expected) => {
          connectWith(permissions, dappSender)

          expect(storageData['pendingRequest:700'].permissions).toEqual(
            expected,
          )
        },
      )

      // the panel path persists the request only after sidePanel.open settles
      const flushMicrotasks = async () => {
        await Promise.resolve()
        await Promise.resolve()
        await Promise.resolve()
      }

      it.each(permissionCases)(
        'side panel approval: permissions given as %s',
        async (_shape, permissions, expected) => {
          connectWith(permissions, tabDappSender)
          await flushMicrotasks()

          expect(storageData['pendingRequest:3'].permissions).toEqual(expected)
        },
      )

      it.each(permissionCases)(
        'popup fallback approval: permissions given as %s',
        async (_shape, permissions, expected) => {
          global.chrome.sidePanel.open.mockRejectedValue(
            new Error('no gesture'),
          )
          connectWith(permissions, tabDappSender)
          await flushMicrotasks()

          // the fallback persists under ITS window id, never the panel's
          expect(storageData['pendingRequest:3']).toBeUndefined()
          expect(storageData['pendingRequest:700'].permissions).toEqual(
            expected,
          )
        },
      )
    })
  })

  describe('signTransaction', () => {
    beforeEach(() => {
      // establish a connection first
      dispatch({ requestId: 'r1', method: 'connect', params: {} }, dappSender)
      dispatch(
        {
          action: 'popupResponse',
          method: 'connect',
          requestId: internalIdFor(700),
          origin: 'https://bridge.example',
          windowId: 700,
          result: sessionData,
        },
        extensionSender,
      )
    })

    it('stamps the request with the session network for the wrong-chain guard', () => {
      const { keptOpen } = dispatch(
        {
          requestId: 's1',
          method: 'signTransaction',
          params: { txData: { JSONRepresentation: {} } },
        },
        dappSender,
      )

      expect(keptOpen).toBe(true)
      expect(storageData['pendingRequest:701']).toMatchObject({
        action: 'signTransaction',
        network: 'testnet',
        data: { txData: { JSONRepresentation: {} } },
      })
    })

    it('asks the user for a swap secret on behalf of a connected site', () => {
      const { keptOpen } = dispatch(
        { requestId: 'h1', method: 'requestSecretHash', params: {} },
        dappSender,
      )

      expect(keptOpen).toBe(true)
      expect(storageData['pendingRequest:701']).toMatchObject({
        action: 'requestSecretHash',
        network: 'testnet',
        data: {},
      })
    })

    it('asks the user to sign a challenge from a connected site', () => {
      const { keptOpen } = dispatch(
        {
          requestId: 'c2',
          method: 'signChallenge',
          params: { message: 'hi' },
        },
        dappSender,
      )

      expect(keptOpen).toBe(true)
      expect(storageData['pendingRequest:701']).toMatchObject({
        action: 'signChallenge',
        network: 'testnet',
        data: { message: 'hi' },
      })
    })

    it('rejects with NOT_CONNECTED when the site never connected', () => {
      const { reply } = dispatch(
        { requestId: 's2', method: 'signTransaction', params: {} },
        {
          id: 'other',
          origin: 'https://evil.example',
          url: 'https://evil.example/',
        },
      )

      expect(reply.current.error).toMatchObject({ code: 'NOT_CONNECTED' })
    })
  })

  describe('getSession / disconnect (restore + revocation)', () => {
    it('returns the full session for a connected origin', () => {
      storageData.connectedSites = {
        'https://bridge.example': { ...sessionData, timestamp: 1 },
      }
      // re-sync the worker's in-memory map via a connect+approve
      dispatch({ requestId: 'r1', method: 'connect', params: {} }, dappSender)
      dispatch(
        {
          action: 'popupResponse',
          method: 'connect',
          requestId: internalIdFor(700),
          origin: 'https://bridge.example',
          windowId: 700,
          result: sessionData,
        },
        extensionSender,
      )

      const { reply: getSessionReply } = dispatch(
        { method: 'getSession' },
        dappSender,
      )
      expect(getSessionReply.current.result).toEqual({
        address: sessionData.address,
        addressesByChain: sessionData.addressesByChain,
        network: 'testnet',
      })
    })

    it('disconnect revokes the grant: getSession returns null afterwards', () => {
      dispatch({ requestId: 'r1', method: 'connect', params: {} }, dappSender)
      dispatch(
        {
          action: 'popupResponse',
          method: 'connect',
          requestId: internalIdFor(700),
          origin: 'https://bridge.example',
          windowId: 700,
          result: sessionData,
        },
        extensionSender,
      )

      const { reply } = dispatch({ method: 'disconnect' }, dappSender)
      expect(reply.current.result).toBe(true)
      expect(
        storageData.connectedSites['https://bridge.example'],
      ).toBeUndefined()

      const session = dispatch({ method: 'getSession' }, dappSender)
      expect(session.reply.current.result).toBeNull()
    })

    it('ignores disconnect forged from a web page sender', () => {
      // forge from a different origin: it must not delete the target origin
      storageData.connectedSites = {
        'https://bridge.example': { address: sessionData.address },
      }
      const { reply } = dispatch(
        { method: 'disconnect' },
        {
          id: 'other',
          origin: 'https://evil.example',
          url: 'https://evil.example/',
        },
      )

      expect(reply.current.result).toBe(true) // nothing to delete for evil.example
      // and it only deletes its OWN origin — bridge.example untouched
      // (in-memory map is seeded through connect/approve only, so assert
      // via a real connect+approve cycle):
      dispatch({ requestId: 'r1', method: 'connect', params: {} }, dappSender)
      dispatch(
        {
          action: 'popupResponse',
          method: 'connect',
          requestId: internalIdFor(700),
          origin: 'https://bridge.example',
          windowId: 700,
          result: sessionData,
        },
        extensionSender,
      )
      dispatch(
        { method: 'disconnect' },
        {
          id: 'other',
          origin: 'https://evil.example',
          url: 'https://evil.example/',
        },
      )
      expect(storageData.connectedSites['https://bridge.example']).toBeDefined()
    })
  })

  describe('errors', () => {
    it('unknown methods get a machine-readable code', () => {
      const { reply } = dispatch({ method: 'getXPub' }, dappSender)
      expect(reply.current.error).toMatchObject({
        code: 'UNSUPPORTED_METHOD',
        message: expect.stringContaining('getXPub'),
      })
    })
  })
  describe('concurrent approval windows (the blocker scenario)', () => {
    it('a connect window and a signing window keep separate pending requests', () => {
      // origin A opens a connect approval (window 700) and approves it
      dispatch(
        { requestId: 'r1', method: 'connect', params: {} },
        {
          id: 'site-a',
          origin: 'https://a.example',
          url: 'https://a.example/',
        },
      )
      dispatch(
        {
          action: 'popupResponse',
          method: 'connect',
          requestId: internalIdFor(700),
          origin: 'https://a.example',
          windowId: 700,
          result: {
            address: { testnet: { receiving: ['tmtc1qabc'], change: [] } },
            addressesByChain: {
              mintlayer: { receiving: ['tmtc1qabc'], change: [] },
            },
            network: 'testnet',
          },
        },
        extensionSender,
      )
      // while A's connect window is pending, a signing approval opens
      // (window 701) for the same origin
      dispatch(
        {
          requestId: 's1',
          method: 'signTransaction',
          params: { txData: { JSONRepresentation: {} } },
        },
        {
          id: 'site-a',
          origin: 'https://a.example',
          url: 'https://a.example/',
        },
      )

      // the connect request was consumed on approval; the signing window
      // has its own record — the two never overwrote each other
      expect(storageData['pendingRequest:700']).toBeUndefined()
      expect(storageData['pendingRequest:701']).toMatchObject({
        action: 'signTransaction',
        requestId: expect.any(String),
        network: 'testnet',
      })
    })
  })

  // ── S1 regression: request-id collision cannot cross-deliver results ──
  // Approvals are routed by the background's internal opaque id. Two pages
  // sending the SAME dApp requestId must get independent internal ids and
  // their answers must go to their own channels only.
  it('keeps identical dApp requestIds on different origins isolated', async () => {
    const flush = async () => {
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    }
    const victim = {
      ...tabDappSender,
      origin: 'https://shop.example',
      url: 'https://shop.example/page',
    }
    const attacker = {
      ...tabDappSender,
      origin: 'https://evil.example',
      url: 'https://evil.example/page',
      tab: { id: 6, windowId: 9 },
    }

    // Pre-grant the victim so it can sign; the attacker never connects.
    dispatch({ requestId: 'pre', method: 'connect', params: {} }, victim)
    await flush()
    dispatch(
      {
        action: 'popupResponse',
        method: 'connect',
        requestId: internalIdFor(3),
        origin: 'https://shop.example',
        windowId: 3,
        result: sessionData,
      },
      extensionSender,
    )
    expect(storageData['connectedSites']['https://shop.example']).toBeTruthy()

    // SAME dApp requestId from two origins, two approval slots:
    const sign = dispatch(
      { requestId: 'dup', method: 'signTransaction', params: {} },
      victim,
    )
    await flush()
    const connect = dispatch(
      { requestId: 'dup', method: 'connect', params: {} },
      attacker,
    )
    await flush()

    // both approvals are live with independent internal ids
    expect(storageData['pendingRequest:3'].requestId).not.toBe('dup')
    expect(typeof storageData['pendingRequest:3'].requestId).toBe('string')
    expect(sign.reply.current).toBeUndefined()
    expect(connect.reply.current).toBeUndefined()

    // the user approves the VICTIM's signing request
    dispatch(
      {
        action: 'popupResponse',
        method: 'signTransaction_approve',
        requestId: storageData['pendingRequest:3'].requestId,
        origin: 'https://shop.example',
        windowId: 3,
        result: { signedTxHex: 'deadbeef' },
      },
      extensionSender,
    )

    // the signature lands on the VICTIM's channel…
    expect(sign.reply.current).toMatchObject({
      result: { signedTxHex: 'deadbeef' },
    })
    // …and NEVER on the attacker's waiting connect channel
    expect(connect.reply.current).toBeUndefined()

    // the attacker's connect approval is still live and answers only its
    // own channel when approved
    dispatch(
      {
        action: 'popupResponse',
        method: 'connect',
        requestId: storageData['pendingRequest:9'].requestId,
        origin: 'https://evil.example',
        windowId: 9,
        result: sessionData,
      },
      extensionSender,
    )
    expect(connect.reply.current).toMatchObject({ result: sessionData })
  })

  describe('side-panel approval surface (dApp request from a tab)', () => {
    // The mock sidePanel.open resolves immediately, but the pending request
    // is persisted only in the .then() of that promise (gesture-first
    // ordering): storage assertions need a microtask flush first.
    const flushMicrotasks = async () => {
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    }

    it('opens the side panel on the dApp tab instead of a popup window', async () => {
      const { reply, keptOpen } = dispatch(
        { requestId: 'r1', method: 'connect', params: {} },
        tabDappSender,
      )

      // gesture-first ordering: sidePanel.open is called SYNCHRONOUSLY when
      // the dApp request arrives — Chrome silently no-ops a gestureless
      // open, and the user gesture that produced this request can expire
      // across async hops (e.g. a storage round-trip). This assertion
      // deliberately stays before any await.
      expect(global.chrome.sidePanel.open).toHaveBeenCalledWith({ tabId: 5 })
      // the panel path creates NO popup window
      expect(createdWindows).toHaveLength(0)

      // the pending request is persisted only AFTER the open promise
      // resolves
      await flushMicrotasks()

      // the request is keyed by the dApp tab's WINDOW id (3), not the tab id
      expect(storageData['pendingRequest:3']).toMatchObject({
        action: 'connect',
        origin: 'https://bridge.example',
        requestId: expect.any(String),
      })
      expect(storageData['pendingRequest:5']).toBeUndefined()
      // the channel stays open until the approval answers it
      expect(keptOpen).toBe(true)
      expect(reply.current).toBeUndefined()
    })

    it('falls back to a popup window when the side panel cannot open', async () => {
      global.chrome.sidePanel.open.mockRejectedValue(new Error('no gesture'))

      const connect = dispatch(
        { requestId: 'r1', method: 'connect', params: {} },
        tabDappSender,
      )
      expect(connect.keptOpen).toBe(true)

      // let the sidePanel.open rejection settle and the fallback run
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()

      expect(global.chrome.sidePanel.open).toHaveBeenCalledWith({ tabId: 5 })
      // the fallback opens ONE popup window (id 700 per the mock)
      expect(createdWindows).toHaveLength(1)
      // the request now lives under the popup's window id
      expect(storageData['pendingRequest:700']).toMatchObject({
        action: 'connect',
        origin: 'https://bridge.example',
        requestId: expect.any(String),
      })
      // the panel registration was rolled back
      expect(storageData['pendingRequest:3']).toBeUndefined()

      // approving in the popup resolves the ORIGINAL dApp channel
      dispatch(
        {
          action: 'popupResponse',
          method: 'connect',
          requestId: internalIdFor(700),
          origin: 'https://bridge.example',
          windowId: 700,
          result: sessionData,
        },
        extensionSender,
      )

      expect(connect.reply.current.result).toEqual(sessionData)
      // and the pending request is consumed
      expect(storageData['pendingRequest:700']).toBeUndefined()
    })

    it('answers REQUEST_IN_PROGRESS for a second request while the panel approval is pending', () => {
      dispatch(
        { requestId: 'r1', method: 'connect', params: {} },
        tabDappSender,
      )

      const second = dispatch(
        { requestId: 'r2', method: 'connect', params: {} },
        tabDappSender,
      )

      expect(second.reply.current).toMatchObject({
        error: { code: 'REQUEST_IN_PROGRESS' },
      })
      expect(second.keptOpen).toBe(false)
      // the busy answer must not have opened any approval window
      expect(createdWindows).toHaveLength(0)
    })

    // Chrome silently no-ops sidePanel.open() without a user gesture: the
    // promise resolves but nothing opens. The background therefore waits for
    // an `approvalDisplayed` ack from the panel and, when none arrives
    // within 8s, opens a popup as a SECOND surface (never a replacement):
    // the panel registration is kept so a late-loading panel can still
    // claim the request — the first surface to display or answer owns it.
    describe('ack-or-fallback (silent sidePanel.open no-op)', () => {
      it('cancels the popup fallback when the panel acks approvalDisplayed in time', async () => {
        jest.useFakeTimers()
        try {
          const connect = dispatch(
            { requestId: 'r1', method: 'connect', params: {} },
            tabDappSender,
          )
          expect(connect.keptOpen).toBe(true)

          // let sidePanel.open resolve
          await flushMicrotasks()
          expect(createdWindows).toHaveLength(0)

          // the panel confirms it rendered the approval
          dispatch(
            { action: 'approvalDisplayed', requestId: internalIdFor(3) },
            extensionSender,
          )

          // the fallback popup would have fired within this window
          jest.advanceTimersByTime(8000)
          await flushMicrotasks()

          // NO popup was created
          expect(createdWindows).toHaveLength(0)
          expect(storageData['pendingRequest:700']).toBeUndefined()
          // the panel registration survives: the panel owns this request now
          expect(storageData['pendingRequest:3']).toMatchObject({
            action: 'connect',
            requestId: expect.any(String),
          })
          // the dApp's channel is still open, awaiting the panel's decision
          expect(connect.reply.current).toBeUndefined()
        } finally {
          jest.useRealTimers()
        }
      })

      it('opens a popup as a second surface when no ack arrives within 8s', async () => {
        jest.useFakeTimers()
        try {
          const connect = dispatch(
            { requestId: 'r1', method: 'connect', params: {} },
            tabDappSender,
          )
          expect(connect.keptOpen).toBe(true)

          await flushMicrotasks()
          // sidePanel.open resolved, but the panel never acked
          expect(createdWindows).toHaveLength(0)

          jest.advanceTimersByTime(8000)
          await flushMicrotasks()

          // the panel registration is NOT rolled back: a late-loading panel
          // may still claim the request
          expect(storageData['pendingRequest:3']).toMatchObject({
            action: 'connect',
            requestId: expect.any(String),
          })
          // ...and a POPUP opened as a second surface, keyed by its own
          // window id ALONGSIDE the panel's key
          expect(createdWindows).toHaveLength(1)
          expect(storageData['pendingRequest:700']).toMatchObject({
            action: 'connect',
            origin: 'https://bridge.example',
            requestId: expect.any(String),
          })
          // the ORIGINAL dApp channel is still the one being answered
          expect(connect.reply.current).toBeUndefined()

          // the popup answering owns the request: the dApp is resolved and
          // BOTH surfaces' pending requests are withdrawn
          dispatch(
            {
              action: 'popupResponse',
              method: 'connect',
              requestId: internalIdFor(700),
              origin: 'https://bridge.example',
              windowId: 700,
              result: sessionData,
            },
            extensionSender,
          )
          expect(connect.reply.current.result).toEqual(sessionData)
          expect(storageData['pendingRequest:700']).toBeUndefined()
          expect(storageData['pendingRequest:3']).toBeUndefined()
        } finally {
          jest.useRealTimers()
        }
      })

      // Regression for the approval-ack fix: the panel's ack must cancel the
      // 8s popup-fallback timer for ITS request only — a later request that
      // never gets an ack still opens a second-surface popup.
      it('cancels only the acked request: a later unacked request still falls back', async () => {
        jest.useFakeTimers()
        try {
          // request 1: the panel acks it after opening
          const first = dispatch(
            { requestId: 'r1', method: 'connect', params: {} },
            tabDappSender,
          )
          expect(first.keptOpen).toBe(true)
          await flushMicrotasks()

          dispatch(
            { action: 'approvalDisplayed', requestId: internalIdFor(3) },
            extensionSender,
          )

          // past the 8s fallback deadline: NO popup for the acked request
          jest.advanceTimersByTime(8000)
          await flushMicrotasks()
          expect(global.chrome.windows.create).not.toHaveBeenCalled()
          expect(createdWindows).toHaveLength(0)
          // the panel still owns the request
          expect(storageData['pendingRequest:3']).toMatchObject({
            action: 'connect',
            requestId: expect.any(String),
          })

          // free the panel slot by rejecting r1 (as the approval page does)
          dispatch(
            {
              action: 'popupResponse',
              method: 'connect',
              requestId: internalIdFor(3),
              origin: 'https://bridge.example',
              windowId: 3,
              result: null,
            },
            extensionSender,
          )
          expect(first.reply.current.error).toMatchObject({
            code: 'USER_REJECTED',
          })

          // request 2 from the same tab: NEVER acked
          const second = dispatch(
            { requestId: 'r2', method: 'connect', params: {} },
            tabDappSender,
          )
          expect(second.keptOpen).toBe(true)
          await flushMicrotasks()
          expect(createdWindows).toHaveLength(0)

          jest.advanceTimersByTime(8000)
          await flushMicrotasks()

          // the unacked request opened a second-surface popup
          expect(global.chrome.windows.create).toHaveBeenCalledTimes(1)
          expect(createdWindows).toHaveLength(1)
          expect(storageData['pendingRequest:700']).toMatchObject({
            action: 'connect',
            origin: 'https://bridge.example',
            requestId: expect.any(String),
          })
          // the panel registration is NOT rolled back: it was re-keyed for
          // the new request and now holds r2 until a surface claims it
          expect(storageData['pendingRequest:3']).toMatchObject({
            requestId: expect.any(String),
          })
        } finally {
          jest.useRealTimers()
        }
      })

      it('ignores an approvalDisplayed ack forged from a web page sender', async () => {
        jest.useFakeTimers()
        try {
          dispatch(
            { requestId: 'r1', method: 'connect', params: {} },
            tabDappSender,
          )

          await flushMicrotasks()

          // a dApp page tries to forge the panel's "displayed" ack
          dispatch(
            { action: 'approvalDisplayed', requestId: internalIdFor(700) },
            dappSender,
          )

          jest.advanceTimersByTime(8000)
          await flushMicrotasks()

          // the forged ack was ignored: the popup fallback happened anyway
          expect(createdWindows).toHaveLength(1)
          expect(storageData['pendingRequest:700']).toMatchObject({
            requestId: expect.any(String),
          })
          // the overlap keeps the panel's registration alive (no-steal
          // model) — only an ack from a wallet page may arbitrate
          expect(storageData['pendingRequest:3']).toMatchObject({
            requestId: expect.any(String),
          })
        } finally {
          jest.useRealTimers()
        }
      })
    })

    // The no-steal overlap model: while a panel approval is pending, the
    // fallback popup opens as a SECOND surface and the first surface to
    // display (approvalDisplayed ack, carrying its own window id) or answer
    // (popupResponse) owns the request — the loser is dismissed. These
    // tests pin the arbitration contract from both sides.
    describe('overlap arbitration (panel vs second-surface popup)', () => {
      const openOverlap = async () => {
        const connect = dispatch(
          { requestId: 'r1', method: 'connect', params: {} },
          tabDappSender,
        )
        expect(connect.keptOpen).toBe(true)
        await flushMicrotasks()
        // the panel never acked: the fallback popup (window 700) opens as a
        // second surface while the panel key (pendingRequest:3) survives
        jest.advanceTimersByTime(8000)
        await flushMicrotasks()
        expect(createdWindows).toHaveLength(1)
        expect(storageData['pendingRequest:3']).toMatchObject({
          requestId: expect.any(String),
        })
        expect(storageData['pendingRequest:700']).toMatchObject({
          requestId: expect.any(String),
        })
        return connect
      }

      it('late panel ack closes the overlap popup and keeps the approval in the panel', async () => {
        jest.useFakeTimers()
        try {
          const connect = await openOverlap()

          // the panel (window 3) finally displays the request
          dispatch(
            {
              action: 'approvalDisplayed',
              requestId: internalIdFor(3),
              windowId: 3,
            },
            extensionSender,
          )
          await flushMicrotasks()

          // the overlap popup was dismissed and unregistered, but the
          // panel's key survives — the panel owns the approval now
          expect(global.chrome.windows.remove).toHaveBeenCalledWith(
            700,
            expect.any(Function),
          )
          expect(storageData['pendingRequest:700']).toBeUndefined()
          expect(storageData['pendingRequest:3']).toMatchObject({
            requestId: expect.any(String),
          })
          // the dApp is still waiting for the panel's decision
          expect(connect.reply.current).toBeUndefined()

          // answering in the panel resolves the dApp
          dispatch(
            {
              action: 'popupResponse',
              method: 'connect',
              requestId: internalIdFor(3),
              origin: 'https://bridge.example',
              windowId: 3,
              result: sessionData,
            },
            extensionSender,
          )
          expect(connect.reply.current.result).toEqual(sessionData)
        } finally {
          jest.useRealTimers()
        }
      })

      it('popup displaying first claims the request and withdraws the panel key', async () => {
        jest.useFakeTimers()
        try {
          const connect = await openOverlap()

          // the popup (window 700) displayed the request first
          dispatch(
            {
              action: 'approvalDisplayed',
              requestId: internalIdFor(700),
              windowId: 700,
            },
            extensionSender,
          )
          await flushMicrotasks()

          // the popup became the sole owner WITHOUT being dismissed, and
          // the panel key is withdrawn so a late-loading panel cannot
          // prompt for an already-claimed request
          expect(global.chrome.windows.remove).not.toHaveBeenCalled()
          expect(storageData['pendingRequest:3']).toBeUndefined()
          expect(storageData['pendingRequest:700']).toMatchObject({
            requestId: expect.any(String),
          })

          // the popup closing without a decision cancels the dApp request —
          // no live surface is left to answer it
          for (const listener of windowRemovedListeners) listener(700)
          expect(connect.reply.current.error).toMatchObject({
            code: 'REQUEST_CANCELLED',
          })
        } finally {
          jest.useRealTimers()
        }
      })

      it('panel answering during overlap dismisses the popup', async () => {
        jest.useFakeTimers()
        try {
          const connect = await openOverlap()

          // the user answers in the PANEL while the overlap popup is open
          dispatch(
            {
              action: 'popupResponse',
              method: 'connect',
              requestId: internalIdFor(3),
              origin: 'https://bridge.example',
              windowId: 3,
              result: sessionData,
            },
            extensionSender,
          )
          await flushMicrotasks()

          // the decision reaches the dApp and the losing popup surface is
          // dismissed with its pending key withdrawn
          expect(connect.reply.current.result).toEqual(sessionData)
          expect(global.chrome.windows.remove).toHaveBeenCalledWith(
            700,
            expect.any(Function),
          )
          expect(storageData['pendingRequest:700']).toBeUndefined()
          expect(storageData['pendingRequest:3']).toBeUndefined()
        } finally {
          jest.useRealTimers()
        }
      })
    })

    // Regression for the same-window key clobber: panel requests are keyed
    // by the dApp tab's WINDOW id and connect vs signing run in SEPARATE
    // slots — two requests from two tabs of one window used to both pass
    // their own slot's busy guard, and the second storage write under
    // `pendingRequest:<windowId>` overwrote the first approval's record.
    // The first dApp's promise hung until its timeout and its slot stayed
    // busy until the worker restarts. One pending approval per window now:
    // the second request is refused with the same structured code the
    // same-slot busy guard already answers, the pending record survives,
    // and the window frees up as soon as the first approval is answered.
    describe('one pending approval per window (cross-slot clobber)', () => {
      const grantedSender = {
        ...tabDappSender,
        origin: 'https://shop.example',
        url: 'https://shop.example/page',
      }
      const otherTabSameWindow = {
        id: 'other-site',
        origin: 'https://other.example',
        url: 'https://other.example/page',
        tab: { id: 6, windowId: 3 },
      }

      const grantShopOrigin = async () => {
        dispatch(
          { requestId: 'pre', method: 'connect', params: {} },
          grantedSender,
        )
        await flushMicrotasks()
        dispatch(
          {
            action: 'popupResponse',
            method: 'connect',
            requestId: internalIdFor(3),
            origin: 'https://shop.example',
            windowId: 3,
            result: sessionData,
          },
          extensionSender,
        )
        expect(
          storageData['connectedSites']['https://shop.example'],
        ).toBeTruthy()
      }

      // Grants the OTHER origin through its own approval flow in a DIFFERENT
      // window (9) — a mid-test storage write would not reach the worker's
      // in-memory map, and window 3 must stay free for the tests below.
      const grantOtherOrigin = async () => {
        dispatch(
          { requestId: 'pre2', method: 'connect', params: {} },
          { ...otherTabSameWindow, tab: { id: 7, windowId: 9 } },
        )
        await flushMicrotasks()
        dispatch(
          {
            action: 'popupResponse',
            method: 'connect',
            requestId: internalIdFor(9),
            origin: 'https://other.example',
            windowId: 9,
            result: sessionData,
          },
          extensionSender,
        )
        expect(
          storageData['connectedSites']['https://other.example'],
        ).toBeTruthy()
      }

      it('refuses a same-window second approval instead of clobbering the pending record, and frees the window when it answers', async () => {
        await grantShopOrigin()

        // the granted origin opens a SIGNING approval in window 3 (panel)
        const sign = dispatch(
          {
            requestId: 's1',
            method: 'signTransaction',
            params: { txData: { JSONRepresentation: {} } },
          },
          grantedSender,
        )
        await flushMicrotasks()
        expect(sign.keptOpen).toBe(true)
        const signId = storageData['pendingRequest:3']?.requestId
        expect(signId).toBeTruthy()

        // another tab of the SAME window asks for a connect approval while
        // the signing approval is pending
        const connect = dispatch(
          { requestId: 'c1', method: 'connect', params: {} },
          otherTabSameWindow,
        )

        // refused immediately with the same structured code the same-slot
        // busy guard answers — the dApp is never left hanging
        expect(connect.reply.current).toMatchObject({
          error: { code: 'REQUEST_IN_PROGRESS' },
        })
        expect(connect.keptOpen).toBe(false)
        // no approval window was opened for the refused request
        expect(createdWindows).toHaveLength(0)
        // the signing record was NOT overwritten
        expect(storageData['pendingRequest:3']?.requestId).toBe(signId)

        // the pending request resolves CORRECTLY: the answer lands on the
        // signing channel it was opened for
        dispatch(
          {
            action: 'popupResponse',
            method: 'signTransaction_approve',
            requestId: signId,
            origin: 'https://shop.example',
            windowId: 3,
            result: { signedTxHex: 'deadbeef' },
          },
          extensionSender,
        )
        expect(sign.reply.current).toMatchObject({
          result: { signedTxHex: 'deadbeef' },
        })
        expect(storageData['pendingRequest:3']).toBeUndefined()

        // the window is free again: the refused connect can now proceed
        // (no slot wedge) and opens its own panel approval
        const retry = dispatch(
          { requestId: 'c2', method: 'connect', params: {} },
          otherTabSameWindow,
        )
        expect(retry.keptOpen).toBe(true)
        await flushMicrotasks()
        expect(storageData['pendingRequest:3']).toMatchObject({
          action: 'connect',
          origin: 'https://other.example',
          requestId: expect.any(String),
        })
        const retryId = storageData['pendingRequest:3']?.requestId

        // answer the retried connect too: an unanswered panel approval would
        // leave its 8s popup-fallback timer live under real timers, and the
        // stale closure could mutate later fixtures
        dispatch(
          {
            action: 'popupResponse',
            method: 'connect',
            requestId: retryId,
            origin: 'https://other.example',
            windowId: 3,
            result: sessionData,
          },
          extensionSender,
        )
        expect(retry.reply.current.result).toEqual(sessionData)
        expect(storageData['pendingRequest:3']).toBeUndefined()
      })

      it('both a connect and a sign request for the same window eventually resolve', async () => {
        await grantShopOrigin()

        // signing approval pending in window 3
        const sign = dispatch(
          {
            requestId: 's1',
            method: 'signTransaction',
            params: { txData: { JSONRepresentation: {} } },
          },
          grantedSender,
        )
        await flushMicrotasks()
        const signId = storageData['pendingRequest:3']?.requestId

        // the same window's connect request is refused while the signing
        // approval is pending (its promise settles — with the busy error —
        // instead of hanging)
        const connect = dispatch(
          { requestId: 'c1', method: 'connect', params: {} },
          otherTabSameWindow,
        )
        expect(connect.reply.current).toMatchObject({
          error: { code: 'REQUEST_IN_PROGRESS' },
        })
        expect(storageData['pendingRequest:3']?.requestId).toBe(signId)

        // the signing approval answers first…
        dispatch(
          {
            action: 'popupResponse',
            method: 'signTransaction_approve',
            requestId: signId,
            origin: 'https://shop.example',
            windowId: 3,
            result: { signedTxHex: 'feedface' },
          },
          extensionSender,
        )
        expect(sign.reply.current).toMatchObject({
          result: { signedTxHex: 'feedface' },
        })

        // …and the connect request, retried once the window is free,
        // resolves with its own approval and grant
        const retry = dispatch(
          { requestId: 'c2', method: 'connect', params: {} },
          otherTabSameWindow,
        )
        expect(retry.keptOpen).toBe(true)
        await flushMicrotasks()
        const retryId = storageData['pendingRequest:3']?.requestId
        expect(retryId).toBeTruthy()
        dispatch(
          {
            action: 'popupResponse',
            method: 'connect',
            requestId: retryId,
            origin: 'https://other.example',
            windowId: 3,
            result: sessionData,
          },
          extensionSender,
        )
        expect(retry.reply.current.result).toEqual(sessionData)
        expect(
          storageData['connectedSites']['https://other.example'],
        ).toBeTruthy()
      })

      // The predicate is symmetric: the same-window refusal must also hold
      // when the CONNECT slot owns the window and a signing request arrives.
      it('refuses a signTransaction while a connect approval is pending in the same window', async () => {
        await grantOtherOrigin()

        // shop.example has NO grant yet: its connect reaches the approval
        // path and opens a panel approval in window 3
        const connect = dispatch(
          { requestId: 'c1', method: 'connect', params: {} },
          grantedSender,
        )
        await flushMicrotasks()
        expect(connect.keptOpen).toBe(true)
        const connectId = storageData['pendingRequest:3']?.requestId
        expect(connectId).toBeTruthy()

        // another tab of the SAME window (its origin IS granted) asks for a
        // signing approval while the connect approval is pending
        const sign = dispatch(
          {
            requestId: 's1',
            method: 'signTransaction',
            params: { txData: { JSONRepresentation: {} } },
          },
          otherTabSameWindow,
        )

        // refused with the same structured code; the connect record was NOT
        // overwritten and no approval window was opened
        expect(sign.reply.current).toMatchObject({
          error: { code: 'REQUEST_IN_PROGRESS' },
        })
        expect(sign.keptOpen).toBe(false)
        expect(createdWindows).toHaveLength(0)
        expect(storageData['pendingRequest:3']?.requestId).toBe(connectId)

        // the pending connect resolves CORRECTLY and frees the window
        dispatch(
          {
            action: 'popupResponse',
            method: 'connect',
            requestId: connectId,
            origin: 'https://shop.example',
            windowId: 3,
            result: sessionData,
          },
          extensionSender,
        )
        expect(connect.reply.current.result).toEqual(sessionData)
        expect(storageData['pendingRequest:3']).toBeUndefined()

        // the window is free again: the refused sign can now proceed
        // (no slot wedge)
        const retry = dispatch(
          {
            requestId: 's2',
            method: 'signTransaction',
            params: { txData: { JSONRepresentation: {} } },
          },
          otherTabSameWindow,
        )
        expect(retry.keptOpen).toBe(true)
        await flushMicrotasks()
        const retryId = storageData['pendingRequest:3']?.requestId
        expect(retryId).toBeTruthy()

        // answer the retried sign too so no popup-fallback timer outlives
        // the test under real timers
        dispatch(
          {
            action: 'popupResponse',
            method: 'signTransaction_approve',
            requestId: retryId,
            origin: 'https://other.example',
            windowId: 3,
            result: { signedTxHex: 'cafebabe' },
          },
          extensionSender,
        )
        expect(retry.reply.current).toMatchObject({
          result: { signedTxHex: 'cafebabe' },
        })
        expect(storageData['pendingRequest:3']).toBeUndefined()
      })
    })
  })

  describe('revocation propagation (disconnectSite)', () => {
    const connectAndApprove = () => {
      dispatch({ requestId: 'r1', method: 'connect', params: {} }, dappSender)
      dispatch(
        {
          action: 'popupResponse',
          method: 'connect',
          requestId: internalIdFor(700),
          origin: 'https://bridge.example',
          windowId: 700,
          result: sessionData,
        },
        extensionSender,
      )
    }

    it('broadcasts MOJITO_SESSION_REVOKED to every open tab and removes the grant', () => {
      connectAndApprove()

      const { reply } = dispatch(
        { action: 'disconnectSite', origin: 'https://bridge.example' },
        extensionSender,
      )

      expect(reply.current.result).toEqual({
        origin: 'https://bridge.example',
      })
      // every tab is notified so no page keeps acting on the dead grant
      expect(global.chrome.tabs.query).toHaveBeenCalledWith(
        {},
        expect.any(Function),
      )
      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledTimes(2)
      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledWith(
        1,
        { type: 'MOJITO_SESSION_REVOKED', origin: 'https://bridge.example' },
        expect.any(Function),
      )
      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledWith(
        2,
        { type: 'MOJITO_SESSION_REVOKED', origin: 'https://bridge.example' },
        expect.any(Function),
      )
      // and the grant is durably gone
      expect(
        storageData.connectedSites['https://bridge.example'],
      ).toBeUndefined()
    })

    it('a revoked site can never shortcut-connect again (bypass regression)', () => {
      connectAndApprove()
      dispatch(
        { action: 'disconnectSite', origin: 'https://bridge.example' },
        extensionSender,
      )
      expect(storageData.connectedSites).toEqual({})

      const reconnect = dispatch(
        { requestId: 'r2', method: 'connect', params: {} },
        dappSender,
      )

      // NOT the stored session: the channel stays open for a fresh approval
      expect(reconnect.reply.current).toBeUndefined()
      expect(reconnect.keptOpen).toBe(true)
      // a NEW approval window was created (the first was 700)
      expect(createdWindows).toHaveLength(2)
      expect(storageData['pendingRequest:701']).toMatchObject({
        action: 'connect',
        origin: 'https://bridge.example',
        requestId: expect.any(String),
      })
    })
  })

  // ── lock/logout revocation (walletLocked) ──
  // The revocation contract promises that wallet lock/logout revokes every
  // grant, but the lock state lives in the wallet pages' localStorage —
  // unreadable from the worker. AccountProvider announces both lifecycle
  // events (manual logout and the 30-minute auto-lock expiry) with the
  // `walletLocked` action; the worker must then revoke ALL grants with the
  // same propagation as disconnectSite: durable deletion + tab broadcast.
  const otherDappSender = {
    id: 'some-site',
    origin: 'https://other.example',
    url: 'https://other.example/page',
  }

  const connectOrigin = (sender, requestId, result = sessionData) => {
    dispatch({ requestId, method: 'connect', params: {} }, sender)
    const windowId = createdWindows[createdWindows.length - 1].id
    dispatch(
      {
        action: 'popupResponse',
        method: 'connect',
        requestId: internalIdFor(windowId),
        origin: sender.origin,
        windowId,
        result,
      },
      extensionSender,
    )
  }

  const publish = (changes) => {
    Object.assign(storageData, changes)
    const event = Object.fromEntries(
      Object.entries(changes).map(([key, value]) => [key, { newValue: value }]),
    )
    for (const listener of storageChangeListeners) listener(event, 'local')
  }

  const reboot = (stored) => {
    messageListeners.length = 0
    storageChangeListeners.length = 0
    windowRemovedListeners.length = 0
    connectListeners.length = 0
    createdWindows.length = 0
    global.chrome.tabs.sendMessage.mockClear()
    for (const [key, value] of Object.entries(stored)) {
      if (value === undefined) delete storageData[key]
      else storageData[key] = value
    }
    loadBackground()
  }

  const revokedBroadcast = (origin) =>
    expect(global.chrome.tabs.sendMessage).toHaveBeenCalledWith(
      1,
      { type: 'MOJITO_SESSION_REVOKED', origin },
      expect.any(Function),
    )

  const flushMicrotasks = async () => {
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
  }

  describe('wallet lock', () => {
    it('locking the wallet revokes nothing: a connected site is still answered', () => {
      connectOrigin(dappSender, 'r1')

      const locked = dispatch({ action: 'walletLocked' }, extensionSender)

      expect(locked.reply.current).toBeUndefined()
      expect(locked.keptOpen).toBe(false)
      expect(storageData.connectedSites['https://bridge.example']).toBeDefined()
      expect(
        dispatch({ method: 'getSession' }, dappSender).reply.current.result,
      ).toMatchObject({ network: 'testnet' })
      expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalled()
    })

    it.each([
      ['no addresses by chain', {}],
      ['no Mintlayer addresses', { addressesByChain: {} }],
    ])('a connection approved with %s is not answered', (_case, addresses) => {
      connectOrigin(dappSender, 'r1', {
        address: sessionData.address,
        network: 'testnet',
        ...addresses,
      })

      expect(
        dispatch({ method: 'checkConnection' }, dappSender).reply.current,
      ).toEqual({ result: { isConnected: false } })
    })

    it('a request whose approval window cannot be created is cancelled', () => {
      global.chrome.windows.create.mockImplementationOnce((opts, cb) => cb())

      const connect = dispatch(
        { requestId: 'r1', method: 'connect', params: {} },
        dappSender,
      )

      expect(connect.reply.current).toEqual({
        error: { code: 'REQUEST_CANCELLED', message: 'Request cancelled' },
      })
    })

    it('forgets the lock keys earlier builds left in storage', () => {
      const remove = jest.spyOn(global.chrome.storage.local, 'remove')

      reboot({ walletLockAt: 1, grantsRevokedAt: 2 })

      expect(remove).toHaveBeenCalledWith([
        'pendingRequest',
        'walletLockAt',
        'grantsRevokedAt',
      ])
    })
  })

  describe('wallet deletion (accountDeleted)', () => {
    const deleteWallet = (account = 'acc-1', sender = extensionSender) =>
      dispatch({ action: 'accountDeleted', account }, sender)

    it('revokes every grant of the deleted wallet and tells their tabs', () => {
      publish({ walletAccount: 'acc-1' })
      connectOrigin(dappSender, 'r1')
      connectOrigin(otherDappSender, 'r2')

      const { reply, keptOpen } = deleteWallet()

      expect(keptOpen).toBe(true)
      expect(reply.current.result).toEqual({ revoked: 2 })
      expect(storageData.connectedSites).toEqual({})
      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledTimes(4)
      revokedBroadcast('https://bridge.example')
      revokedBroadcast('https://other.example')
    })

    it('keeps the grants of another wallet', () => {
      publish({ walletAccount: 'acc-1' })
      connectOrigin(dappSender, 'r1')

      const { reply } = deleteWallet('acc-2')

      expect(reply.current.result).toEqual({ revoked: 0 })
      expect(storageData.connectedSites['https://bridge.example']).toBeDefined()
      expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalled()
    })

    it('revokes grants approved before any wallet was published', () => {
      connectOrigin(dappSender, 'r1')
      expect(storageData.connectedSites['https://bridge.example'].account).toBe(
        null,
      )

      expect(deleteWallet('acc-2').reply.current.result).toEqual({
        revoked: 1,
      })
    })

    it('a deleted wallet’s sites are no longer answered and must ask again', () => {
      connectOrigin(dappSender, 'r1')
      deleteWallet()

      expect(
        dispatch({ method: 'checkConnection' }, dappSender).reply.current,
      ).toEqual({ result: { isConnected: false } })
      expect(
        dispatch({ method: 'getSession' }, dappSender).reply.current,
      ).toEqual({ result: null })
      const reconnect = dispatch(
        { requestId: 'r3', method: 'connect', params: {} },
        dappSender,
      )
      expect(reconnect.keptOpen).toBe(true)
      expect(
        storageData[`pendingRequest:${createdWindows.at(-1).id}`],
      ).toMatchObject({ action: 'connect', origin: 'https://bridge.example' })
    })

    it('ignores a deletion forged from a web page', () => {
      connectOrigin(dappSender, 'r1')

      const forged = deleteWallet('acc-1', dappSender)

      expect(forged.reply.current).toBeUndefined()
      expect(forged.keptOpen).toBe(false)
      expect(storageData.connectedSites['https://bridge.example']).toBeDefined()
    })

    it('answers revoked: 0 with no broadcast when nothing is connected', () => {
      const get = jest.spyOn(global.chrome.storage.local, 'get')

      expect(deleteWallet().reply.current.result).toEqual({ revoked: 0 })
      expect(global.chrome.tabs.query).not.toHaveBeenCalled()
      expect(get).not.toHaveBeenCalled()
    })

    const failingWrites = ({
      landFirst = false,
      failFirstOnly = false,
    } = {}) => {
      let calls = 0
      global.chrome.storage.local.set = (obj, cb) => {
        calls += 1
        if (landFirst)
          Object.assign(storageData, JSON.parse(JSON.stringify(obj)))
        if (!failFirstOnly || calls === 1) {
          global.chrome.runtime.lastError = { message: 'quota exceeded' }
        } else {
          Object.assign(storageData, JSON.parse(JSON.stringify(obj)))
        }
        cb()
        delete global.chrome.runtime.lastError
      }
      return () => calls
    }

    it('answers failure only after the retried persist also fails', () => {
      jest.useFakeTimers()
      try {
        connectOrigin(dappSender, 'r1')
        const originalSet = global.chrome.storage.local.set
        const calls = failingWrites({ landFirst: true })

        const { reply } = deleteWallet()
        expect(reply.current).toBeUndefined()
        jest.advanceTimersByTime(250)
        global.chrome.storage.local.set = originalSet

        expect(calls()).toBe(2)
        expect(reply.current.error).toBe('quota exceeded')
        expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalled()
      } finally {
        jest.useRealTimers()
      }
    })

    it('a retried persist that succeeds still revokes and broadcasts', () => {
      jest.useFakeTimers()
      try {
        connectOrigin(dappSender, 'r1')
        const originalSet = global.chrome.storage.local.set
        const calls = failingWrites({ failFirstOnly: true })

        const { reply } = deleteWallet()
        jest.advanceTimersByTime(250)
        global.chrome.storage.local.set = originalSet

        expect(calls()).toBe(2)
        expect(reply.current.result).toEqual({ revoked: 1 })
        expect(storageData.connectedSites).toEqual({})
        revokedBroadcast('https://bridge.example')
      } finally {
        jest.useRealTimers()
      }
    })

    const failBothWrites = () => {
      connectOrigin(dappSender, 'r1')
      const originalSet = global.chrome.storage.local.set
      failingWrites()
      const first = deleteWallet()
      jest.advanceTimersByTime(250)
      expect(first.reply.current.error).toBe('quota exceeded')
      expect(storageData.connectedSites['https://bridge.example']).toBeDefined()
      global.chrome.storage.local.set = originalSet
    }

    it('a re-send after total persist failure re-attempts against storage', () => {
      jest.useFakeTimers()
      try {
        failBothWrites()
        storageData.connectedSites['https://other.example'] = {
          ...sessionData,
          account: 'acc-2',
          timestamp: 3,
        }

        const second = deleteWallet()

        expect(second.reply.current).toEqual({ result: { revoked: 1 } })
        expect(storageData.connectedSites).toEqual({})
        revokedBroadcast('https://bridge.example')
        expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalledWith(
          1,
          { type: 'MOJITO_SESSION_REVOKED', origin: 'https://other.example' },
          expect.any(Function),
        )
      } finally {
        jest.useRealTimers()
      }
    })

    it('a re-send answers the error when the durable re-read itself fails', () => {
      jest.useFakeTimers()
      try {
        failBothWrites()
        const originalGet = global.chrome.storage.local.get
        global.chrome.storage.local.get = (keys, cb) => {
          global.chrome.runtime.lastError = { message: 'storage unavailable' }
          cb({})
          delete global.chrome.runtime.lastError
        }

        const second = deleteWallet()
        global.chrome.storage.local.get = originalGet

        expect(second.reply.current.error).toBe('storage unavailable')
        expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalled()
      } finally {
        jest.useRealTimers()
      }
    })

    it('a re-send clears the pending flag when the durable snapshot self-healed', () => {
      jest.useFakeTimers()
      try {
        failBothWrites()
        delete storageData.connectedSites
        const set = jest.spyOn(global.chrome.storage.local, 'set')

        expect(deleteWallet().reply.current).toEqual({
          result: { revoked: 0 },
        })
        const get = jest.spyOn(global.chrome.storage.local, 'get')
        expect(deleteWallet().reply.current).toEqual({
          result: { revoked: 0 },
        })
        expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalled()
        expect(set).not.toHaveBeenCalled()
        expect(get).not.toHaveBeenCalled()
      } finally {
        jest.useRealTimers()
      }
    })

    it('a re-send does not clobber a grant approved while the durable re-read was in flight', () => {
      jest.useFakeTimers()
      try {
        failBothWrites()
        let resolveReRead
        const realGet = global.chrome.storage.local.get
        global.chrome.storage.local.get = (keys, cb) => {
          resolveReRead = () =>
            cb({
              connectedSites: {
                'https://bridge.example': { ...sessionData, timestamp: 1 },
              },
            })
        }
        const second = deleteWallet()
        expect(second.reply.current).toBeUndefined()
        global.chrome.storage.local.get = realGet

        connectOrigin(otherDappSender, 'r2')
        resolveReRead()

        expect(second.reply.current).toEqual({ result: { revoked: 1 } })
        expect(
          storageData.connectedSites['https://other.example'],
        ).toBeDefined()
        expect(
          storageData.connectedSites['https://bridge.example'],
        ).toBeUndefined()
      } finally {
        jest.useRealTimers()
      }
    })
  })

  describe('wallet accounts', () => {
    it('a grant records the wallet that approved it, and a connected site is answered without it', () => {
      publish({ walletAccount: 'acc-1' })
      connectOrigin(dappSender, 'r1')

      const grant = storageData.connectedSites['https://bridge.example']
      expect(grant.account).toBe('acc-1')

      const again = dispatch(
        { requestId: 'r2', method: 'connect', params: {} },
        dappSender,
      )
      expect(again.reply.current).toEqual({
        result: {
          address: sessionData.address,
          addressesByChain: sessionData.addressesByChain,
          network: 'testnet',
          timestamp: grant.timestamp,
        },
      })
    })

    it('unlocking another wallet revokes the grants of the previous one', () => {
      publish({ walletAccount: 'acc-1' })
      connectOrigin(dappSender, 'r1')

      publish({ walletAccount: 'acc-2' })

      expect(storageData.connectedSites).toEqual({})
      revokedBroadcast('https://bridge.example')
      expect(
        dispatch({ method: 'getSession' }, dappSender).reply.current,
      ).toEqual({ result: null })
    })

    it('the same wallet unlocked again keeps its grants', () => {
      publish({ walletAccount: 'acc-1' })
      connectOrigin(dappSender, 'r1')

      publish({ walletAccount: 'acc-1' })
      publish({ networkType: 'testnet' })

      expect(storageData.connectedSites['https://bridge.example']).toBeDefined()
      expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalled()
    })

    it('a wallet that is not text names no wallet and revokes nothing', () => {
      connectOrigin(dappSender, 'r1')

      publish({ walletAccount: 7 })
      publish({ walletAccount: '' })

      expect(storageData.connectedSites['https://bridge.example']).toBeDefined()
    })

    it('a worker that boots after a wallet switch revokes the old wallet’s grants before answering', () => {
      reboot({
        walletAccount: 'acc-2',
        connectedSites: {
          'https://bridge.example': {
            ...sessionData,
            account: 'acc-1',
            timestamp: 1,
          },
          'https://other.example': {
            ...sessionData,
            account: 'acc-2',
            timestamp: 2,
          },
        },
      })

      expect(Object.keys(storageData.connectedSites)).toEqual([
        'https://other.example',
      ])
      revokedBroadcast('https://bridge.example')
    })

    it('a worker that boots on the wallet of every grant rewrites nothing', () => {
      const set = jest.spyOn(global.chrome.storage.local, 'set')

      reboot({
        walletAccount: 'acc-1',
        connectedSites: {
          'https://bridge.example': {
            ...sessionData,
            account: 'acc-1',
            timestamp: 1,
          },
        },
      })

      expect(set).not.toHaveBeenCalled()
      expect(storageData.connectedSites['https://bridge.example']).toBeDefined()
    })

    it.each([
      ['a wallet is published', 'acc-1'],
      ['no wallet is published', undefined],
    ])(
      'a worker that boots while %s drops a stored grant that is not a grant',
      (_case, walletAccount) => {
        reboot({
          walletAccount,
          connectedSites: {
            'https://bridge.example': null,
            'https://other.example': {
              ...sessionData,
              account: 'acc-1',
              timestamp: 2,
            },
          },
        })

        expect(Object.keys(storageData.connectedSites)).toEqual([
          'https://other.example',
        ])
        expect(
          dispatch({ method: 'getSession' }, otherDappSender).reply.current
            .result,
        ).toMatchObject({ network: 'testnet' })
      },
    )

    it('a boot snapshot landing after an adopted wallet cannot revert it', () => {
      const realGet = global.chrome.storage.local.get
      let land
      global.chrome.storage.local.get = (keys, cb) => {
        land = () => realGet(keys, cb)
      }
      reboot({
        walletAccount: 'acc-1',
        connectedSites: {
          'https://bridge.example': {
            ...sessionData,
            account: 'acc-1',
            timestamp: 1,
          },
        },
      })
      global.chrome.storage.local.get = realGet

      publish({ walletAccount: 'acc-2' })
      storageData.walletAccount = 'acc-1'
      const queued = dispatch({ method: 'getSession' }, dappSender)
      expect(queued.keptOpen).toBe(true)
      expect(queued.reply.current).toBeUndefined()
      land()

      expect(storageData.connectedSites).toEqual({})
      expect(queued.reply.current).toEqual({ result: null })
    })
  })

  describe('session refresh (refreshSession)', () => {
    const fresh = {
      receiving: ['tmtc1qabc', 'tmtc1qnew'],
      change: ['tmtc1qnext', 'tmtc1qchg'],
      publicKeys: { receiving: ['01', '02'], change: ['03', '04'] },
    }
    const bitcoin = {
      receiving: ['tb1qbtc'],
      publicKeys: { receiving: ['05'] },
    }
    const refresh = (changes = {}, sender = extensionSender) =>
      dispatch(
        {
          action: 'refreshSession',
          account: 'acc-1',
          network: 'testnet',
          mintlayer: fresh,
          ...changes,
        },
        sender,
      )

    beforeEach(() => {
      publish({ networkType: 'testnet', walletAccount: 'acc-1' })
      connectOrigin(dappSender, 'r1', {
        ...sessionData,
        addressesByChain: { ...sessionData.addressesByChain, bitcoin },
      })
    })

    it('gives a connected site the addresses the wallet has now', () => {
      const before = storageData.connectedSites['https://bridge.example']
      const error = jest.spyOn(console, 'error')

      const { keptOpen } = refresh()

      expect(keptOpen).toBe(false)
      expect(error).not.toHaveBeenCalled()
      error.mockRestore()
      const expected = {
        address: {
          testnet: { receiving: fresh.receiving, change: fresh.change },
        },
        addressesByChain: { mintlayer: fresh, bitcoin },
        network: 'testnet',
      }
      expect(
        dispatch({ method: 'getSession' }, dappSender).reply.current,
      ).toEqual({ result: expected })
      expect(storageData.connectedSites['https://bridge.example']).toEqual({
        ...expected,
        account: 'acc-1',
        timestamp: before.timestamp,
      })
      expect(
        dispatch({ requestId: 'r2', method: 'connect' }, dappSender).reply
          .current.result.addressesByChain.mintlayer,
      ).toEqual(fresh)
    })

    it('writes nothing when the wallet’s addresses are the same', () => {
      refresh()
      const set = jest.spyOn(global.chrome.storage.local, 'set')

      refresh()

      expect(set).not.toHaveBeenCalled()
    })

    it('leaves alone a grant that no longer answers', () => {
      connectOrigin(otherDappSender, 'r2', {
        ...sessionData,
        network: 'mainnet',
      })

      refresh()

      expect(
        storageData.connectedSites['https://other.example'].addressesByChain
          .mintlayer,
      ).toEqual(sessionData.addressesByChain.mintlayer)
    })

    it.each([
      ['another wallet', { account: 'acc-2' }],
      ['another network', { network: 'mainnet' }],
      ['no receiving list', { mintlayer: { ...fresh, receiving: 'x' } }],
      ['no change list', { mintlayer: { ...fresh, change: undefined } }],
      ['no addresses', { mintlayer: undefined }],
    ])('ignores a refresh for %s', (_case, changes) => {
      refresh(changes)

      expect(
        storageData.connectedSites['https://bridge.example'].addressesByChain
          .mintlayer,
      ).toEqual(sessionData.addressesByChain.mintlayer)
    })

    it('ignores a refresh forged from a web page', () => {
      const forged = refresh({}, dappSender)

      expect(forged.reply.current).toBeUndefined()
      expect(forged.keptOpen).toBe(false)
      expect(
        storageData.connectedSites['https://bridge.example'].addressesByChain
          .mintlayer,
      ).toEqual(sessionData.addressesByChain.mintlayer)
    })

    it.each([
      ['no wallet has been published', { walletAccount: undefined }],
      ['no network has been published', { networkType: undefined }],
    ])('refreshes nothing while %s', (_case, stored) => {
      reboot({
        connectedSites: storageData.connectedSites,
        networkType: 'testnet',
        walletAccount: 'acc-1',
        ...stored,
      })

      refresh()

      expect(
        storageData.connectedSites['https://bridge.example'].addressesByChain
          .mintlayer,
      ).toEqual(sessionData.addressesByChain.mintlayer)
    })

    it('says so when the refreshed grants cannot be kept', () => {
      const error = jest.spyOn(console, 'error').mockImplementation(() => {})
      global.chrome.storage.local.set = (obj, cb) => {
        global.chrome.runtime.lastError = { message: 'quota exceeded' }
        cb()
        delete global.chrome.runtime.lastError
      }

      refresh()

      expect(error).toHaveBeenCalledWith('[Mintlayer] Storage set error:', {
        message: 'quota exceeded',
      })
      error.mockRestore()
    })
  })

  describe('approval panel port', () => {
    const openPort = ({
      windowId = 3,
      sender = extensionSender,
      name = `approval-panel:${windowId}`,
    } = {}) => {
      const disconnects = []
      const port = {
        name,
        sender,
        onDisconnect: { addListener: (fn) => disconnects.push(fn) },
      }
      for (const listener of connectListeners) listener(port)
      return () => disconnects.forEach((fn) => fn())
    }

    const signInPanel = () =>
      dispatch(
        {
          requestId: 's1',
          method: 'signTransaction',
          params: { txData: {} },
        },
        tabDappSender,
      )

    beforeEach(() => {
      connectOrigin(dappSender, 'r1')
    })

    it('closing the panel cancels the request it shows and frees the next one', async () => {
      const sign = signInPanel()
      await flushMicrotasks()
      expect(storageData['pendingRequest:3']).toBeDefined()

      openPort()()

      expect(sign.reply.current).toEqual({
        error: { code: 'REQUEST_CANCELLED', message: 'Request cancelled' },
      })
      expect(storageData['pendingRequest:3']).toBeUndefined()
      const next = signInPanel()
      expect(next.keptOpen).toBe(true)
      expect(next.reply.current).toBeUndefined()
    })

    it('a panel closed while it opens leaves no request behind', async () => {
      const sign = signInPanel()
      openPort()()
      await flushMicrotasks()

      expect(sign.reply.current.error.code).toBe('REQUEST_CANCELLED')
      expect(storageData['pendingRequest:3']).toBeUndefined()
    })

    it('closing the panel of another window leaves the request alone', async () => {
      const sign = signInPanel()
      await flushMicrotasks()

      openPort({ windowId: 9 })()

      expect(sign.reply.current).toBeUndefined()
      expect(storageData['pendingRequest:3']).toBeDefined()
    })

    it.each([
      ['another port', { name: 'content-script:3' }],
      ['a web page', { sender: dappSender }],
      ['a sender it cannot name', { sender: null }],
    ])('ignores a port from %s', async (_case, port) => {
      const sign = signInPanel()
      await flushMicrotasks()

      openPort(port)()

      expect(sign.reply.current).toBeUndefined()
    })

    it('closing the panel with nothing pending changes nothing', () => {
      expect(() => openPort()()).not.toThrow()
      expect(storageData.connectedSites['https://bridge.example']).toBeDefined()
    })

    it('an overlap popup takes the request over when the panel closes', async () => {
      jest.useFakeTimers()
      try {
        const sign = signInPanel()
        await flushMicrotasks()
        jest.advanceTimersByTime(8000)
        await flushMicrotasks()
        const popupId = createdWindows.at(-1).id
        expect(storageData[`pendingRequest:${popupId}`]).toBeDefined()

        openPort()()

        expect(sign.reply.current).toBeUndefined()
        expect(storageData['pendingRequest:3']).toBeUndefined()
        for (const listener of windowRemovedListeners) listener(popupId)
        expect(sign.reply.current.error.code).toBe('REQUEST_CANCELLED')
      } finally {
        jest.useRealTimers()
      }
    })

    it('revoking the site closes the popup that took the request over', async () => {
      jest.useFakeTimers()
      try {
        const sign = signInPanel()
        await flushMicrotasks()
        jest.advanceTimersByTime(8000)
        await flushMicrotasks()
        const popupId = createdWindows.at(-1).id
        openPort()()
        global.chrome.windows.remove.mockClear()

        dispatch(
          { action: 'disconnectSite', origin: 'https://bridge.example' },
          extensionSender,
        )

        expect(sign.reply.current.error.code).toBe('NOT_CONNECTED')
        expect(global.chrome.windows.remove).toHaveBeenCalledWith(
          popupId,
          expect.any(Function),
        )
      } finally {
        jest.useRealTimers()
      }
    })
  })

  describe('a revoked site’s pending signing request', () => {
    const notConnected = {
      error: {
        code: 'NOT_CONNECTED',
        message: 'This site was disconnected from the wallet.',
      },
    }
    const sign = (sender = dappSender) =>
      dispatch(
        { requestId: 's1', method: 'signTransaction', params: { txData: {} } },
        sender,
      )

    it('is answered and its popup closed when another wallet is unlocked', () => {
      publish({ walletAccount: 'acc-1' })
      connectOrigin(dappSender, 'r1')
      const pending = sign()
      const popupId = createdWindows.at(-1).id

      publish({ walletAccount: 'acc-2' })

      expect(pending.reply.current).toEqual(notConnected)
      expect(global.chrome.windows.remove).toHaveBeenCalledWith(
        popupId,
        expect.any(Function),
      )
      expect(storageData[`pendingRequest:${popupId}`]).toBeUndefined()
    })

    it('in the side panel is answered and withdrawn when the site is disconnected in settings', async () => {
      connectOrigin(dappSender, 'r1')
      const pending = sign(tabDappSender)
      await flushMicrotasks()

      dispatch(
        { action: 'disconnectSite', origin: 'https://bridge.example' },
        extensionSender,
      )

      expect(pending.reply.current).toEqual(notConnected)
      expect(storageData['pendingRequest:3']).toBeUndefined()
      expect(global.chrome.windows.remove).not.toHaveBeenCalled()
    })

    it('is answered when the site disconnects itself', () => {
      connectOrigin(dappSender, 'r1')
      const pending = sign()

      dispatch({ requestId: 'd1', method: 'disconnect' }, dappSender)

      expect(pending.reply.current).toEqual(notConnected)
    })

    it.each([
      ['closed once it opens', { id: 900 }, [[900, expect.any(Function)]]],
      ['left alone when it never opens', undefined, []],
    ])(
      'a popup still being created when its site is revoked is %s',
      (_case, window, removed) => {
        connectOrigin(dappSender, 'r1')
        let open
        global.chrome.windows.create.mockImplementationOnce((opts, cb) => {
          open = () => cb(window)
        })
        const pending = sign()

        dispatch(
          { action: 'disconnectSite', origin: 'https://bridge.example' },
          extensionSender,
        )

        expect(pending.reply.current).toEqual(notConnected)
        expect(global.chrome.windows.remove).not.toHaveBeenCalled()
        open()
        expect(global.chrome.windows.remove.mock.calls).toEqual(removed)
        expect(storageData['pendingRequest:900']).toBeUndefined()
        connectOrigin(dappSender, 'r2')
        const next = sign()
        expect(next.keptOpen).toBe(true)
        expect(
          storageData[`pendingRequest:${createdWindows.at(-1).id}`],
        ).toMatchObject({ origin: 'https://bridge.example' })
      },
    )

    it('stays when another site is disconnected', () => {
      connectOrigin(dappSender, 'r1')
      connectOrigin(otherDappSender, 'r2')
      const pending = sign()

      dispatch(
        { action: 'disconnectSite', origin: 'https://other.example' },
        extensionSender,
      )

      expect(pending.reply.current).toBeUndefined()
    })
  })

  // ── network-switch regression: grants are network-scoped ──
  // The wallet UI publishes its active network to chrome.storage.local
  // ('networkType') — the worker cannot read the wallet pages' localStorage.
  // A grant approved on one network must never answer after a switch:
  // checkConnection says disconnected, connect opens a FRESH approval,
  // getSession refuses, and the stale grant is revoked + propagated so open
  // dApp tabs drop their cached addresses.
  describe('network switch re-validation', () => {
    const mainnetSession = {
      address: { mainnet: { receiving: ['mtc1qabc'], change: ['mtc1qchg'] } },
      addressesByChain: {
        mintlayer: { receiving: ['mtc1qabc'], change: ['mtc1qchg'] },
      },
      network: 'mainnet',
    }

    // Simulates the wallet UI's switch write (SettingsProvider persists
    // 'networkType' to chrome.storage.local on every toggle).
    const publishNetwork = (network) => {
      storageData.networkType = network
      for (const listener of storageChangeListeners) {
        listener({ networkType: { newValue: network } }, 'local')
      }
    }

    // Boots a worker whose storage ALREADY holds a published network —
    // e.g. the switch happened while the MV3 worker was dead. Only the
    // fresh worker's listeners stay registered.
    const bootWithNetwork = (network, sites = {}) => {
      messageListeners.length = 0
      storageChangeListeners.length = 0
      windowRemovedListeners.length = 0
      createdWindows.length = 0
      global.chrome.tabs.query.mockClear()
      global.chrome.tabs.sendMessage.mockClear()
      storageData.networkType = network
      storageData.connectedSites = sites
      loadBackground()
    }

    const approve = (result, windowId = 700) => {
      dispatch({ requestId: 'r1', method: 'connect', params: {} }, dappSender)
      dispatch(
        {
          action: 'popupResponse',
          method: 'connect',
          requestId: internalIdFor(windowId),
          origin: 'https://bridge.example',
          windowId,
          result,
        },
        extensionSender,
      )
    }

    it('revokes a mainnet grant on switch to testnet and fails closed', () => {
      bootWithNetwork('mainnet')
      approve(mainnetSession)
      expect(
        storageData.connectedSites['https://bridge.example'],
      ).toMatchObject({ network: 'mainnet' })
      expect(
        dispatch({ method: 'checkConnection' }, dappSender).reply.current,
      ).toEqual({ result: { isConnected: true } })

      // the wallet UI switches mainnet → testnet
      publishNetwork('testnet')

      // the stale grant was revoked proactively and the site's tabs told
      // to drop their cached addresses
      expect(
        storageData.connectedSites['https://bridge.example'],
      ).toBeUndefined()
      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledWith(
        1,
        { type: 'MOJITO_SESSION_REVOKED', origin: 'https://bridge.example' },
        expect.any(Function),
      )

      // checkConnection fails closed on the new network
      expect(
        dispatch({ method: 'checkConnection' }, dappSender).reply.current,
      ).toEqual({ result: { isConnected: false } })

      // getSession refuses: no stale mainnet addresses disclosed
      expect(
        dispatch({ method: 'getSession' }, dappSender).reply.current,
      ).toEqual({ result: null })

      // connect opens a FRESH approval instead of answering the stale grant
      const reconnect = dispatch(
        { requestId: 'r2', method: 'connect', params: {} },
        dappSender,
      )
      expect(reconnect.reply.current).toBeUndefined()
      expect(reconnect.keptOpen).toBe(true)
      expect(createdWindows).toHaveLength(2) // the first approval was 700
      expect(storageData['pendingRequest:701']).toMatchObject({
        action: 'connect',
        origin: 'https://bridge.example',
      })

      // re-approval ON THE NEW network answers with the NEW session
      dispatch(
        {
          action: 'popupResponse',
          method: 'connect',
          requestId: internalIdFor(701),
          origin: 'https://bridge.example',
          windowId: 701,
          result: sessionData, // testnet session
        },
        extensionSender,
      )
      expect(reconnect.reply.current.result).toEqual(sessionData)
      expect(
        dispatch({ method: 'checkConnection' }, dappSender).reply.current,
      ).toEqual({ result: { isConnected: true } })
      expect(
        dispatch({ method: 'getSession' }, dappSender).reply.current,
      ).toMatchObject({ result: { network: 'testnet' } })
    })

    it('same-network grants keep answering normally (no false revocation)', () => {
      bootWithNetwork('testnet')
      approve(sessionData)

      // re-publishing the SAME network must not revoke anything
      publishNetwork('testnet')
      expect(storageData.connectedSites['https://bridge.example']).toBeTruthy()
      expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalled()

      expect(
        dispatch({ method: 'checkConnection' }, dappSender).reply.current,
      ).toEqual({ result: { isConnected: true } })
      expect(
        dispatch({ method: 'getSession' }, dappSender).reply.current,
      ).toMatchObject({ result: { network: 'testnet' } })

      // an already-connected site is still answered from the stored grant
      const repeat = dispatch(
        { requestId: 'r9', method: 'connect', params: {} },
        dappSender,
      )
      expect(repeat.keptOpen).toBe(false)
      expect(
        repeat.reply.current.result.addressesByChain.mintlayer.receiving,
      ).toEqual(['tmtc1qabc'])
    })

    it('a worker that boots after a switch sweeps stale grants before answering', () => {
      // the switch happened while the worker was dead: storage holds the
      // NEW network AND the stale mainnet grant
      bootWithNetwork('testnet', {
        'https://bridge.example': { ...mainnetSession, timestamp: 1 },
      })

      // revoked at load, before any queued message is answered
      expect(storageData.connectedSites).toEqual({})
      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledWith(
        1,
        { type: 'MOJITO_SESSION_REVOKED', origin: 'https://bridge.example' },
        expect.any(Function),
      )
      expect(
        dispatch({ method: 'checkConnection' }, dappSender).reply.current,
      ).toEqual({ result: { isConnected: false } })
      expect(
        dispatch({ method: 'getSession' }, dappSender).reply.current,
      ).toEqual({ result: null })
    })

    it('a grant that lands on the old network after the switch never answers', () => {
      // razor-edge race: the approval completes with a grant approved on
      // mainnet AFTER the wallet already switched to testnet (the sweep
      // already ran) — the read-side re-validation is the last line of
      // defense and must treat the stale grant as absent.
      bootWithNetwork('testnet')
      approve(mainnetSession)
      expect(
        storageData.connectedSites['https://bridge.example'],
      ).toMatchObject({ network: 'mainnet' })

      expect(
        dispatch({ method: 'checkConnection' }, dappSender).reply.current,
      ).toEqual({ result: { isConnected: false } })
      expect(
        dispatch({ method: 'getSession' }, dappSender).reply.current,
      ).toEqual({ result: null })
      // connect does NOT return the stale grant: fresh approval instead
      const reconnect = dispatch(
        { requestId: 'r2', method: 'connect', params: {} },
        dappSender,
      )
      expect(reconnect.reply.current).toBeUndefined()
      expect(reconnect.keptOpen).toBe(true)
    })

    // The boot read and a live switch can interleave: storage.onChanged
    // adopts the NEW network while the boot get is still in flight, then
    // the boot callback lands with the OLDER (pre-switch) snapshot. The
    // snapshot must never revert the adopted network — reverting would
    // resurrect the very grants the adoption swept.
    it('a boot snapshot landing after an adopted switch cannot revert the network', () => {
      let resolveBootGet
      const realGet = global.chrome.storage.local.get
      // defer ONLY the boot read (['connectedSites', 'networkType',
      // 'walletLockAt']): its callback resolves later, after the switch was
      // adopted live
      global.chrome.storage.local.get = (keys, cb) => {
        if (Array.isArray(keys) && keys.includes('networkType')) {
          resolveBootGet = () =>
            cb({
              // OLDER snapshot: read before the switch (mainnet grant)
              connectedSites: {
                'https://bridge.example': { ...mainnetSession, timestamp: 1 },
              },
              networkType: 'mainnet',
            })
          return
        }
        realGet(keys, cb)
      }

      bootWithNetwork('mainnet', {
        'https://bridge.example': { ...mainnetSession, timestamp: 1 },
      })
      expect(resolveBootGet).toBeDefined()

      // the wallet UI switches mainnet → testnet while the boot get is in
      // flight: onChanged adopts testnet (its sweep no-ops — the map is
      // still empty at this point)
      publishNetwork('testnet')

      // ...then the stale pre-switch snapshot lands
      resolveBootGet()

      // the adopted (testnet) network wins: the mainnet grant is swept and
      // never answers
      expect(storageData.connectedSites).toEqual({})
      expect(
        dispatch({ method: 'checkConnection' }, dappSender).reply.current,
      ).toEqual({ result: { isConnected: false } })
      expect(
        dispatch({ method: 'getSession' }, dappSender).reply.current,
      ).toEqual({ result: null })
    })

    // Pre-upgrade grants carry no network stamp: they cannot be proven
    // current, so the first published network fails them closed — swept,
    // tabs notified, and the dApp must reconnect with a fresh approval.
    it('revokes pre-upgrade grants without a network stamp (fail closed)', () => {
      bootWithNetwork('testnet', {
        'https://bridge.example': {
          address: {
            testnet: { receiving: ['tmtc1qabc'], change: ['tmtc1qchg'] },
          },
          addressesByChain: {
            mintlayer: { receiving: ['tmtc1qabc'], change: ['tmtc1qchg'] },
          },
          timestamp: 1,
        },
      })

      // swept at boot, before any message is answered
      expect(storageData.connectedSites).toEqual({})
      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledWith(
        1,
        { type: 'MOJITO_SESSION_REVOKED', origin: 'https://bridge.example' },
        expect.any(Function),
      )

      expect(
        dispatch({ method: 'checkConnection' }, dappSender).reply.current,
      ).toEqual({ result: { isConnected: false } })
      expect(
        dispatch({ method: 'getSession' }, dappSender).reply.current,
      ).toEqual({ result: null })

      // connect opens a FRESH approval instead of answering the unstamped grant
      const reconnect = dispatch(
        { requestId: 'r2', method: 'connect', params: {} },
        dappSender,
      )
      expect(reconnect.reply.current).toBeUndefined()
      expect(reconnect.keptOpen).toBe(true)
    })

    it('forgets, at start, grants made before sessions carried change addresses', () => {
      const receivingOnly = {
        address: { testnet: { receiving: ['tmtc1qabc'] } },
        addressesByChain: { mintlayer: { receiving: ['tmtc1qabc'] } },
        network: 'testnet',
        timestamp: Date.now(),
      }
      bootWithNetwork('testnet', {
        'https://bridge.example': receivingOnly,
        'https://bare.example': { network: 'testnet', timestamp: Date.now() },
        'https://other-chain.example': {
          addressesByChain: { bitcoin: { receiving: ['tb1q'] } },
          network: 'testnet',
          timestamp: Date.now(),
        },
      })

      expect(storageData.connectedSites).toStrictEqual({})
    })

    it('turns down signing for a grant it no longer honours', () => {
      const receivingOnly = {
        address: { testnet: { receiving: ['tmtc1qabc'] } },
        addressesByChain: { mintlayer: { receiving: ['tmtc1qabc'] } },
        network: 'testnet',
        timestamp: Date.now(),
      }
      bootWithNetwork('testnet', { 'https://bridge.example': receivingOnly })
      const notConnected = {
        error: {
          code: 'NOT_CONNECTED',
          message:
            'This site is not connected to the wallet. Call connect first.',
        },
      }

      for (const method of [
        'signTransaction',
        'signChallenge',
        'requestSecretHash',
      ]) {
        const asked = dispatch(
          { requestId: `r-${method}`, method, params: {} },
          dappSender,
        )
        expect(asked.reply.current).toEqual(notConnected)
        expect(asked.keptOpen).toBe(false)
      }
      expect(createdWindows).toHaveLength(0)
    })

    it('asks again for a grant whose session has no change addresses', () => {
      const receivingOnly = {
        address: { testnet: { receiving: ['tmtc1qabc'] } },
        addressesByChain: {
          mintlayer: {
            receiving: ['tmtc1qabc'],
            publicKeys: { receiving: ['02'] },
          },
        },
        network: 'testnet',
        timestamp: Date.now(),
      }
      bootWithNetwork('testnet', { 'https://bridge.example': receivingOnly })

      expect(
        dispatch({ method: 'checkConnection' }, dappSender).reply.current,
      ).toEqual({ result: { isConnected: false } })
      expect(
        dispatch({ method: 'getSession' }, dappSender).reply.current,
      ).toEqual({ result: null })

      const fresh = {
        address: {
          testnet: { receiving: ['tmtc1qabc'], change: ['tmtc1qchg'] },
        },
        addressesByChain: {
          mintlayer: { receiving: ['tmtc1qabc'], change: ['tmtc1qchg'] },
        },
        network: 'testnet',
      }
      approve(fresh)

      expect(
        dispatch({ method: 'checkConnection' }, dappSender).reply.current,
      ).toEqual({ result: { isConnected: true } })
      expect(
        dispatch({ method: 'getSession' }, dappSender).reply.current,
      ).toEqual({
        result: {
          address: fresh.address,
          addressesByChain: fresh.addressesByChain,
          network: 'testnet',
        },
      })
    })

    // The switch's durable deletion must survive a failing persist exactly
    // like the lock/epoch revocations: both writes fail (initial + retry) →
    // revocationPending stays set with the stale grant still durable → a
    // later sweep's durable re-read finishes the deletion and notifies the
    // tabs — the same self-heal a healthy persist would have produced.
    it('a restarted worker completes a network-switch revocation whose persist failed twice', () => {
      jest.useFakeTimers()
      try {
        jest.setSystemTime(new Date('2026-01-01T00:00:00Z'))
        bootWithNetwork('mainnet')
        approve(mainnetSession)
        expect(
          storageData.connectedSites['https://bridge.example'],
        ).toMatchObject({ network: 'mainnet' })

        // the wallet switches mainnet → testnet while storage writes fail
        jest.setSystemTime(new Date('2026-01-01T00:01:00Z'))
        const originalSet = global.chrome.storage.local.set
        global.chrome.storage.local.set = (obj, cb) => {
          global.chrome.runtime.lastError = { message: 'quota exceeded' }
          cb()
          delete global.chrome.runtime.lastError
        }
        publishNetwork('testnet')
        jest.advanceTimersByTime(250)

        // the shared revocation path retried once, then gave up: memory
        // clean (reads fail closed), NO tab notified, durable copy still
        // holding the stale grant
        expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalled()
        expect(
          storageData.connectedSites['https://bridge.example'],
        ).toMatchObject({ network: 'mainnet' })
        expect(
          dispatch({ method: 'checkConnection' }, dappSender).reply.current,
        ).toEqual({ result: { isConnected: false } })
        expect(
          storageData.connectedSites['https://bridge.example'],
        ).toBeDefined()

        // storage recovers and the worker restarts: its boot finds the
        // stale grant in storage and completes the switch's deletion
        global.chrome.storage.local.set = originalSet
        bootWithNetwork('testnet', storageData.connectedSites)

        // durable deletion landed and the site's tabs were told — exactly
        // the propagation a healthy switch persist would have produced
        expect(storageData.connectedSites).toEqual({})
        expect(global.chrome.tabs.sendMessage).toHaveBeenCalledWith(
          1,
          { type: 'MOJITO_SESSION_REVOKED', origin: 'https://bridge.example' },
          expect.any(Function),
        )
        expect(
          dispatch({ method: 'checkConnection' }, dappSender).reply.current,
        ).toEqual({ result: { isConnected: false } })
      } finally {
        jest.useRealTimers()
      }
    })
  })

  describe('unsupported origins (an opaque-origin page shares no grant)', () => {
    const unsupportedOriginError = {
      error: {
        code: 'UNSUPPORTED_ORIGIN',
        message: 'This site cannot be identified.',
      },
    }

    // The browser reports an opaque-origin document (a page served with a
    // sandboxing CSP, a data: document...) as the literal string "null":
    // every such page on every site is the SAME value to the worker.
    const opaqueSenderA = {
      ...tabDappSender,
      origin: 'null',
      url: 'https://sandbox-a.example/page',
    }
    const opaqueSenderB = {
      ...tabDappSender,
      origin: 'null',
      url: 'https://sandbox-b.example/other',
    }

    const unsupportedSenders = [
      ['the opaque origin "null"', opaqueSenderA],
      ['the opaque origin "null" on an unrelated site', opaqueSenderB],
      [
        'the origin "unknown"',
        { id: 'some-site', origin: 'unknown', tab: { id: 5, windowId: 3 } },
      ],
      [
        'a sender with neither origin nor url',
        { id: 'some-site', tab: { id: 5, windowId: 3 } },
      ],
      [
        "the wallet's own page (chrome-extension://)",
        { ...extensionSender, tab: { id: 5, windowId: 3 } },
      ],
      [
        'a moz-extension:// origin',
        {
          id: 'moz-ext-id',
          origin: 'moz-extension://moz-ext-id',
          url: 'moz-extension://moz-ext-id/index.html',
          tab: { id: 5, windowId: 3 },
        },
      ],
    ]

    // Every method a dApp can relay through request().
    const dAppMessages = [
      ['connect', { requestId: 'r1', method: 'connect', params: {} }],
      ['disconnect', { method: 'disconnect' }],
      ['checkConnection', { method: 'checkConnection' }],
      ['getSession', { method: 'getSession' }],
      [
        'signTransaction',
        { requestId: 's1', method: 'signTransaction', params: { txData: {} } },
      ],
      [
        'signChallenge',
        { requestId: 'c1', method: 'signChallenge', params: { message: 'hi' } },
      ],
      ['version', { method: 'version' }],
    ]

    const pendingRequestKeys = () =>
      Object.keys(storageData).filter((key) =>
        key.startsWith('pendingRequest:'),
      )

    // Boots a worker whose storage ALREADY holds the given grants — the
    // way a snapshot persisted by a previous worker is loaded at startup.
    // Only the fresh worker's listeners stay registered.
    const bootWithSites = (sites) => {
      messageListeners.length = 0
      storageChangeListeners.length = 0
      windowRemovedListeners.length = 0
      createdWindows.length = 0
      storageData.connectedSites = sites
      loadBackground()
    }

    // Puts a grant under the given key into the LIVE map the way the wallet
    // UI's approval response does. The boot sweep removes unsupported keys
    // from the snapshot, so this is the only way such a key can exist in a
    // running worker (the state an earlier build could leave behind).
    const seedLiveGrantFor = (origin) => {
      // from an origin that holds no grant, so a real approval is opened
      dispatch(
        { requestId: 'r1', method: 'connect', params: {} },
        {
          id: 'some-site',
          origin: 'https://seed.example',
          url: 'https://seed.example/',
        },
      )
      dispatch(
        {
          action: 'popupResponse',
          method: 'connect',
          requestId: internalIdFor(700),
          origin,
          windowId: 700,
          result: sessionData,
        },
        extensionSender,
      )
    }

    const snapshotOf = (value) => JSON.parse(JSON.stringify(value))

    it('connect from an opaque-origin page is refused: no approval target, no pending request, no grant', () => {
      const { reply, keptOpen } = dispatch(
        { requestId: 'r1', method: 'connect', params: {} },
        opaqueSenderA,
      )

      expect(reply.current).toEqual(unsupportedOriginError)
      expect(keptOpen).toBe(false)
      expect(createdWindows).toHaveLength(0)
      expect(global.chrome.sidePanel.open).not.toHaveBeenCalled()
      expect(pendingRequestKeys()).toEqual([])
      expect(storageData.connectedSites ?? {}).toEqual({})
    })

    it('an unrelated opaque-origin page never reads a grant stored under "null"', () => {
      seedLiveGrantFor('null')
      const before = snapshotOf(storageData.connectedSites)
      expect(before.null).toMatchObject({
        addressesByChain: sessionData.addressesByChain,
      })

      const session = dispatch({ method: 'getSession' }, opaqueSenderB)
      expect(session.reply.current).toEqual(unsupportedOriginError)
      expect(JSON.stringify(session.reply.current)).not.toContain('tmtc1qabc')

      const check = dispatch({ method: 'checkConnection' }, opaqueSenderB)
      expect(check.reply.current).toEqual(unsupportedOriginError)

      // the grant under the shared key authorizes nothing: not even an
      // approval surface
      const sign = dispatch(
        { requestId: 's1', method: 'signTransaction', params: {} },
        opaqueSenderB,
      )
      expect(sign.reply.current).toEqual(unsupportedOriginError)
      expect(global.chrome.sidePanel.open).not.toHaveBeenCalled()
      expect(pendingRequestKeys()).toEqual([])
      // ...and the refused requests neither rewrite nor remove it
      expect(storageData.connectedSites).toEqual(before)
    })

    it('disconnect from an opaque-origin page is refused and leaves the grant store untouched', () => {
      bootWithSites({
        'https://bridge.example': { ...sessionData, timestamp: 2 },
      })
      seedLiveGrantFor('null')
      const before = snapshotOf(storageData.connectedSites)
      expect(Object.keys(before).sort()).toEqual([
        'https://bridge.example',
        'null',
      ])

      const { reply } = dispatch({ method: 'disconnect' }, opaqueSenderA)

      expect(reply.current).toEqual(unsupportedOriginError)
      // neither the shared-key grant nor a real site's grant was deleted
      expect(storageData.connectedSites).toEqual(before)
      // no revocation was broadcast to any tab
      expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalled()
    })

    it('a worker that boots with grants under unsupported keys removes them and keeps the rest', () => {
      const supportedGrant = { ...sessionData, timestamp: 2 }
      bootWithSites({
        null: { ...sessionData, timestamp: 1 },
        unknown: { ...sessionData, timestamp: 1 },
        'https://dapp.example': supportedGrant,
      })

      // removed from the PERSISTED map, not only from memory
      expect(storageData.connectedSites).toEqual({
        'https://dapp.example': supportedGrant,
      })
      // the surviving grant is untouched and still answers
      const survivor = dispatch(
        { method: 'getSession' },
        {
          id: 'some-site',
          origin: 'https://dapp.example',
          url: 'https://dapp.example/',
        },
      )
      expect(survivor.reply.current).toMatchObject({
        result: { address: sessionData.address },
      })
      // the removals were propagated like any other revocation — and the
      // surviving origin was NOT announced as revoked
      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledWith(
        1,
        { type: 'MOJITO_SESSION_REVOKED', origin: 'null' },
        expect.any(Function),
      )
      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledWith(
        1,
        { type: 'MOJITO_SESSION_REVOKED', origin: 'unknown' },
        expect.any(Function),
      )
      expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ origin: 'https://dapp.example' }),
        expect.anything(),
      )
    })

    describe.each(unsupportedSenders)('%s', (_name, sender) => {
      it.each(dAppMessages)(
        '%s is refused before any state is touched',
        (_method, message) => {
          const { reply, keptOpen } = dispatch(message, sender)

          expect(reply.current).toEqual(unsupportedOriginError)
          expect(keptOpen).toBe(false)
          expect(createdWindows).toHaveLength(0)
          expect(global.chrome.sidePanel.open).not.toHaveBeenCalled()
          expect(pendingRequestKeys()).toEqual([])
          expect(storageData.connectedSites ?? {}).toEqual({})
        },
      )
    })

    describe.each([
      [
        'https://dapp.example',
        {
          id: 'some-site',
          origin: 'https://dapp.example',
          url: 'https://dapp.example/',
        },
      ],
      [
        'http://localhost:3000',
        {
          id: 'some-site',
          origin: 'http://localhost:3000',
          url: 'http://localhost:3000/',
        },
      ],
      [
        'http://127.0.0.1:5173',
        {
          id: 'some-site',
          origin: 'http://127.0.0.1:5173',
          url: 'http://127.0.0.1:5173/',
        },
      ],
      [
        'the url-derived fallback (no sender.origin)',
        { id: 'some-site', url: 'https://dapp.example/page' },
      ],
    ])('%s stays supported', (_name, sender) => {
      it('connect opens an approval keyed by the origin, and the approved grant answers', () => {
        const origin = new URL(sender.url).origin
        const connect = dispatch(
          { requestId: 'r1', method: 'connect', params: {} },
          sender,
        )
        expect(connect.reply.current).toBeUndefined()
        expect(connect.keptOpen).toBe(true)
        expect(createdWindows).toHaveLength(1)
        expect(storageData['pendingRequest:700']).toMatchObject({
          action: 'connect',
          origin,
        })

        dispatch(
          {
            action: 'popupResponse',
            method: 'connect',
            requestId: internalIdFor(700),
            origin,
            windowId: 700,
            result: sessionData,
          },
          extensionSender,
        )
        expect(connect.reply.current.result).toEqual(sessionData)
        expect(
          dispatch({ method: 'checkConnection' }, sender).reply.current,
        ).toEqual({ result: { isConnected: true } })
        expect(
          dispatch({ method: 'getSession' }, sender).reply.current,
        ).toMatchObject({ result: { address: sessionData.address } })
      })
    })
  })

  describe('self-healing content-script injection', () => {
    const CONTENT_SCRIPT_FILE = 'explorer-content.js'

    it('re-injects the very script the manifest declares', () => {
      const { buildManifest } = require('../manifest/manifest.js')
      for (const browser of ['chrome', 'firefox']) {
        const manifest = buildManifest({ browser, version: '1.0.0' })
        expect(manifest.content_scripts[0].js).toEqual([CONTENT_SCRIPT_FILE])
      }
    })

    // A reload/update wipes content scripts from already-open tabs. The
    // sweep pings every tab and re-injects where the ping goes unanswered
    // (MV3 signals that via runtime.lastError, not a throw).
    const useSweepTabs = () => {
      // includes a tab with a non-numeric id: the sweep must skip it
      global.chrome.tabs.query.mockImplementation((query, cb) =>
        cb([{ id: 1 }, { id: 2 }, { id: 'no-id' }]),
      )
    }

    const registeredListener = (event) => {
      expect(event.addListener).toHaveBeenCalledTimes(1)
      return event.addListener.mock.calls[0][0]
    }

    // Fire the callbacks the sweep stored on tabs.sendMessage. lastError is
    // shared mutable state across the whole chrome mock: set it only around
    // each invocation and delete it afterwards so nothing leaks into later
    // callbacks or tests.
    const answerPings = ({ withLastError }) => {
      for (const call of global.chrome.tabs.sendMessage.mock.calls) {
        const sendCallback = call[2]
        if (typeof sendCallback !== 'function') continue
        if (withLastError) {
          global.chrome.runtime.lastError = { message: 'context invalidated' }
        }
        try {
          sendCallback()
        } finally {
          delete global.chrome.runtime.lastError
        }
      }
    }

    afterEach(() => {
      delete global.chrome.runtime.lastError
    })

    it('sweeps every open tab on install/update and re-injects where the content script is dead', () => {
      useSweepTabs()
      const onInstalledListener = registeredListener(
        global.chrome.runtime.onInstalled,
      )

      onInstalledListener()

      // every numerically-id'd tab was pinged...
      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledTimes(2)
      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledWith(
        1,
        { type: 'MOJITO_PING' },
        expect.any(Function),
      )
      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledWith(
        2,
        { type: 'MOJITO_PING' },
        expect.any(Function),
      )
      // ...but the non-numeric-id tab was never touched
      expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalledWith(
        'no-id',
        expect.anything(),
        expect.anything(),
      )
      // pings alone inject nothing: injection happens only when a ping
      // comes back with lastError (the default mock never answers)
      expect(global.chrome.scripting.executeScript).not.toHaveBeenCalled()

      // the pings now answer as dead content scripts (extension reloaded)
      answerPings({ withLastError: true })

      expect(global.chrome.scripting.executeScript).toHaveBeenCalledTimes(2)
      expect(global.chrome.scripting.executeScript).toHaveBeenCalledWith({
        target: { tabId: 1 },
        files: [CONTENT_SCRIPT_FILE],
      })
      expect(global.chrome.scripting.executeScript).toHaveBeenCalledWith({
        target: { tabId: 2 },
        files: [CONTENT_SCRIPT_FILE],
      })
    })

    it('does not re-inject when the content script is alive (no lastError)', () => {
      useSweepTabs()
      registeredListener(global.chrome.runtime.onInstalled)()

      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledTimes(2)

      // every ping answers cleanly: the content scripts are alive
      answerPings({ withLastError: false })

      expect(global.chrome.scripting.executeScript).not.toHaveBeenCalled()
    })

    it('runs the same sweep on browser start (onStartup)', () => {
      useSweepTabs()
      const onStartupListener = registeredListener(
        global.chrome.runtime.onStartup,
      )

      onStartupListener()

      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledTimes(2)
      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledWith(
        1,
        { type: 'MOJITO_PING' },
        expect.any(Function),
      )
      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledWith(
        2,
        { type: 'MOJITO_PING' },
        expect.any(Function),
      )
      expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalledWith(
        'no-id',
        expect.anything(),
        expect.anything(),
      )

      // dead content scripts on startup get re-injected too
      answerPings({ withLastError: true })
      expect(global.chrome.scripting.executeScript).toHaveBeenCalledTimes(2)
    })

    // Regression: restricted targets (chrome://, other extensions' pages,
    // about:, file:) can never host the wallet content script — sweeping
    // them used to surface user-visible errors like "Cannot access a
    // chrome:// URL". The sweep must consult the tab's url up front and
    // ping/re-inject ONLY injectable http(s) tabs.
    it('skips restricted targets (chrome://, extension pages) entirely', () => {
      global.chrome.tabs.query.mockImplementation((query, cb) =>
        cb([
          { id: 1, url: 'https://bridge.example/' },
          { id: 2, url: 'chrome://settings/' },
          { id: 3, url: `chrome-extension://${EXT_ID}/wallet.html` },
          { id: 4, url: 'about:blank' },
          { id: 5, url: 'file:///home/user/page.html' },
        ]),
      )
      registeredListener(global.chrome.runtime.onInstalled)()

      // only the plain https tab was pinged...
      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledTimes(1)
      expect(global.chrome.tabs.sendMessage).toHaveBeenCalledWith(
        1,
        { type: 'MOJITO_PING' },
        expect.any(Function),
      )
      // ...and none of the restricted targets were ever touched
      expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalledWith(
        2,
        expect.anything(),
        expect.anything(),
      )
      expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalledWith(
        3,
        expect.anything(),
        expect.anything(),
      )
      expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalledWith(
        4,
        expect.anything(),
        expect.anything(),
      )
      expect(global.chrome.tabs.sendMessage).not.toHaveBeenCalledWith(
        5,
        expect.anything(),
        expect.anything(),
      )

      // the https tab's ping answers as a dead content script: exactly one
      // re-injection, for that tab only — restricted targets never get one
      answerPings({ withLastError: true })
      expect(global.chrome.scripting.executeScript).toHaveBeenCalledTimes(1)
      expect(global.chrome.scripting.executeScript).toHaveBeenCalledWith({
        target: { tabId: 1 },
        files: [CONTENT_SCRIPT_FILE],
      })
    })

    // Regression: without the "tabs" permission Chrome hides the tab url
    // (undefined) — such a tab is NOT restricted (it may be injectable), so
    // the sweep still pings it. But if the page turns out unreachable, the
    // failed re-injection used to log user-visible console.error noise
    // ("... manifest must request permission to access the respective
    // host."). Unreachable-by-design targets must stay quiet.
    it('stays quiet when injection fails on an unreachable page', async () => {
      const consoleErrorSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      try {
        global.chrome.tabs.query.mockImplementation((query, cb) =>
          cb([{ id: 1 }]),
        )
        global.chrome.scripting.executeScript = jest
          .fn()
          .mockRejectedValue(
            new Error(
              'Cannot access contents of the page. Extension manifest must request permission to access the respective host.',
            ),
          )

        registeredListener(global.chrome.runtime.onInstalled)()
        answerPings({ withLastError: true })

        // let the executeScript rejection settle into the .catch handler
        await Promise.resolve()
        await Promise.resolve()

        expect(global.chrome.scripting.executeScript).toHaveBeenCalledTimes(1)
        expect(consoleErrorSpy).not.toHaveBeenCalled()
      } finally {
        consoleErrorSpy.mockRestore()
      }
    })
  })
})
