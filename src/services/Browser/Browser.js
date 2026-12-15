/* eslint-disable no-undef */

// Chrome exposes the extension APIs on `chrome`, Firefox on `browser`.
const api =
  typeof browser !== 'undefined' && browser?.runtime
    ? browser
    : typeof chrome !== 'undefined' && chrome?.runtime
      ? chrome
      : null

export const runtime = api?.runtime ?? null

export const windows = api?.windows ?? null

export const storage = api?.storage ?? null

// Answers the dApp request that opened this approval window, clears the
// pending request and closes the window. Exactly one of result/error.
export const sendPopupResponse = ({
  method,
  requestId,
  origin,
  result,
  error,
}) => {
  if (!runtime || !storage) return

  // The background clears the per-window pendingRequest entry when it
  // processes this response (keyed by THIS window's id, passed along so a
  // response can only ever clear its own request).
  const cleanup = () => {
    // Swallow the unchecked lastError (the background may be gone when the
    // response lands) to avoid Chrome's console noise.
    void runtime.lastError
    window.close()
    // Fallback for contexts where window.close() is ignored (e.g. the
    // approval page opened as a tab in dev): go back to the wallet.
    setTimeout(() => {
      if (!window.closed) window.location.replace('/')
    }, 150)
  }

  const send = (windowId) => {
    try {
      runtime.sendMessage(
        {
          action: 'popupResponse',
          method,
          requestId,
          origin,
          windowId,
          ...(error ? { error } : { result }),
        },
        cleanup,
      )
    } catch {
      cleanup()
    }
  }

  if (windows?.getCurrent) {
    windows.getCurrent((win) => send(win?.id ?? null))
  } else {
    send(null)
  }
}

// Publishes the wallet that is unlocked to chrome.storage.local
// ('walletAccount'): the service worker cannot read the wallet pages'
// localStorage, and it revokes the grants of any other wallet. One bounded
// rewrite on a failed write; every unlock check stamps it again.
export const stampWalletAccount = (id) => {
  if (!storage?.local || id == null || id === '') return
  let rewrote = false
  const write = () => {
    try {
      storage.local.set({ walletAccount: String(id) }, () => {
        const failed = runtime.lastError
        if (failed && !rewrote) {
          rewrote = true
          write()
        }
      })
    } catch {
      /* storage unavailable — the next unlock check stamps it again */
    }
  }
  write()
}

// Tells the background a wallet was deleted: it revokes every dApp grant
// that wallet approved. One bounded re-send on an {error} reply or an
// undelivered message.
export const notifyAccountDeleted = (id) => {
  if (!runtime) return
  let resent = false
  const send = () => {
    try {
      runtime.sendMessage(
        { action: 'accountDeleted', account: String(id) },
        (response) => {
          const undelivered = runtime.lastError
          if ((response?.error || undelivered) && !resent) {
            resent = true
            send()
          }
        },
      )
    } catch {
      /* messaging unavailable */
    }
  }
  send()
}

// Gives the background the addresses the unlocked wallet has now, for the
// grants it approved on `network`.
export const refreshSiteSession = ({ account, network, mintlayer }) => {
  if (!runtime) return
  try {
    runtime.sendMessage(
      {
        action: 'refreshSession',
        account: String(account),
        network,
        mintlayer,
      },
      () => {
        void runtime.lastError
      },
    )
  } catch {
    /* messaging unavailable */
  }
}

let approvalPanel = null

// Keeps a port open to the background while the side panel shows approvals:
// closing the panel disconnects it, and the background cancels the request
// the panel was showing.
export const holdApprovalPanel = (windowId) => {
  if (!runtime?.connect || typeof windowId !== 'number' || approvalPanel) {
    return
  }
  try {
    approvalPanel = runtime.connect({ name: `approval-panel:${windowId}` })
    approvalPanel.onDisconnect.addListener(() => {
      void runtime.lastError
      approvalPanel = null
    })
  } catch {
    approvalPanel = null
  }
}

// Tells the background the approval surface (side panel or popup) rendered
// the request: it cancels the popup-fallback timer for that requestId.
// Without this ack the background assumes the panel did not display the
// request and opens a new popup window for every approval.
// windowId (optional, this surface's own browser window) lets the
// background arbitrate when BOTH surfaces are showing the same request:
// the first to display owns it.
export const notifyApprovalDisplayed = (requestId, windowId) => {
  if (!runtime || !requestId) return
  try {
    runtime.sendMessage(
      {
        action: 'approvalDisplayed',
        requestId,
        ...(typeof windowId === 'number' ? { windowId } : {}),
      },
      () => {
        // Fire-and-forget: swallow the unchecked lastError (no responder
        // is expected for this message).
        void runtime.lastError
      },
    )
  } catch {
    /* messaging unavailable — the popup fallback then guarantees an
       approval surface, which is the safe outcome */
  }
}
