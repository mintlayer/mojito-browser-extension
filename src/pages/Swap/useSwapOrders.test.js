import { act, renderHook } from '@testing-library/react'

import { Mintlayer } from '@APIs'

import useSwapOrders from './useSwapOrders'

jest.mock('@APIs', () => ({
  Mintlayer: { getOrdersListByPair: jest.fn() },
}))

const deferred = () => {
  let resolve
  let reject
  const promise = new Promise((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

const amount = (decimal) => ({ decimal, atoms: `${decimal}00000000000` })

const raw = (id, left = '1') => ({
  order_id: id,
  ask_currency: { type: 'Coin' },
  give_currency: { type: 'Token', token_id: 'tmltk1a' },
  initially_asked: amount('2'),
  initially_given: amount('4'),
  ask_balance: amount(left),
  give_balance: amount(left),
})

const idsOf = (current) => current.openOrders.map((view) => view.id)

const signalOf = (call) => Mintlayer.getOrdersListByPair.mock.calls[call][1]

const renderOrders = (pair) =>
  renderHook(({ current }) => useSwapOrders(current), {
    initialProps: { current: pair },
  })

beforeEach(() => {
  Mintlayer.getOrdersListByPair.mockReset()
})

test('asks for nothing without a pair', () => {
  const { result } = renderOrders(null)

  expect(Mintlayer.getOrdersListByPair).not.toHaveBeenCalled()
  expect(result.current).toMatchObject({
    openOrders: [],
    loading: false,
    failed: false,
  })
})

test('loads the orders of the pair', async () => {
  const call = deferred()
  Mintlayer.getOrdersListByPair.mockReturnValue(call.promise)
  const { result } = renderOrders('TML_tmltk1a')

  expect(Mintlayer.getOrdersListByPair).toHaveBeenCalledWith(
    'TML_tmltk1a',
    expect.any(AbortSignal),
  )
  expect(result.current).toMatchObject({
    openOrders: [],
    loading: true,
    failed: false,
  })

  await act(async () => call.resolve([raw('o1'), raw('done', '0')]))
  expect(idsOf(result.current)).toEqual(['o1'])
  expect(result.current.openOrders[0].order.order_id).toBe('o1')
  expect(result.current).toMatchObject({ loading: false, failed: false })
})

test('says when the orders did not load and tries again', async () => {
  Mintlayer.getOrdersListByPair.mockRejectedValueOnce(new Error('down'))
  const { result } = renderOrders('TML_tmltk1a')

  await act(async () => {})
  expect(result.current).toMatchObject({
    openOrders: [],
    loading: false,
    failed: true,
  })

  const again = deferred()
  Mintlayer.getOrdersListByPair.mockReturnValue(again.promise)
  act(() => result.current.retry())
  expect(Mintlayer.getOrdersListByPair).toHaveBeenCalledTimes(2)
  expect(result.current).toMatchObject({ loading: true, failed: false })

  await act(async () => again.resolve([raw('o2')]))
  expect(idsOf(result.current)).toEqual(['o2'])
  expect(result.current).toMatchObject({ loading: false, failed: false })
})

test('ignores the answer for a pair it moved away from', async () => {
  const first = deferred()
  const second = deferred()
  Mintlayer.getOrdersListByPair
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise)
  const { result, rerender } = renderOrders('TML_tmltk1a')

  rerender({ current: 'TML_tmltk1b' })
  expect(signalOf(0).aborted).toBe(true)
  expect(signalOf(1).aborted).toBe(false)
  await act(async () => first.resolve([raw('old')]))
  expect(result.current).toMatchObject({ openOrders: [], loading: true })

  await act(async () => second.resolve([raw('new')]))
  expect(idsOf(result.current)).toEqual(['new'])
})

test('ignores a failure for a pair it moved away from', async () => {
  const first = deferred()
  Mintlayer.getOrdersListByPair
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce([raw('new')])
  const { result, rerender } = renderOrders('TML_tmltk1a')

  rerender({ current: 'TML_tmltk1b' })
  await act(async () => {})
  await act(async () => first.reject(new Error('late')))

  expect(idsOf(result.current)).toEqual(['new'])
  expect(result.current.failed).toBe(false)
})

test('shows no orders while a new pair loads', async () => {
  Mintlayer.getOrdersListByPair
    .mockResolvedValueOnce([raw('a')])
    .mockReturnValueOnce(new Promise(() => {}))
  const { result, rerender } = renderOrders('TML_tmltk1a')
  await act(async () => {})
  expect(idsOf(result.current)).toEqual(['a'])

  rerender({ current: 'TML_tmltk1b' })
  expect(result.current).toMatchObject({ openOrders: [], loading: true })
})

test('says the orders did not load when one of them cannot be read', async () => {
  Mintlayer.getOrdersListByPair.mockResolvedValue([
    raw('o1'),
    { order_id: 'broken' },
  ])
  const { result } = renderOrders('TML_tmltk1a')

  await act(async () => {})
  expect(result.current).toMatchObject({
    openOrders: [],
    loading: false,
    failed: true,
  })
})

test('stops loading the pages of a pair it leaves', () => {
  Mintlayer.getOrdersListByPair.mockReturnValue(new Promise(() => {}))
  const { unmount } = renderOrders('TML_tmltk1a')

  expect(signalOf(0).aborted).toBe(false)
  unmount()
  expect(signalOf(0).aborted).toBe(true)
})
