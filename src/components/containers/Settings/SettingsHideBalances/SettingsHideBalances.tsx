import { Switch } from '@BasicComponents'
import { SettingsRow } from '@ComposedComponents'
import { useHiddenBalances } from '@Hooks'

const SettingsHideBalances = () => {
  const { hidden, setHidden } = useHiddenBalances()

  return (
    <SettingsRow
      icon="eye_off"
      title="Hide balances"
      dataTestId="settings-hide-balances"
      trailing={
        <Switch
          label="Hide balances"
          checked={hidden}
          onChange={setHidden}
        />
      }
    />
  )
}

export default SettingsHideBalances
