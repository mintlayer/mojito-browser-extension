import { Network } from '../Crypto/Mintlayer/@mintlayerlib-js/wasm_wrappers.js'
import {
  getTransactionHEX,
  mergeUint8Arrays,
} from '../../utils/Helpers/ML/SignTransaction'
import { buildAtomicDelegation } from './atomic'
import {
  createAtomicDelegationCodec,
  getSignedDelegationTxid,
} from './atomicCodec'
import { parseDelegationIntent } from './intent'
import { getBoundWalletDelegationChain } from './network'

const approvalMismatch = () =>
  new Error('Wallet delegation approval does not match')
const signingUnverified = () =>
  new Error('Wallet delegation signing could not be verified')

function claimMatches(claim, review) {
  const { intent, wallet, ...approval } = review
  const claimedChain = getBoundWalletDelegationChain(claim?.intent?.network)
  return (
    claim?.step === 'sending' &&
    claim.wallet?.accountId === wallet.accountId &&
    claim.wallet?.origin === wallet.origin &&
    claimedChain === getBoundWalletDelegationChain(intent.network) &&
    claim.intent.poolId === intent.poolId &&
    claim.intent.amountAtoms === intent.amountAtoms &&
    Object.entries(approval).every(
      ([key, value]) => claim.attempt?.[key] === value,
    )
  )
}

const signedBytes = (hex) => {
  if (
    typeof hex !== 'string' ||
    hex.length > 262144 ||
    !/^(?:[0-9a-f]{2})+$/.test(hex)
  )
    throw signingUnverified()
  return Uint8Array.from(hex.match(/.{2}/g), (pair) => parseInt(pair, 16))
}

export function signDelegationPlan(plan, addressesPrivateKeys) {
  const { network, txid, blockHeight, transactionJSONrepresentation } = plan
  const codec = createAtomicDelegationCodec(network)
  const transactionBINrepresentation = {
    inputs: plan.inputs.map((part) => Uint8Array.from(part)),
    outputs: plan.outputs.map((part) => Uint8Array.from(part)),
  }
  const unsigned = codec.transaction(
    mergeUint8Arrays(transactionBINrepresentation.inputs),
    mergeUint8Arrays(transactionBINrepresentation.outputs),
  )
  if (codec.txid(unsigned) !== txid) throw signingUnverified()
  return getTransactionHEX(
    {
      transactionBINrepresentation,
      transactionJSONrepresentation,
      addressesPrivateKeys,
    },
    network.kind === 'mainnet' ? Network.Mainnet : Network.Testnet,
    BigInt(blockHeight),
    {},
  )
}

/** Wallet-internal. The worker will not relay without a durable send claim. */
export function prepareAtomicDelegationReview({
  intent,
  wallet,
  confirmedInputs,
  existingDelegationId,
  existingOwner,
  feeRateAtomsPerKb,
  blockHeight,
  approvalId,
}) {
  if (
    typeof wallet?.accountId !== 'string' ||
    !wallet.accountId ||
    typeof wallet.origin !== 'string' ||
    !wallet.origin ||
    typeof approvalId !== 'string' ||
    !/^[0-9a-f]{32}$/.test(approvalId) ||
    typeof blockHeight !== 'bigint' ||
    blockHeight < 0n ||
    blockHeight > 0xffffffffffffffffn
  ) {
    throw approvalMismatch()
  }
  const terms = parseDelegationIntent(intent)
  const network = Object.freeze(terms.network)
  const { tx, delegationId } = buildAtomicDelegation(
    {
      intent: terms,
      wallet,
      confirmedInputs,
      existingDelegationId,
      feeRateAtomsPerKb,
    },
    createAtomicDelegationCodec(network),
  )
  const { transaction_id: txid, BINRepresentation, JSONRepresentation } = tx
  const transactionBINrepresentation = {
    inputs: BINRepresentation.inputs.map((part) => part.slice()),
    outputs: BINRepresentation.outputs.map((part) => part.slice()),
  }
  const transactionJSONrepresentation = JSON.parse(
    JSON.stringify(JSONRepresentation),
  )
  const review = Object.freeze({
    mode:
      existingDelegationId === undefined
        ? 'atomic_create_stake'
        : 'stake_existing',
    approvalId,
    txid,
    delegationId,
    feeAtoms: transactionJSONrepresentation.fee.atoms,
    intent: Object.freeze(terms),
    wallet: Object.freeze({
      accountId: wallet.accountId,
      origin: wallet.origin,
    }),
  })
  const wasmNetwork =
    network.kind === 'mainnet' ? Network.Mainnet : Network.Testnet
  let used = false

  const fundingDestinations = Object.freeze([
    ...new Set(
      transactionJSONrepresentation.inputs
        .map(({ utxo }) => utxo?.destination)
        .filter(Boolean),
    ),
  ])
  const acceptSigned = (hex) => {
    const bytes = signedBytes(hex)
    if (
      getSignedDelegationTxid(bytes) !== txid ||
      BigInt(review.feeAtoms) * 1000n <
        BigInt(bytes.length) * BigInt(feeRateAtomsPerKb)
    )
      throw signingUnverified()
    return { network, txid, signedHex: hex }
  }
  return Object.freeze({
    review,
    fundingDestinations,
    privatePlan: () => ({
      txid,
      network,
      blockHeight: blockHeight.toString(),
      fundingDestinations,
      owner: existingOwner ?? wallet.receiving?.[0],
      change: wallet.change?.[0],
      inputs: transactionBINrepresentation.inputs.map((part) =>
        Array.from(part),
      ),
      outputs: transactionBINrepresentation.outputs.map((part) =>
        Array.from(part),
      ),
      transactionJSONrepresentation: JSON.parse(
        JSON.stringify(transactionJSONrepresentation),
      ),
    }),
    acceptSigned,
    sign(claim, addressesPrivateKeys) {
      if (used || !claimMatches(claim, review)) throw approvalMismatch()
      used = true // A failed signer must not re-use a claimed approval.
      try {
        const signedHex = getTransactionHEX(
          {
            transactionBINrepresentation,
            transactionJSONrepresentation,
            addressesPrivateKeys,
          },
          wasmNetwork,
          blockHeight,
          {},
        )
        return acceptSigned(signedHex)
      } catch {
        throw signingUnverified()
      }
    },
  })
}
