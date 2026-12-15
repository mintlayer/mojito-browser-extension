import { ML as MLCrypto } from '@Cryptos'

export const maturityOf = (height, networkType) => {
  if (!height) return null
  try {
    return Number(MLCrypto.getStakingMaturity(height, networkType))
  } catch {
    return null
  }
}
