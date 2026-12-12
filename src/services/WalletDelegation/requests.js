import { readDelegationSession } from './browserAuth'

// Be conservative relative to the five-minute bridge timeout.
export const DELEGATION_REQUEST_MS = 4 * 60 * 1000 + 30 * 1000
const PING_TIMEOUT_MS = 2000

export function captureDelegationRequest(
  sender,
  grant,
  { origin, network, token, now = Date.now() },
) {
  const session = readDelegationSession(grant?.delegationSession)
  if (
    !session ||
    grant.network !== network.kind ||
    !Number.isSafeInteger(grant.timestamp) ||
    grant.timestamp > now ||
    !Number.isInteger(sender.tab?.id) ||
    sender.frameId !== 0 ||
    sender.documentLifecycle !== 'active' ||
    typeof sender.documentId !== 'string' ||
    !sender.documentId ||
    typeof token !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
      token,
    )
  )
    return null
  return Object.freeze({
    binding: Object.freeze({
      origin,
      network: Object.freeze({ ...network }),
      session: Object.freeze(session),
      grantTimestamp: grant.timestamp,
    }),
    requester: Object.freeze({
      tabId: sender.tab.id,
      documentId: sender.documentId,
      token,
      deadline: now + DELEGATION_REQUEST_MS,
    }),
  })
}

export function isDelegationRequesterLive(api, requester, now = Date.now) {
  if (!requester || now() >= requester.deadline || !api.tabs?.sendMessage)
    return Promise.resolve(false)
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), PING_TIMEOUT_MS)
    try {
      api.tabs.sendMessage(
        requester.tabId,
        {
          type: 'MOJITO_DELEGATION_PENDING',
          token: requester.token,
        },
        { documentId: requester.documentId, frameId: 0 },
        (reply) => {
          clearTimeout(timer)
          resolve(
            !api.runtime.lastError &&
              reply?.pending === true &&
              now() < requester.deadline,
          )
        },
      )
    } catch {
      clearTimeout(timer)
      resolve(false)
    }
  })
}

export const popupSlotBusy = (slot) =>
  Boolean(
    slot.requestId ||
    slot.opening ||
    typeof slot.id === 'number' ||
    typeof slot.popupWindowId === 'number',
  )
