import { useContext } from 'react'
import { useNavigate } from 'react-router'

import { SettingsRow } from '@ComposedComponents'
import { AccountContext, MintlayerContext } from '@Contexts'

const SettingsLock = () => {
  const { logout } = useContext(AccountContext)
  const { setAllDataFetching } = useContext(MintlayerContext)
  const navigate = useNavigate()

  const lockHandler = () => {
    setAllDataFetching(false)
    logout()
    navigate('/')
  }

  return (
    <SettingsRow
      icon="lock"
      title="Lock now"
      onClick={lockHandler}
      dataTestId="settings-lock"
    />
  )
}

export default SettingsLock
