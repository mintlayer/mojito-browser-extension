import { useContext, useState } from 'react'
import { useNavigate } from 'react-router'

import { ChoiceSheet, SettingsRow } from '@ComposedComponents'
import { AccountContext, MintlayerContext, SettingsContext } from '@Contexts'
import { AppInfo } from '@Constants'

const CHOICES = [
  {
    id: AppInfo.NETWORK_TYPES.MAINNET,
    label: 'Mainnet',
    description: 'Real Mintlayer and Bitcoin',
  },
  {
    id: AppInfo.NETWORK_TYPES.TESTNET,
    label: 'Testnet',
    description: 'Test coins, worth nothing',
  },
]

const SettingsTestnet = () => {
  const { networkType, toggleNetworkType } = useContext(SettingsContext)
  const { logout } = useContext(AccountContext)
  const { setAllDataFetching } = useContext(MintlayerContext)
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const isMainnet = networkType === AppInfo.NETWORK_TYPES.MAINNET

  const switchNetwork = (target: string) => {
    setOpen(false)
    if (networkType === target) return
    setAllDataFetching(false)
    toggleNetworkType()
    logout()
    navigate('/')
  }

  return (
    <>
      <SettingsRow
        icon="globe"
        title="Network"
        value={isMainnet ? 'Mainnet' : 'Testnet'}
        onClick={() => setOpen(true)}
        dataTestId="settings-testnet"
      />
      <ChoiceSheet
        open={open}
        title="Network"
        subtitle="Switching signs you out of the wallet."
        choices={CHOICES}
        selected={networkType}
        onPick={switchNetwork}
        onClose={() => setOpen(false)}
      />
    </>
  )
}

export default SettingsTestnet
