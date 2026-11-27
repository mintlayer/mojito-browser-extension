import { useState } from 'react'

import { Switch } from '@BasicComponents'
import { SettingsRow } from '@ComposedComponents'
import { LocalStorageService } from '@Storage'
import { AppInfo } from '@Constants'

const { HIDE_BALANCES_KEY } = AppInfo

const SettingsHideBalances = () => {
  const [hidden, setHidden] = useState<boolean>(
    () => !!LocalStorageService.getItem(HIDE_BALANCES_KEY),
  )

  const change = (next: boolean) => {
    LocalStorageService.setItem(HIDE_BALANCES_KEY, next)
    setHidden(next)
  }

  return (
    <SettingsRow
      icon="eye_off"
      title="Hide balances"
      dataTestId="settings-hide-balances"
      trailing={
        <Switch
          label="Hide balances"
          checked={hidden}
          onChange={change}
        />
      }
    />
  )
}

export default SettingsHideBalances
