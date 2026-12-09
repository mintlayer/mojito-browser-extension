import { useContext, useState } from 'react'
import { Navigate, useLocation } from 'react-router'

import {
  AddressInput,
  FeeNotice,
  SecurityNote,
  StepScreen,
} from '@ComposedComponents'
import { PageWrapper } from '@BasicComponents'
import { useFeeQuote, useMlWalletInfo } from '@Hooks'
import { AccountContext, MintlayerContext, SettingsContext } from '@Contexts'
import { BuildError, ML, Pending, Send, Staking } from '@Helpers'

import styles from './CreateDelegation.module.css'

const DELEGATION_STEPS = 2
const NOT_A_POOL = 'This doesn’t look like a pool ID'

const CreateDelegationPage = () => {
  const { state } = useLocation()
  const { accountID } = useContext(AccountContext)
  const { client, fetchDelegations } = useContext(MintlayerContext)
  const { networkType } = useContext(SettingsContext)
  const wallet = useMlWalletInfo()
  const { utxos, unusedAddresses } = wallet
  const [poolId, setPoolId] = useState(state?.pool_id || '')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  const pool = poolId.trim()
  const validPool = pool !== '' && ML.isMlPoolIdValid(pool, networkType)
  const { ready, syncing } = Staking.readinessOf(wallet)

  const build = () =>
    client.buildTransaction({
      type: 'CreateDelegationId',
      params: { pool_id: pool, destination: unusedAddresses.receive },
      opts: { withUTXO: utxos },
    })

  const quote = useFeeQuote({
    enabled: ready && Boolean(client) && validPool,
    request: `${pool}:${unusedAddresses.receive}:${utxos.length}`,
    quote: build,
    fallback: BuildError.FEE_FAILED,
  })

  if (!accountID) {
    return (
      <Navigate
        to="/dashboard"
        replace
      />
    )
  }

  const poolMessage = pool !== '' && !validPool ? NOT_A_POOL : null
  const waitingNow = () =>
    Pending.delegationWaiting(Pending.readPending(accountID, networkType), pool)
  const waiting = waitingNow()
  const notice = waiting
    ? Pending.DELEGATION_WAITING
    : !ready && !syncing
      ? Staking.NOT_READY
      : quote.error || submitError
  const canReview =
    !waiting &&
    ready &&
    validPool &&
    quote.fee !== null &&
    !quote.loading &&
    !submitting

  const review = async () => {
    if (waitingNow()) {
      setSubmitError(Pending.DELEGATION_WAITING)
      return
    }
    setSubmitting(true)
    setSubmitError('')
    try {
      const result = await client.signTransaction(await build())
      if (result) await fetchDelegations()
    } catch (error) {
      setSubmitError(BuildError.messageOf(error, BuildError.FEE_FAILED))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PageWrapper className={styles.pageWrapper}>
      <StepScreen
        total={DELEGATION_STEPS}
        current={1}
        title="Delegate"
        subtitle="Pick the staking pool your ML will work with."
        actionLabel={submitting ? 'Preparing…' : 'Review'}
        actionDisabled={!canReview}
        onSubmit={review}
        dataTestId="delegation-step"
        beforeAction={
          <SecurityNote
            icon="info"
            text="Creating a delegation costs only the network fee. Add ML to it next to start earning."
          />
        }
      >
        <AddressInput
          id="delegation-pool"
          label="Pool ID"
          value={poolId}
          onChange={setPoolId}
          placeholder="Paste the pool ID"
          message={poolMessage}
          pasteTestId="delegation-paste"
          errorTestId="delegation-pool-error"
        />

        <FeeNotice
          fee={Send.feeText({ ...quote, symbol: 'ML' })}
          notice={notice}
          feeTestId="delegation-fee"
          noticeTestId="delegation-error"
        />
      </StepScreen>
    </PageWrapper>
  )
}

export default CreateDelegationPage
