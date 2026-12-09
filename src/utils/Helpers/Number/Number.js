import * as AppInfo from '../../Constants/AppInfo/AppInfoCore'
const floatStringToNumber = (value = '') => {
  const parsedValue = value
    .toString()
    .replaceAll(AppInfo.thousandsSeparator, '')
    .replace(AppInfo.decimalSeparator, '.')
  return parseFloat(parsedValue)
}

const getNumber = (value) =>
  typeof value === 'number' ? value : floatStringToNumber(value)

const getDecimalNumber = (value) => {
  const num = getNumber(value)
  if (num >= 0.01) return num.toFixed(2)
  if (num === 0) return '0.00'
  const significantDigits = 2
  return num.toPrecision(significantDigits)
}

export { floatStringToNumber, getNumber, getDecimalNumber }
