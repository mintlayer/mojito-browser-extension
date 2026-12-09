import { useContext, useState } from 'react'
import { Navigate, useParams } from 'react-router'

import {
  AmountEntry,
  DelegationPill,
  SecurityNote,
  StepScreen,
} from '@ComposedComponents'
import { PageWrapper } from '@BasicComponents'
import { useFeeQuote, useMlWalletInfo } from '@Hooks'
import { AccountContext, MintlayerContext, SettingsContext } from '@Contexts'
import { AppInfo } from '@Constants'
import {
  BuildError,
  DelegationWithdrawBalance,
  Pending,
  Portfolio,
  Send,
  Staking,
} from '@Helpers'
import { Mintlayer } from '@APIs'

import { maturityOf } from '../StakePage/stakingMaturity'
import styles from './DelegationWithdraw.module.css'

const WITHDRAW_STEPS = 2

const DelegationWithdrawPage = () => {
  const { delegationId } = useParams()
  const { accountID } = useContext(AccountContext)
  const { client, mlDelegationList, currentHeight } =
    useContext(MintlayerContext)
  const { networkType } = useContext(SettingsContext)
  const wallet = useMlWalletInfo()
  const { utxos } = wallet
  const [entered, setEntered] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  const delegation = mlDelegationList?.find(
    (one) => one.delegation_id === delegationId,
  )
  const delegated = delegation?.balance?.decimal || 0
  const { ready, syncing } = Staking.readinessOf(wallet)

  const build = async () => {
    const [delegation_details] = await Mintlayer.getDelegationDetails([
      delegationId,
    ])
    const transaction = await client.buildTransaction({
      type: 'DelegationWithdraw',
      params: {
        delegation_id: delegationId,
        amount: Number(entered),
        delegation_details,
      },
      opts: { withUTXO: utxos },
    })
    return DelegationWithdrawBalance.enforceTransactionBalance(transaction, {
      networkType,
    }).transaction
  }

  const quote = useFeeQuote({
    enabled: ready && Boolean(client) && Number(entered) > 0,
    request: `${delegationId}:${entered}:${utxos.length}`,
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

  const check = Staking.checkWithdrawal({
    amount: entered,
    balance: delegated,
  })
  const waitingNow = () =>
    Pending.withdrawalWaiting(
      Pending.readPending(accountID, networkType),
      delegationId,
    )
  const waiting = waitingNow()
  const notice = waiting
    ? Pending.WITHDRAWAL_WAITING
    : !ready && !syncing
      ? Staking.NOT_READY
      : check.message || quote.error || submitError
  const canReview =
    !waiting &&
    ready &&
    check.valid &&
    quote.fee !== null &&
    !quote.loading &&
    !submitting

  const review = async () => {
    if (waitingNow()) {
      setSubmitError(Pending.WITHDRAWAL_WAITING)
      return
    }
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
        total={WITHDRAW_STEPS}
        current={1}
        title="Withdraw"
        actionLabel={submitting ? 'Preparing…' : 'Review'}
        actionDisabled={!canReview}
        onSubmit={review}
        dataTestId="withdraw-step"
        beforeAction={
          <SecurityNote
            icon="info"
            text={Staking.withdrawalLock(
              maturityOf(currentHeight, networkType),
            )}
          />
        }
      >
        <DelegationPill
          poolId={delegation?.pool_id}
          delegationId={delegationId}
          dataTestId="withdraw-source"
        />

        <AmountEntry
          value={entered}
          unit="ML"
          decimals={AppInfo.ML_DECIMALS}
          onChange={setEntered}
          testIdPrefix="withdraw"
          available={Portfolio.formatQuantity(delegated, 4, 'ML')}
          onMax={() =>
            setEntered(
              Send.maxAmount({
                balance: delegated,
                fee: 0,
                decimals: AppInfo.ML_DECIMALS,
                feeIncluded: false,
              }),
            )
          }
          fee={Send.feeText({
            ...quote,
            symbol: 'ML',
            suffix: ', taken from the amount',
          })}
          notice={notice}
        />
      </StepScreen>
    </PageWrapper>
  )
}

export default DelegationWithdrawPage
