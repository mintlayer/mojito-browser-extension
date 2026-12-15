import { useEffect } from 'react'

import { refreshSiteSession } from '@Browser'
import { DappSession } from '@Helpers'

const useSiteSessionRefresh = ({ account, network, ml, nextChange }) => {
  useEffect(() => {
    if (!account || !nextChange) return
    if (!ml?.mlReceivingAddresses?.length) return
    refreshSiteSession({
      account,
      network,
      mintlayer: DappSession.mintlayerOf(ml, nextChange),
    })
  }, [account, network, ml, nextChange])
}

export default useSiteSessionRefresh
