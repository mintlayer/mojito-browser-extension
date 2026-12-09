import { isAbortError } from '../AbortError/AbortError'

const RECHECK_MS = 1000

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const isOutage = async (probe, isLeaving, recheckMs = RECHECK_MS) => {
  await pause(recheckMs)
  if (isLeaving()) return false
  try {
    await probe()
    return false
  } catch (error) {
    return !isAbortError(error) && !isLeaving()
  }
}

export { RECHECK_MS, isOutage }
