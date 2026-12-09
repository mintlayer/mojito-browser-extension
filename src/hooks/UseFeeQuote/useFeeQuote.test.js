import { act, renderHook } from '@testing-library/react'

import useFeeQuote from './useFeeQuote'

const quoted = (decimal) => ({ JSONRepresentation: { fee: { decimal } } })

const render = (props) =>
  renderHook((hookProps) => useFeeQuote(hookProps), {
    initialProps: {
      enabled: true,
      request: 'a',
      quote: jest.fn().mockResolvedValue(quoted('0.2')),
      fallback: 'Fee calculation failed',
      ...props,
    },
  })

const settle = () =>
  act(async () => {
    jest.advanceTimersByTime(400)
  })

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

test('waits for the input to settle, then quotes the fee', async () => {
  const quote = jest.fn().mockResolvedValue(quoted('0.215'))
  const { result } = render({ quote })

  expect(result.current).toEqual({ fee: null, loading: true, error: '' })
  await act(async () => {
    jest.advanceTimersByTime(399)
  })
  expect(quote).not.toHaveBeenCalled()

  await settle()
  expect(quote).toHaveBeenCalledTimes(1)
  expect(result.current).toEqual({ fee: '0.215', loading: false, error: '' })
})

test('reads the fee off a quote of another shape', async () => {
  const quote = jest.fn().mockResolvedValue({ totalFeeCrypto: '0.00001' })
  const { result } = render({
    quote,
    feeOf: (btcQuote) => btcQuote.totalFeeCrypto,
  })

  await settle()
  expect(result.current).toEqual({ fee: '0.00001', loading: false, error: '' })
})

test('quotes nothing while it is not enabled', async () => {
  const quote = jest.fn()
  const { result } = render({ enabled: false, quote })

  await settle()
  expect(quote).not.toHaveBeenCalled()
  expect(result.current).toEqual({ fee: null, loading: false, error: '' })
})

test('quotes again for a new request, with the latest quote', async () => {
  const first = jest.fn().mockResolvedValue(quoted('0.2'))
  const { result, rerender } = render({ quote: first })
  await settle()

  const second = jest.fn().mockResolvedValue(quoted('0.3'))
  rerender({
    enabled: true,
    request: 'b',
    quote: second,
    fallback: 'Fee calculation failed',
  })
  expect(result.current).toEqual({ fee: null, loading: true, error: '' })

  await settle()
  expect(first).toHaveBeenCalledTimes(1)
  expect(second).toHaveBeenCalledTimes(1)
  expect(result.current.fee).toBe('0.3')
})

test('drops a quote overtaken by a newer request', async () => {
  let resolveFirst
  const first = jest.fn(
    () => new Promise((resolve) => (resolveFirst = resolve)),
  )
  const { result, rerender } = render({ quote: first })
  await settle()

  rerender({
    enabled: true,
    request: 'b',
    quote: jest.fn().mockResolvedValue(quoted('0.3')),
    fallback: 'Fee calculation failed',
  })
  await act(async () => {
    resolveFirst(quoted('9'))
  })
  expect(result.current.fee).toBeNull()

  await settle()
  expect(result.current.fee).toBe('0.3')
})

test('keeps the newer fee when an older quote answers last', async () => {
  let resolveFirst
  const first = jest.fn(
    () => new Promise((resolve) => (resolveFirst = resolve)),
  )
  const { result, rerender } = render({ quote: first })
  await settle()

  rerender({
    enabled: true,
    request: 'b',
    quote: jest.fn().mockResolvedValue(quoted('0.3')),
    fallback: 'Fee calculation failed',
  })
  await settle()
  expect(result.current).toEqual({ fee: '0.3', loading: false, error: '' })

  await act(async () => {
    resolveFirst(quoted('9'))
  })
  expect(result.current).toEqual({ fee: '0.3', loading: false, error: '' })
})

test('says why the fee could not be worked out', async () => {
  const failure = new Error(
    'Not enough coin UTXOs: required 1 atoms (outputs + fee), selected 0',
  )
  const { result } = render({ quote: jest.fn().mockRejectedValue(failure) })

  await settle()
  expect(result.current).toEqual({
    fee: null,
    loading: false,
    error: 'Insufficient balance',
  })
  expect(console.error).toHaveBeenCalledWith('Fee calculation failed:', failure)
})

test('falls back to its own words for a failure without any', async () => {
  const { result } = render({ quote: jest.fn().mockRejectedValue({}) })

  await settle()
  expect(result.current.error).toBe('Fee calculation failed')
})

test('drops a failure overtaken by a newer request', async () => {
  let rejectFirst
  const first = jest.fn(
    () => new Promise((_resolve, reject) => (rejectFirst = reject)),
  )
  const { result, rerender } = render({ quote: first })
  await settle()

  rerender({
    enabled: false,
    request: 'a',
    quote: first,
    fallback: 'Fee calculation failed',
  })
  await act(async () => {
    rejectFirst(new Error('late'))
  })

  expect(console.error).not.toHaveBeenCalled()
  expect(result.current).toEqual({ fee: null, loading: false, error: '' })
})

test('stops a pending quote when it unmounts', async () => {
  const quote = jest.fn()
  const { unmount } = render({ quote })

  unmount()
  await settle()
  expect(quote).not.toHaveBeenCalled()
})
