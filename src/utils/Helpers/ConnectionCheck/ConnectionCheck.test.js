import { RECHECK_MS, isOutage } from './ConnectionCheck'

const abort = () => Object.assign(new Error('aborted'), { name: 'AbortError' })

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.useRealTimers()
})

const settle = async (promise) => {
  await jest.advanceTimersByTimeAsync(RECHECK_MS)
  return promise
}

test('asks again a second later before it calls anything an outage', async () => {
  const probe = jest.fn().mockRejectedValue(new Error('Failed to fetch'))
  const outage = isOutage(probe, () => false)

  await jest.advanceTimersByTimeAsync(RECHECK_MS - 1)
  expect(probe).not.toHaveBeenCalled()

  expect(await settle(outage)).toBe(true)
  expect(probe).toHaveBeenCalledTimes(1)
})

test('calls a network that answers the second time no outage', async () => {
  const probe = jest.fn().mockResolvedValue('{"block_height":1}')

  expect(await settle(isOutage(probe, () => false))).toBe(false)
})

test('calls nothing an outage once the page is going away', async () => {
  const probe = jest.fn().mockRejectedValue(new Error('Failed to fetch'))

  expect(await settle(isOutage(probe, () => true))).toBe(false)
  expect(probe).not.toHaveBeenCalled()
})

test('calls nothing an outage when the page leaves during the second ask', async () => {
  let leaving = false
  const probe = jest.fn(() => {
    leaving = true
    return Promise.reject(new Error('Failed to fetch'))
  })

  expect(await settle(isOutage(probe, () => leaving))).toBe(false)
})

test('takes a cancelled second ask for no outage', async () => {
  const probe = jest.fn().mockRejectedValue(abort())

  expect(await settle(isOutage(probe, () => false))).toBe(false)
})

test('waits as long as it is told to', async () => {
  const probe = jest.fn().mockResolvedValue('{}')
  const outage = isOutage(probe, () => false, 50)

  await jest.advanceTimersByTimeAsync(50)
  expect(probe).toHaveBeenCalledTimes(1)
  expect(await outage).toBe(false)
})
