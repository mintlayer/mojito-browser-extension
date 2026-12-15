import { renderHook } from '@testing-library/react'

import { MintlayerContext } from '@Contexts'
import { Mintlayer } from '@APIs'

import useFillOrder from './useFillOrder'

jest.mock('@APIs', () => ({
  Mintlayer: { getOrderById: jest.fn(), getTokenById: jest.fn() },
}))

const ORDER_ID = 'tordr1order'
const TOKEN_ID = 'tmltk1token'
const DESTINATION = 'tmt1qdestination'
const COIN = { outpoint: { source_id: 'aa', index: 0 } }
const ORDER = {
  ask_currency: { type: 'Coin' },
  give_currency: { type: 'Token', token_id: TOKEN_ID },
}
const TOKEN = { token_id: TOKEN_ID, number_of_decimals: 2 }
const built = { JSONRepresentation: {} }

const clientWith = () => ({
  buildTransaction: jest.fn().mockResolvedValue(built),
  signTransaction: jest.fn().mockResolvedValue('signed'),
})

const fillWith = ({ client, utxos }) =>
  renderHook(() => useFillOrder(), {
    wrapper: ({ children }) => (
      <MintlayerContext.Provider value={{ client, utxos }}>
        {children}
      </MintlayerContext.Provider>
    ),
  }).result.current

beforeEach(() => {
  jest.clearAllMocks()
  Mintlayer.getOrderById.mockResolvedValue(JSON.stringify(ORDER))
  Mintlayer.getTokenById.mockResolvedValue(TOKEN)
})

test('fills an order from the wallet’s own coins and hands it to signing', async () => {
  const client = clientWith()
  const fillOrder = fillWith({ client, utxos: [COIN] })

  await expect(
    fillOrder({ order_id: ORDER_ID, amount: 5, destination: DESTINATION }),
  ).resolves.toBe('signed')

  expect(Mintlayer.getTokenById).toHaveBeenCalledTimes(1)
  expect(Mintlayer.getTokenById).toHaveBeenCalledWith(TOKEN_ID)
  expect(client.buildTransaction).toHaveBeenCalledWith({
    type: 'FillOrder',
    params: {
      order_id: ORDER_ID,
      amount: 5,
      destination: DESTINATION,
      order_details: ORDER,
      ask_token_details: null,
      give_token_details: TOKEN,
    },
    opts: { withUTXO: [COIN] },
  })
  expect(client.signTransaction).toHaveBeenCalledWith(built)
})

test('looks up the token the order asks for', async () => {
  const order = {
    ask_currency: { type: 'Token', token_id: TOKEN_ID },
    give_currency: { type: 'Coin' },
  }
  Mintlayer.getOrderById.mockResolvedValue(JSON.stringify(order))
  const client = clientWith()

  await fillWith({ client, utxos: [COIN] })({
    order_id: ORDER_ID,
    amount: 5,
    destination: DESTINATION,
  })

  expect(client.buildTransaction).toHaveBeenCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({
        ask_token_details: TOKEN,
        give_token_details: null,
      }),
    }),
  )
})

test('never lets the SDK pick coins a transaction on its way already spends', async () => {
  const client = clientWith()

  await fillWith({ client, utxos: [] })({
    order_id: ORDER_ID,
    amount: 5,
    destination: DESTINATION,
  })

  expect(client.buildTransaction).toHaveBeenCalledWith(
    expect.objectContaining({ opts: { withUTXO: [] } }),
  )
})

test('says which order could not be fetched', async () => {
  Mintlayer.getOrderById.mockRejectedValue(new Error('offline'))
  const client = clientWith()

  await expect(
    fillWith({ client, utxos: [COIN] })({ order_id: ORDER_ID }),
  ).rejects.toThrow(`Could not fetch order ${ORDER_ID}: offline`)
  expect(client.buildTransaction).not.toHaveBeenCalled()
})

test('refuses order details it cannot read', async () => {
  Mintlayer.getOrderById.mockResolvedValue('not json')
  const client = clientWith()

  await expect(
    fillWith({ client, utxos: [COIN] })({ order_id: ORDER_ID }),
  ).rejects.toThrow(`Malformed order details received for ${ORDER_ID}`)
  expect(client.buildTransaction).not.toHaveBeenCalled()
})
