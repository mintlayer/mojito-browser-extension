import { useEffect, useState, useContext } from 'react'
import { validate } from 'wallet-address-validator'

import { Input } from '@BasicComponents'
import { AppInfo } from '@Constants'
import { ML } from '@Helpers'
import { useDepsChanged } from '@Hooks'

import styles from './AddressField.module.css'

import { SettingsContext } from '@Contexts'

const AddressField = ({
  addressChanged,
  errorMessage,
  setAddressValidity,
  preEnterAddress,
  transactionMode,
  walletType,
}) => {
  const { networkType } = useContext(SettingsContext)
  const [value, setValue] = useState(preEnterAddress)

  let placeholder = ''
  let addressErrorMessage = ''
  let label = 'Recipient address'
  let networkLabel = ''
  let validity = () => false

  if (walletType.chain === 'bitcoin') {
    networkLabel = 'Bitcoin network'
    placeholder = 'bc1q...  or  tb1q...'
    addressErrorMessage = 'This is not a valid BTC address.'
    validity = (val) => validate(val, 'btc', networkType)
  }

  if (walletType.chain === 'mintlayer') {
    networkLabel = 'Mintlayer network'
    placeholder =
      networkType === AppInfo.NETWORK_TYPES.MAINNET ? 'mtc1...' : 'tmt1...'
    addressErrorMessage = 'This is not a valid ML address.'
    validity = (val) => ML.isMlAddressValid(val, networkType)

    if (transactionMode === AppInfo.ML_TRANSACTION_MODES.DELEGATION) {
      placeholder =
        networkType === AppInfo.NETWORK_TYPES.MAINNET
          ? 'mpool1...'
          : 'tpool1...'
      addressErrorMessage = 'This is not a valid ML pool id.'
      label = 'Pool id'
      validity = (val) => ML.isMlPoolIdValid(val, networkType)
    }

    if (
      transactionMode === AppInfo.ML_TRANSACTION_MODES.STAKING ||
      transactionMode === AppInfo.ML_TRANSACTION_MODES.WITHDRAW
    ) {
      placeholder =
        networkType === AppInfo.NETWORK_TYPES.MAINNET
          ? 'mdelg1...'
          : 'tdelg1...'
      addressErrorMessage = 'This is not a valid ML delegation id.'
      label = 'Deleg id'
      validity = (val) => ML.isMlDelegationIdValid(val, networkType)
    }
  }

  const [message, setMessage] = useState(errorMessage)
  const [isValid, setIsValid] = useState(true)

  const applyAddress = (address) => {
    setValue(address)
    const isValueValid = validity(address)
    setIsValid(isValueValid)
    setMessage(isValueValid ? undefined : addressErrorMessage)
    return isValueValid
  }

  const changeHandle = (ev) => {
    const isValueValid = applyAddress(ev.target.value)
    setAddressValidity(isValueValid)
    addressChanged && addressChanged(ev)
  }

  const preEnterAddressChanged = useDepsChanged([preEnterAddress], {
    onMount: true,
  })
  if (preEnterAddressChanged && preEnterAddress) applyAddress(preEnterAddress)

  const errorMessageChanged = useDepsChanged([errorMessage], { onMount: true })
  if (errorMessageChanged) setMessage(errorMessage)

  useEffect(() => {
    if (!preEnterAddress) return
    setAddressValidity(validity(preEnterAddress))
    addressChanged && addressChanged({ target: { value: preEnterAddress } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preEnterAddress])

  return (
    <div className={styles.field}>
      <label
        className={styles.label}
        htmlFor="address"
      >
        {label}
        {networkLabel && (
          <>
            {' '}
            <span className={styles.separator}>&middot;</span>{' '}
            <span className={styles.networkLabel}>{networkLabel}</span>
          </>
        )}
      </label>
      <Input
        id="address"
        placeholder={placeholder}
        onChangeHandle={changeHandle}
        validity={isValid}
        value={value}
        disabled={
          walletType.name === 'Mintlayer' &&
          transactionMode === AppInfo.ML_TRANSACTION_MODES.WITHDRAW
        }
      />
      {message && <p className={styles.errorMessage}>{message}</p>}
    </div>
  )
}

export default AddressField
