import { useContext, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { AccountContext } from '@Contexts'
import { Account } from '@Entities'
import { ML } from '@Cryptos'
import { Browser } from '@Browser'
import { formatMlAtoms } from '../services/WalletDelegation/intent'
import { signDelegationPlan } from '../services/WalletDelegation/atomicSigner'

const { runtime, windows } = Browser

const approvalMessage = (requestId, action, data = {}) =>
  new Promise((resolve, reject) => {
    if (!runtime || !windows)
      return reject(new Error('Wallet approval unavailable'))
    windows.getCurrent((win) => {
      if (runtime.lastError || typeof win?.id !== 'number')
        return reject(new Error('Wallet approval unavailable'))
      runtime.sendMessage(
        { action, requestId, windowId: win.id, ...data },
        (response) => {
          if (runtime.lastError || response?.error)
            return reject(new Error('Wallet approval unavailable'))
          resolve(response?.result)
        },
      )
    })
  })

export function WalletDelegationApproval() {
  const { state } = useLocation()
  const navigate = useNavigate()
  const { addresses, accountID, getDelegationSession } =
    useContext(AccountContext)
  const requestId = state?.request?.requestId
  const [reviewData, setReview] = useState(null)
  const [result, setResult] = useState(null)
  const [password, setPassword] = useState('')
  const [working, setWorking] = useState(false)
  const [error, setError] = useState(null)
  const approval = useRef(null)
  const signing = useRef(false)

  useEffect(() => {
    if (!requestId || !getDelegationSession?.() || !addresses?.mlAddresses)
      return
    // The same extension page may re-render or replay its React effect.
    // Reuse its one private review request, not a second worker operation.
    if (approval.current?.requestId !== requestId)
      approval.current = {
        requestId,
        job: approvalMessage(requestId, 'walletDelegationReview', {
          session: getDelegationSession(),
          walletAddresses: {
            receiving: addresses.mlAddresses.mlReceivingAddresses,
            change: addresses.mlAddresses.mlChangeAddresses,
          },
        }),
      }
    let current = true
    approval.current.job.then(
      (response) => {
        if (!current) return
        if (response?.review) setReview(response)
        else setResult(response ?? { status: 'unknown' })
      },
      () => {
        if (current) setResult({ status: 'unknown' })
      },
    )
    return () => {
      current = false
    }
  }, [requestId, addresses, getDelegationSession])

  const approve = async (event) => {
    event.preventDefault()
    if (signing.current || !password || !reviewData || result) return
    signing.current = true
    setWorking(true)
    setError(null)
    const { review } = reviewData
    const network = review.intent.network.kind
    const reference = { txid: review.txid, approvalId: review.approvalId }
    const keys = Object.create(null)
    let privateRoot, derived, signedHex
    try {
      privateRoot = await Account.unlockDelegationRoot(
        accountID,
        password,
        network,
      )
      const authorization = await approvalMessage(
        requestId,
        'walletDelegationAuthorizeSigning',
        {
          session: getDelegationSession?.(),
          reference,
        },
      )
      const plan = authorization?.plan
      if (!plan) {
        setResult(authorization ?? { status: 'unknown' })
        setWorking(false)
        return
      }
      const count = Math.max(
        addresses.mlAddresses.mlReceivingAddresses.length,
        addresses.mlAddresses.mlChangeAddresses.length,
      )
      derived = ML.getWalletPrivKeysList(privateRoot, network, count)
      const canSign = (address) =>
        Object.hasOwn(derived.mlReceivingPrivKeys, address) ||
        Object.hasOwn(derived.mlChangePrivKeys, address)
      if (
        !Object.hasOwn(derived.mlChangePrivKeys, plan.change) ||
        (review.mode === 'stake_existing'
          ? !canSign(plan.owner)
          : !Object.hasOwn(derived.mlReceivingPrivKeys, plan.owner))
      ) {
        throw new Error('Could not verify wallet-controlled destinations')
      }
      for (const address of plan.fundingDestinations) {
        if (!canSign(address)) throw new Error('Could not verify funding key')
        keys[address] =
          derived.mlReceivingPrivKeys[address] ??
          derived.mlChangePrivKeys[address]
      }
      signedHex = signDelegationPlan(plan, keys)
    } catch {
      setError('Could not unlock the wallet for this approval.')
      setWorking(false)
      signing.current = false
      return
    } finally {
      setPassword('')
      privateRoot?.fill?.(0)
      if (derived)
        for (const item of [
          ...Object.values(derived.mlReceivingPrivKeys),
          ...Object.values(derived.mlChangePrivKeys),
        ])
          item.fill(0)
    }
    try {
      const response = await approvalMessage(
        requestId,
        'walletDelegationApprove',
        {
          session: getDelegationSession?.(),
          reference,
          signedHex,
        },
      )
      setResult(response ?? { status: 'unknown' })
    } catch {
      setResult({ status: 'unknown' })
    } finally {
      signedHex = undefined
      setWorking(false)
    }
  }

  const cancel = async () => {
    if (signing.current || !requestId) return
    setWorking(true)
    try {
      setResult(
        (await approvalMessage(requestId, 'walletDelegationReject')) ?? {
          status: 'unknown',
        },
      )
    } catch {
      setResult({ status: 'unknown' })
    } finally {
      setWorking(false)
    }
  }

  const review = reviewData?.review
  const ticker = review?.intent?.network?.kind === 'testnet' ? 'TML' : 'ML'
  if (result)
    return (
      <section aria-label="Delegation result">
        <h1>Delegation</h1>
        <p role="status">
          {result.status === 'submitted'
            ? `Submitted: ${result.txid}. Waiting for chain confirmation.`
            : result.status === 'unknown'
              ? 'Submission could not be verified. Check the wallet before trying again.'
              : result.status === 'rejected'
                ? 'You declined this delegation.'
                : `Delegation is unavailable (${result.code}).`}
        </p>
        {(result.status === 'unknown' || result.walletRecovery) &&
          (result.txid || result.walletRecovery?.txid) && (
            <p>
              Transaction ID to check:{' '}
              {result.txid || result.walletRecovery.txid}
            </p>
          )}
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
        >
          Back to wallet
        </button>
      </section>
    )
  if (!requestId)
    return (
      <section>
        <h1>Delegation</h1>
        <p>No delegation approval is pending.</p>
      </section>
    )
  return (
    <section aria-label="Wallet delegation approval">
      <h1>Review delegation</h1>
      {review ? (
        <>
          <dl>
            <dt>Request from</dt>
            <dd>{review.wallet.origin}</dd>
            <dt>Network</dt>
            <dd>
              {review.intent.network.kind === 'testnet'
                ? 'Babbage Testnet'
                : 'Mainnet'}
            </dd>
            <dt>Action</dt>
            <dd>
              {review.mode === 'stake_existing'
                ? 'Add to existing delegation'
                : 'Create and stake in one transaction'}
            </dd>
            <dt>Stake pool</dt>
            <dd>{review.intent.poolId}</dd>
            <dt>Stake</dt>
            <dd>
              {formatMlAtoms(review.intent.amountAtoms)} {ticker}
            </dd>
            <dt>Network fee</dt>
            <dd>
              {formatMlAtoms(review.feeAtoms)} {ticker}
            </dd>
            <dt>Transaction ID</dt>
            <dd>{review.txid}</dd>
          </dl>
          <form onSubmit={approve}>
            <label htmlFor="delegation-password">Wallet password</label>
            <input
              id="delegation-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="off"
              disabled={working}
            />
            <button
              type="submit"
              disabled={working || !password}
            >
              Approve delegation
            </button>
          </form>
          {error && <p role="alert">{error}</p>}
        </>
      ) : (
        <p role="status">Verifying delegation on the wallet’s network…</p>
      )}
      <button
        type="button"
        onClick={cancel}
        disabled={working}
      >
        Decline
      </button>
    </section>
  )
}
