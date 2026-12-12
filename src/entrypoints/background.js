import { defineBackground } from 'wxt/utils/define-background'
import { initBackground } from '../background/main'

/* global __BABBAGE_OPERATOR_BUILD__ */
export default defineBackground(() => {
  if (__BABBAGE_OPERATOR_BUILD__) {
    initBackground({
      delegationEnabled: { testnet: true, mainnet: false },
      delegationOriginAllowed: (origin) =>
        origin === 'https://babbage.explorer.mintlayer.org',
    })
    return
  }
  initBackground()
})
