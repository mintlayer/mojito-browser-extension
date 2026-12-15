import { useContext, useState } from 'react'
import { useLocation } from 'react-router'

import { Button, Input, PageWrapper, TextLink } from '@BasicComponents'
import { BeSheet, SecurityNote, SiteHead } from '@ComposedComponents'
import { AccountContext, SettingsContext } from '@Contexts'
import { Account } from '@Entities'
import { DappSession, Secret } from '@Helpers'
import { sendPopupResponse } from '@Browser'

import styles from './RequestSecretHash.module.css'

const KEEP_FAILED =
  'Could not keep the secret. Check your password and try again.'

const wrongNetwork = (granted, current) => ({
  code: 'WRONG_NETWORK',
  message: granted
    ? `Wrong network: this site was connected on '${granted}' but the wallet is now on '${current}'. Switch the wallet network or reconnect the site.`
    : 'This site was connected before the wallet recorded its network. Reconnect the site and approve again.',
})

const RequestSecretHashPage = () => {
  const { state } = useLocation()
  const { accountID } = useContext(AccountContext)
  const { networkType } = useContext(SettingsContext)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [making, setMaking] = useState(false)

  const request = state?.request
  const origin = typeof request?.origin === 'string' ? request.origin : null
  const answer = (method, outcome) =>
    sendPopupResponse({
      method,
      requestId: request?.requestId,
      origin,
      ...outcome,
    })

  const closeSheet = () => {
    setPassword('')
    setError('')
    setSheetOpen(false)
  }

  const reject = () => {
    setPassword('')
    answer('requestSecretHash_reject', { error: 'Secret request rejected' })
  }

  const makeSecret = async () => {
    if (request?.network !== networkType) {
      answer('requestSecretHash_reject', {
        error: wrongNetwork(request?.network, networkType),
      })
      return
    }
    setMaking(true)
    setError('')
    try {
      const { secretHex, secretHashHex } = Secret.generateSecretObject()
      await Account.saveProvidedHtlsSecret({
        accountId: accountID,
        password,
        data: { secret: secretHex, hash: secretHashHex, txHash: null },
      })
      setPassword('')
      answer('requestSecretHash_approve', {
        result: { hex: secretHashHex, string: null },
      })
    } catch {
      setError(KEEP_FAILED)
    } finally {
      setMaking(false)
    }
  }

  return (
    <PageWrapper className={styles.pageWrapper}>
      <div className={styles.page}>
        <div className={styles.content}>
          <SiteHead site={origin ? DappSession.siteOf(origin) : null} />
          <p className={styles.lead}>asks for a secret for a swap.</p>
          <SecurityNote
            icon="info"
            text="Mojito makes the secret and keeps it. The site gets only its hash, to lock the swap with, and Mojito uses the secret when you take what the swap holds."
          />
        </div>

        <div className={styles.footer}>
          <Button
            onClickHandle={() => setSheetOpen(true)}
            extraStyleClasses={[styles.action]}
            disabled={!request}
            dataTestId="secret-confirm"
          >
            Make secret
          </Button>
          <TextLink
            label="Reject"
            onClick={reject}
            dataTestId="secret-decline"
          />
        </div>
      </div>

      <BeSheet
        open={sheetOpen}
        onClose={making ? () => {} : closeSheet}
        title="Confirm with your password"
      >
        <div className={styles.sheet}>
          <Input
            password
            value={password}
            onChangeHandle={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
            validity={error ? 'invalid' : null}
            focus
          />
          {error && (
            <p
              className={styles.error}
              role="alert"
              data-testid="secret-error"
            >
              {error}
            </p>
          )}
          <div className={styles.sheetButtons}>
            <Button
              onClickHandle={closeSheet}
              extraStyleClasses={[styles.action]}
              disabled={making}
              alternate
            >
              Cancel
            </Button>
            <Button
              onClickHandle={makeSecret}
              extraStyleClasses={[styles.action]}
              disabled={making || !password}
              dataTestId="secret-send"
            >
              {making ? 'Making…' : 'Confirm'}
            </Button>
          </div>
        </div>
      </BeSheet>
    </PageWrapper>
  )
}

export default RequestSecretHashPage
