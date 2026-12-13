import {
  captureDelegationRequest,
  isDelegationRequesterLive,
  popupSlotBusy,
} from './requests'

const origin = 'https://babbage.explorer.mintlayer.org'
const network = {
  kind: 'testnet',
  genesisId: 'acf37a3f1745238c45db2e4a6e0f087989e4bfcc1c431dbe31028299f485cd97',
}
const session = {
  accountId: '5',
  epoch: 'a783ea12-dc52-4a8b-81e7-bdcf17e79d10',
}
const sender = {
  tab: { id: 10 },
  frameId: 0,
  documentId: '1234',
  documentLifecycle: 'active',
}
const grant = { network: 'testnet', timestamp: 5, delegationSession: session }
const scope = {
  origin,
  network,
  token: '43c9a5eb-0647-4d26-b918-9462f41ae99b',
  now: 10,
}
const request = (s = sender, g = grant, o = {}) =>
  captureDelegationRequest(s, g, { ...scope, ...o })

test('admission freezes the original unlock epoch, chain, grant and initiating document', () => {
  const original = { ...grant, delegationSession: { ...session } }
  const admitted = request(sender, original)
  original.delegationSession.accountId = '6'
  expect(admitted.binding).toEqual({
    session,
    network,
    origin,
    grantTimestamp: 5,
  })
  expect(admitted.requester).toMatchObject({
    tabId: 10,
    documentId: '1234',
    token: scope.token,
  })
  expect(admitted.requester.deadline).toBeLessThan(scope.now + 5 * 60 * 1000)
})

test.each([
  { ...sender, frameId: 2 },
  { ...sender, documentId: null },
  { ...sender, documentLifecycle: 'cached' },
])('rejects non-top-level, unidentified or non-active documents', (bad) => {
  expect(request(bad)).toBeNull()
})

test('a closed document or expired request cannot authenticate the approval', async () => {
  const { requester } = request()
  const sendMessage = jest.fn((_tabId, _message, _options, cb) =>
    cb({ pending: true }),
  )
  const api = { tabs: { sendMessage }, runtime: {} }
  expect(await isDelegationRequesterLive(api, requester, () => 10)).toBe(true)
  expect(sendMessage).toHaveBeenCalledWith(
    10,
    { type: 'MOJITO_DELEGATION_PENDING', token: scope.token },
    { documentId: '1234', frameId: 0 },
    expect.any(Function),
  )
  expect(
    await isDelegationRequesterLive(api, requester, () => requester.deadline),
  ).toBe(false)
  api.runtime.lastError = { message: 'Not available' }
  expect(await isDelegationRequesterLive(api, requester, () => 10)).toBe(false)
})

test('popup will not take an existing panel, fallback or pending slot', () => {
  for (const state of [
    { panelMode: true, requestId: 'existing' },
    { opening: true },
    { id: 11 },
    { popupWindowId: 12 },
    { requestId: 'pending' },
  ])
    expect(popupSlotBusy(state)).toBe(true)
  expect(
    popupSlotBusy({
      id: false,
      popupWindowId: null,
      requestId: null,
      opening: false,
    }),
  ).toBe(false)
})
