import { act, renderHook, waitFor } from '@testing-library/react'
import { Client, MintlayerApiProvider } from '@mintlayer/sdk'

import { useMintlayerClient } from './useMintlayerClient'

jest.mock('@mintlayer/sdk', () => ({
  Client: { create: jest.fn() },
  MintlayerApiProvider: jest.fn(),
}))

jest.mock('@Constants', () => ({
  EnvVars: {
    TESTNET_MINTLAYER_SERVERS: ['https://testnet.example', 'https://spare'],
    MAINNET_MINTLAYER_SERVERS: ['https://mainnet.example'],
  },
}))

class FakeAccountProvider {
  constructor(addresses, navigate) {
    this.addresses = addresses
    this.navigate = navigate
  }
}

const RECEIVING = ['tmt1receive0', 'tmt1receive1']
const CHANGE = ['tmt1change0']
const addressesOf = (receiving = RECEIVING, change = CHANGE) => ({
  mlReceivingAddresses: [...receiving],
  mlChangeAddresses: [...change],
})

const deferred = () => {
  let resolve
  const promise = new Promise((done) => (resolve = done))
  return { promise, resolve }
}

const clientNamed = (name) => ({ name, connect: jest.fn().mockResolvedValue() })

const render = (props) =>
  renderHook((hookProps) => useMintlayerClient(hookProps), {
    initialProps: {
      mlAddresses: addressesOf(),
      networkType: 'testnet',
      navigate: jest.fn(),
      AccountProvider: FakeAccountProvider,
      setClient: jest.fn(),
      ...props,
    },
  })

const optionsOf = (call) => Client.create.mock.calls[call][0]

beforeEach(() => {
  Client.create.mockReset()
  MintlayerApiProvider.mockReset()
  Client.create.mockImplementation(async () => clientNamed('client'))
})

test('waits for receiving addresses before creating a client, holding none meanwhile', () => {
  const setClient = jest.fn()
  render({ mlAddresses: undefined, setClient })
  render({ mlAddresses: addressesOf([], CHANGE), setClient })

  expect(Client.create).not.toHaveBeenCalled()
  expect(setClient.mock.calls).toStrictEqual([[null], [null]])
})

test('makes do with addresses read in part', async () => {
  const setClient = jest.fn()
  render({ mlAddresses: {}, setClient })
  render({
    mlAddresses: { mlReceivingAddresses: RECEIVING },
    setClient,
  })

  await waitFor(() => expect(Client.create).toHaveBeenCalledTimes(1))
  expect(optionsOf(0).accountProvider.addresses).toEqual({
    addressesByChain: {
      mintlayer: { receiving: RECEIVING, change: [] },
    },
  })
})

test('creates a connected client for the wallet addresses', async () => {
  const setClient = jest.fn()
  const client = clientNamed('first')
  Client.create.mockResolvedValueOnce(client)
  render({ setClient })

  await waitFor(() => expect(setClient).toHaveBeenCalledWith(client))
  expect(Client.create).toHaveBeenCalledTimes(1)
  expect(client.connect).toHaveBeenCalled()
  expect(MintlayerApiProvider).toHaveBeenCalledWith(
    'https://testnet.example',
    'https://testnet.example/batch',
  )
  const options = optionsOf(0)
  expect(options.network).toBe('testnet')
  expect(options.apiProvider).toBe(MintlayerApiProvider.mock.instances[0])
  expect(options.accountProvider.addresses).toEqual({
    addressesByChain: {
      mintlayer: { receiving: RECEIVING, change: CHANGE },
    },
  })
})

test('keeps the client across route changes and address re-reads', async () => {
  const setClient = jest.fn()
  const firstNavigate = jest.fn()
  const { rerender } = render({ setClient, navigate: firstNavigate })
  await waitFor(() => expect(setClient).toHaveBeenCalledTimes(2))

  const latestNavigate = jest.fn()
  rerender({
    mlAddresses: addressesOf(),
    networkType: 'testnet',
    navigate: latestNavigate,
    AccountProvider: FakeAccountProvider,
    setClient,
  })
  await act(async () => {})

  expect(Client.create).toHaveBeenCalledTimes(1)
  expect(setClient).toHaveBeenCalledTimes(2)
  optionsOf(0).accountProvider.navigate('/sign', { state: { tx: 1 } })
  expect(latestNavigate).toHaveBeenCalledWith('/sign', { state: { tx: 1 } })
  expect(firstNavigate).not.toHaveBeenCalled()
})

test('drops the old client and creates a new one when the addresses change', async () => {
  const setClient = jest.fn()
  const first = clientNamed('first')
  const second = clientNamed('second')
  Client.create.mockResolvedValueOnce(first).mockResolvedValueOnce(second)
  const { rerender } = render({ setClient })
  await waitFor(() => expect(setClient).toHaveBeenLastCalledWith(first))

  rerender({
    mlAddresses: addressesOf([...RECEIVING, 'tmt1receive2'], []),
    networkType: 'testnet',
    navigate: jest.fn(),
    AccountProvider: FakeAccountProvider,
    setClient,
  })

  await waitFor(() => expect(setClient).toHaveBeenLastCalledWith(second))
  expect(setClient.mock.calls).toStrictEqual([
    [null],
    [first],
    [null],
    [second],
  ])
  expect(optionsOf(1).accountProvider.addresses).toEqual({
    addressesByChain: {
      mintlayer: {
        receiving: [...RECEIVING, 'tmt1receive2'],
        change: [],
      },
    },
  })
})

test('drops a client that finishes after the network was switched', async () => {
  const setClient = jest.fn()
  const late = deferred()
  const testnetClient = clientNamed('testnet')
  const mainnetClient = clientNamed('mainnet')
  Client.create
    .mockReturnValueOnce(late.promise)
    .mockResolvedValueOnce(mainnetClient)
  const { rerender } = render({ setClient })

  rerender({
    mlAddresses: addressesOf(),
    networkType: 'mainnet',
    navigate: jest.fn(),
    AccountProvider: FakeAccountProvider,
    setClient,
  })
  await waitFor(() => expect(setClient).toHaveBeenCalledWith(mainnetClient))

  await act(async () => {
    late.resolve(testnetClient)
  })

  expect(setClient.mock.calls).toStrictEqual([[null], [null], [mainnetClient]])
  expect(testnetClient.connect).toHaveBeenCalled()
  expect(optionsOf(1).network).toBe('mainnet')
  expect(MintlayerApiProvider).toHaveBeenLastCalledWith(
    'https://mainnet.example',
    'https://mainnet.example/batch',
  )
})

test('lets go of the client when the wallet locks', async () => {
  const setClient = jest.fn()
  const client = clientNamed('unlocked')
  Client.create.mockResolvedValueOnce(client)
  const { rerender } = render({ setClient })
  await waitFor(() => expect(setClient).toHaveBeenLastCalledWith(client))

  rerender({
    mlAddresses: undefined,
    networkType: 'testnet',
    navigate: jest.fn(),
    AccountProvider: FakeAccountProvider,
    setClient,
  })

  expect(setClient).toHaveBeenLastCalledWith(null)
  expect(Client.create).toHaveBeenCalledTimes(1)
})

test('reports a client that could not be created', async () => {
  const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
  const setClient = jest.fn()
  const failure = new Error('Failed to fetch')
  Client.create.mockRejectedValueOnce(failure)
  render({ setClient })

  await waitFor(() =>
    expect(errorSpy).toHaveBeenCalledWith(
      'Failed to initialize Mintlayer Connect SDK:',
      failure,
    ),
  )
  expect(setClient.mock.calls).toStrictEqual([[null]])
  errorSpy.mockRestore()
})
