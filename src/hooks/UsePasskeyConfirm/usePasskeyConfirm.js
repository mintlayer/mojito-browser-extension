import { useState } from 'react'

import useHasPasskey from '../UseHasPasskey/useHasPasskey'

const PASSKEY_FAILED = 'Passkey unlock failed — use your password instead.'

const usePasskeyConfirm = (accountID) => {
  const hasPasskey = useHasPasskey(accountID)
  const [passwordFor, setPasswordFor] = useState(null)

  return {
    passkeyMode: hasPasskey && passwordFor !== accountID,
    toPassword: () => setPasswordFor(accountID),
    toPasskey: () => setPasswordFor(null),
  }
}

export { PASSKEY_FAILED }
export default usePasskeyConfirm
