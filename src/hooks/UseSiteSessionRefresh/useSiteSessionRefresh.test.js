import { renderHook } from '@testing-library/react'

import { refreshSiteSession } from '@Browser'

import useSiteSessionRefresh from './useSiteSessionRefresh'

jest.mock('@Browser', () => ({ refreshSiteSession: jest.fn() }))

const key = (byte) => ({ 0: byte, 1: byte + 1 })

const ml = {
  mlReceivingAddresses: ['tmt1qreceiving0', 'tmt1qreceiving1'],
  mlChangeAddresses: ['tmt1qchange0', 'tmt1qchange1', 'tmt1qchange2'],
  mlReceivingPublicKeys: [key(1), key(3)],
  mlChangePublicKeys: [key(5), key(7), key(9)],
}

const wallet = {
  account: '7',
  network: 'testnet',
  ml,
  nextChange: 'tmt1qchange1',
}

beforeEach(() => {
  jest.clearAllMocks()
})

test('gives the background the wallet’s addresses, its next change address first', () => {
  renderHook(() => useSiteSessionRefresh(wallet))

  expect(refreshSiteSession).toHaveBeenCalledTimes(1)
  expect(refreshSiteSession).toHaveBeenCalledWith({
    account: '7',
    network: 'testnet',
    mintlayer: {
      receiving: ['tmt1qreceiving0', 'tmt1qreceiving1'],
      change: ['tmt1qchange1', 'tmt1qchange0', 'tmt1qchange2'],
      publicKeys: {
        receiving: ['0102', '0304'],
        change: ['0708', '0506', '090a'],
      },
    },
  })
})

test('gives them again when the next change address moves on', () => {
  const { rerender } = renderHook((props) => useSiteSessionRefresh(props), {
    initialProps: wallet,
  })

  rerender({ ...wallet, nextChange: 'tmt1qchange2' })

  expect(refreshSiteSession).toHaveBeenCalledTimes(2)
  expect(refreshSiteSession.mock.calls[1][0].mintlayer.change[0]).toBe(
    'tmt1qchange2',
  )
})

test.each([
  ['no wallet is unlocked', { account: '' }],
  ['the next change address is not known yet', { nextChange: undefined }],
  ['the wallet has no Mintlayer addresses', { ml: undefined }],
  [
    'the wallet has no receiving address',
    { ml: { ...ml, mlReceivingAddresses: [] } },
  ],
  [
    'the wallet lists no receiving addresses',
    { ml: { ...ml, mlReceivingAddresses: undefined } },
  ],
])('gives nothing while %s', (_case, change) => {
  renderHook(() => useSiteSessionRefresh({ ...wallet, ...change }))

  expect(refreshSiteSession).not.toHaveBeenCalled()
})
