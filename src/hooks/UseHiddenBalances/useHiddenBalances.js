import { useState } from 'react'

import { LocalStorageService } from '@Storage'
import { AppInfo } from '@Constants'

const useHiddenBalances = () => {
  const [hidden, setHiddenState] = useState(
    () => !!LocalStorageService.getItem(AppInfo.HIDE_BALANCES_KEY),
  )
  const setHidden = (next) => {
    LocalStorageService.setItem(AppInfo.HIDE_BALANCES_KEY, next)
    setHiddenState(next)
  }
  return { hidden, setHidden }
}

export default useHiddenBalances
