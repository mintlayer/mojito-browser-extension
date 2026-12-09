import { useContext, useState } from 'react'
import { Navigate, useParams } from 'react-router'

import { AmountEntry, DelegationPill, StepScreen } from '@ComposedComponents'
import { PageWrapper } from '@BasicComponents'
import { useFeeQuote, useMlWalletInfo } from '@Hooks'
import { AccountContext, MintlayerContext } from '@Contexts'
import { AppInfo } from '@Constants'
import { BuildError, Portfolio, Send, Staking } from '@Helpers'

import styles from './DelegationStake.module.css'

const STAKE_STEPS = 2

const DelegationStakePage = () => {
  const { delegationId } = useParams()
  const { accountID } = useContext(AccountContext)
  const { client, mlDelegationList } = useContext(MintlayerContext)
  const wallet = useMlWalletInfo()
  const { balance, utxos } = wallet
  const [entered, setEntered] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  const { ready, syncing } = Staking.readinessOf(wallet)

  const build = () =>
    client.buildTransaction({
      type: 'DelegateStaking',
      params: { delegation_id: delegationId, amount: Number(entered) },
      opts: { withUTXO: utxos },
    })

  const quote = useFeeQuote({
    enabled: ready && Boolean(client) && Number(entered) > 0,
    request: `${delegationId}:${entered}:${utxos.length}`,
    quote: build,
    fallback: BuildError.FEE_FAILED,
  })
  const reserve = useFeeQuote({
    enabled: ready && Boolean(client),
    request: `${delegationId}:${utxos.length}`,
    quote: () =>
      client.buildTransaction({
        type: 'DelegateStaking',
        params: { delegation_id: delegationId, amount: Send.SMALLEST_ML },
        opts: { withUTXO: utxos, forceSpendUtxo: Send.coinUtxosOf(utxos) },
      }),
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

  const check = Send.checkAmount({
    amount: entered,
    balance,
    fee: quote.fee ?? 0,
    feeBalance: balance,
    symbol: 'ML',
    feeSymbol: 'ML',
    feeFromBalance: true,
  })
  const notice =
    !ready && !syncing
      ? Staking.NOT_READY
      : check.message || quote.error || submitError
  const canReview =
    ready && check.valid && quote.fee !== null && !quote.loading && !submitting

  const review = async () => {
    setSubmitting(true)
    setSubmitError('')
    try {
      await client.signTransaction(await build())
    } catch (error) {
      setSubmitError(BuildError.messageOf(error, BuildError.FEE_FAILED))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PageWrapper className={styles.pageWrapper}>
      <StepScreen
        total={STAKE_STEPS}
        current={1}
        title="Delegate"
        actionLabel={submitting ? 'Preparing…' : 'Review'}
        actionDisabled={!canReview}
        onSubmit={review}
        dataTestId="stake-step"
      >
        <DelegationPill
          poolId={
            mlDelegationList?.find(
              (delegation) => delegation.delegation_id === delegationId,
            )?.pool_id
          }
          delegationId={delegationId}
          dataTestId="stake-target"
        />

        <AmountEntry
          value={entered}
          unit="ML"
          decimals={AppInfo.ML_DECIMALS}
          onChange={setEntered}
          testIdPrefix="stake"
          available={Portfolio.formatQuantity(balance, 4, 'ML')}
          onMax={() =>
            setEntered(
              Send.maxAmount({
                balance,
                fee: reserve.fee,
                decimals: AppInfo.ML_DECIMALS,
                feeIncluded: true,
              }),
            )
          }
          maxDisabled={reserve.fee === null}
          fee={Send.feeText({ ...quote, symbol: 'ML' })}
          notice={notice}
        />
      </StepScreen>
    </PageWrapper>
  )
}

export default DelegationStakePage
