import * as AppInfo from '../../Constants/AppInfo/AppInfoCore'
import Decimal from 'decimal.js'
import { getDecimalNumber, getNumber } from './Number'

const BTCValue = (value) => {
  const num = getNumber(value)
  if (!Number.isFinite(num)) return ''
  // toFixed on Decimal: float toString emits exponent notation ("1e-8")
  // for tiny values, which the decimal slicing below cannot handle.
  return new Decimal(num)
    .toFixed(8)
    .replace(/0+$/, '')
    .replace(/\.$/, '')
    .replace('.', AppInfo.decimalSeparator)
}

const fiatValue = (value) =>
  getDecimalNumber(value).replace('.', AppInfo.decimalSeparator)

export { BTCValue, fiatValue }
