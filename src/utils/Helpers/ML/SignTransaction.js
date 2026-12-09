import {
  encode_input_for_utxo,
  encode_input_for_conclude_order,
  encode_create_order_output,
  encode_witness,
  encode_signed_transaction,
  encode_transaction,
  encode_outpoint_source_id,
  estimate_transaction_size,
  encode_output_issue_fungible_token,
  encode_input_for_mint_tokens,
  encode_input_for_fill_order,
  make_transaction_intent_message_to_sign,
  encode_signed_transaction_intent,
  sign_challenge,
  get_transaction_id,
  encode_output_token_burn,
  encode_output_coin_burn,
  encode_input_for_unmint_tokens,
  encode_input_for_lock_token_supply,
  encode_input_for_change_token_authority,
  encode_input_for_change_token_metadata_uri,
  encode_input_for_freeze_token,
  encode_input_for_unfreeze_token,
  encode_output_data_deposit,
  encode_output_create_delegation,
  encode_output_delegate_staking,
  encode_input_for_withdraw_from_delegation,
  encode_lock_until_time,
  encode_lock_for_block_count,
  encode_output_htlc,
  encode_witness_htlc_spend,
  encode_witness_htlc_refund_single_sig,
  TokenUnfreezable,
  SourceId,
  SignatureHashType,
  FreezableToken,
  TotalSupply,
  Amount,
  encode_witness_no_signature,
  encode_output_issue_nft,
  get_token_id,
} from '../../../services/Crypto/Mintlayer/@mintlayerlib-js/wasm_wrappers.js'
import { getOutputs } from '../../../services/Crypto/Mintlayer/Mintlayer.js'
// Shared signer-exact account-command input predicate (both input_type
// spellings) — the same resolution the signer applies below.
import { isAccountCommandShape } from './TransactionAmounts'

export const handleTxError = (error, setTxErrorMessage, setPassword) => {
  const errorMsg =
    error?.message ||
    error?.data?.message ||
    error?.toString?.() ||
    'An unexpected error occurred'

  if (error.address === '') {
    setTxErrorMessage('Incorrect password')
    setPassword('')
  } else if (typeof error === 'string' && error.includes('Invalid amount')) {
    setTxErrorMessage('Balance is not enough to cover the transaction')
    setPassword('')
    console.error(error)
  } else if (errorMsg.includes('minimum fee')) {
    setTxErrorMessage('Transaction fee adjusted')
    setPassword('')
    console.error(error)
  } else if (errorMsg.includes('Constrained value accumulator error')) {
    setTxErrorMessage(
      'The selected order doesnt have enough funds to complete the transaction',
    )
    setPassword('')
    console.error(error)
  } else {
    setTxErrorMessage(errorMsg)
    console.error(error)
  }
}

export function mergeUint8Arrays(arrays) {
  const totalLength = arrays.reduce((sum, arr) => sum + arr.length, 0)

  const result = new Uint8Array(totalLength)

  let offset = 0
  for (const arr of arrays) {
    result.set(arr, offset)
    offset += arr.length
  }

  return result
}

// Defaults kept from the previous hardcoded values so existing call sites
// behave identically; callers should pass the live chain tip and a fee
// rate derived from network fee estimates.
const DEFAULT_FEE_RATE_PER_KB = BigInt(Math.ceil(100000000000 / 1000))

const issuedNftId = (outputs, inputs, chainTip, network) => {
  const issuances = outputs.filter((output) => output.type === 'IssueNft')
  if (issuances.length === 0) return null
  if (issuances.length > 1) {
    throw new Error('Only one NFT can be issued per transaction')
  }
  const tokenId = get_token_id(mergeUint8Arrays(inputs), chainTip, network)
  const claimed = issuances[0].token_id
  if (claimed && claimed !== tokenId) {
    throw new Error('The NFT token id does not match the transaction inputs')
  }
  return tokenId
}

export function getTransactionBINrepresentation(
  transactionJSONrepresentation,
  _network,
  blockHeight,
  {
    chainTip = BigInt(blockHeight),
    feeRatePerKb = DEFAULT_FEE_RATE_PER_KB,
  } = {},
) {
  const network = _network
  const networkType = network === 1 ? 'testnet' : 'mainnet'
  // Binarisation
  // calculate fee and prepare as much transaction as possible
  const inputs = transactionJSONrepresentation.inputs
  const transactionStrings = inputs
    .filter(({ input }) => input.input_type === 'UTXO')
    .map(({ input }) => ({
      transaction: input.source_id,
      index: input.index,
    }))
  const transactionBytes = transactionStrings.map((transaction) => ({
    bytes: Buffer.from(transaction.transaction, 'hex'),
    index: transaction.index,
  }))
  const outpointedSourceIds = transactionBytes.map((transaction) => ({
    source_id: encode_outpoint_source_id(
      transaction.bytes,
      SourceId.Transaction,
    ),
    index: transaction.index,
  }))
  const inputsIds = outpointedSourceIds.map((source) =>
    encode_input_for_utxo(source.source_id, source.index),
  )

  const inputCommands = transactionJSONrepresentation.inputs
    .filter(
      ({ input }) =>
        input.input_type === 'AccountCommand' || input.input_type === 'Account',
    )
    .map(({ input }) => {
      if (input.command === 'ConcludeOrder') {
        return encode_input_for_conclude_order(
          input.order_id,
          BigInt(input.nonce.toString()),
          blockHeight,
          network,
        )
      }
      if (input.command === 'FillOrder') {
        return encode_input_for_fill_order(
          input.order_id,
          Amount.from_atoms(input.fill_atoms.toString()),
          input.destination,
          BigInt(input.nonce.toString()),
          blockHeight,
          network,
        )
      }
      if (input.command === 'MintTokens') {
        return encode_input_for_mint_tokens(
          input.token_id,
          Amount.from_atoms(input.amount.atoms.toString()),
          input.nonce.toString(),
          network,
        )
      }
      if (input.command === 'UnmintTokens') {
        return encode_input_for_unmint_tokens(
          input.token_id,
          input.nonce.toString(),
          network,
        )
      }
      if (input.command === 'LockTokenSupply') {
        return encode_input_for_lock_token_supply(
          input.token_id,
          input.nonce.toString(),
          network,
        )
      }
      if (input.command === 'ChangeTokenAuthority') {
        return encode_input_for_change_token_authority(
          input.token_id,
          input.new_authority,
          input.nonce.toString(),
          network,
        )
      }
      if (input.command === 'ChangeMetadataUri') {
        return encode_input_for_change_token_metadata_uri(
          input.token_id,
          input.new_metadata_uri,
          input.nonce.toString(),
          network,
        )
      }
      if (input.command === 'FreezeToken') {
        return encode_input_for_freeze_token(
          input.token_id,
          input.is_unfreezable ? TokenUnfreezable.Yes : TokenUnfreezable.No,
          input.nonce.toString(),
          network,
        )
      }
      if (input.command === 'UnfreezeToken') {
        return encode_input_for_unfreeze_token(
          input.token_id,
          input.nonce.toString(),
          network,
        )
      }
      if (input.account_type === 'DelegationBalance') {
        return encode_input_for_withdraw_from_delegation(
          input.delegation_id,
          Amount.from_atoms(input.amount.atoms.toString()),
          BigInt(input.nonce.toString()),
          network,
        )
      }
      return null
    })

  const inputsArray = [...inputCommands, ...inputsIds]
  const nftTokenId = issuedNftId(
    transactionJSONrepresentation.outputs,
    inputsArray,
    chainTip,
    network,
  )

  const outputsArrayItems = transactionJSONrepresentation.outputs.map(
    (output) => {
      if (output.type === 'Transfer') {
        return getOutputs({
          amount: BigInt(output.value.amount.atoms).toString(),
          address: output.destination,
          networkType,
          ...(output?.value?.token_id
            ? { tokenId: output.value.token_id }
            : {}),
        })
      }
      if (output.type === 'LockThenTransfer') {
        return getOutputs({
          type: 'LockThenTransfer',
          lock: output.lock,
          amount: BigInt(output.value.amount.atoms).toString(),
          address: output.destination,
          networkType,
          ...(output?.value?.token_id
            ? { tokenId: output.value.token_id }
            : {}),
        })
      }
      if (output.type === 'CreateOrder') {
        return encode_create_order_output(
          Amount.from_atoms(output.ask_balance.atoms.toString()), //ask_amount
          output.ask_currency.token_id || null, // ask_token_id
          Amount.from_atoms(output.give_balance.atoms.toString()), //give_amount
          output.give_currency.token_id || null, //give_token_id
          output.conclude_destination, // conclude_address
          network, // network
        )
      }
      if (output.type === 'BurnToken') {
        if (output.value.token_id) {
          return encode_output_token_burn(
            Amount.from_atoms(output.value.amount.atoms.toString()), // amount
            output.value.token_id, // token_id
            network, // network
          )
        }
        if (output.value.type === 'Coin') {
          return encode_output_coin_burn(
            Amount.from_atoms(output.value.amount.atoms.toString()), // amount
          )
        }
      }
      if (output.type === 'IssueFungibleToken') {
        const {
          authority,
          is_freezable,
          metadata_uri,
          number_of_decimals,
          token_ticker,
          total_supply,
        } = output

        const is_token_freezable =
          is_freezable === true ? FreezableToken.Yes : FreezableToken.No

        const supply_amount =
          total_supply.type === 'Fixed'
            ? Amount.from_atoms(total_supply.amount.atoms.toString())
            : null

        const total_supply_type =
          total_supply.type === 'Fixed'
            ? TotalSupply.Fixed
            : total_supply.type === 'Lockable'
              ? TotalSupply.Lockable
              : TotalSupply.Unlimited

        return encode_output_issue_fungible_token(
          authority, // ok
          token_ticker.string, // ok
          metadata_uri.string, // ok
          parseInt(number_of_decimals), // ok
          total_supply_type, // ok
          supply_amount, // ok
          is_token_freezable, // ok
          chainTip, // ok
          network,
        )
      }

      if (output.type === 'IssueNft') {
        const { data } = output
        return encode_output_issue_nft(
          nftTokenId,
          output.destination,
          data.name.string,
          data.ticker.string,
          data.description.string,
          new TextEncoder().encode(data.media_hash.string),
          null,
          data.media_uri.string,
          data.icon_uri.string,
          data.additional_metadata_uri.string,
          chainTip,
          network,
        )
      }

      if (output.type === 'DataDeposit') {
        return encode_output_data_deposit(new TextEncoder().encode(output.data))
      }

      if (output.type === 'CreateDelegationId') {
        return encode_output_create_delegation(
          output.pool_id,
          output.destination,
          network,
        )
      }

      if (output.type === 'DelegateStaking') {
        return encode_output_delegate_staking(
          Amount.from_atoms(output.amount.atoms),
          output.delegation_id,
          network,
        )
      }

      // @ts-ignore
      if (output.type === 'Htlc') {
        // @ts-ignore
        let refund_timelock

        // @ts-ignore
        if (output.htlc.refund_timelock.type === 'UntilTime') {
          // @ts-ignore
          refund_timelock = encode_lock_until_time(
            BigInt(output.htlc.refund_timelock.content.timestamp),
          ) // TODO: check if timestamp is correct
        }
        // @ts-ignore
        if (output.htlc.refund_timelock.type === 'ForBlockCount') {
          // @ts-ignore
          refund_timelock = encode_lock_for_block_count(
            BigInt(output.htlc.refund_timelock.content),
          )
        }
        return encode_output_htlc(
          // @ts-ignore
          Amount.from_atoms(output.value.amount.atoms),
          // @ts-ignore
          output.value.token_id,
          // @ts-ignore
          output.htlc.secret_hash.hex,
          // @ts-ignore
          output.htlc.spend_key,
          // @ts-ignore
          output.htlc.refund_key,
          // @ts-ignore
          refund_timelock,
          network,
        )
      }

      return null
    },
  )
  const outputsArray = outputsArrayItems

  const inputAddresses = transactionJSONrepresentation.inputs
    .filter(({ input }) => input.input_type === 'UTXO')
    .map(
      (input) =>
        input?.utxo?.destination ||
        input?.destination ||
        input?.utxo?.htlc?.refund_key,
    )

  const transactionsize = estimate_transaction_size(
    mergeUint8Arrays(inputsArray),
    inputAddresses,
    mergeUint8Arrays(outputsArray),
    network,
  )

  return {
    inputs: inputsArray,
    outputs: outputsArray,
    transactionsize,
    feeRate: feeRatePerKb.toString(),
  }
}

export const INTENT_WITH_ORDER_FILL =
  'An intent cannot be signed with a transaction that fills an order: no key signs that input.'
export const INTENT_WITHOUT_KEY =
  'The wallet holds no key for an input of this transaction, so it cannot sign the intent.'

export const fillsOrder = (transactionJSONrepresentation) =>
  Array.isArray(transactionJSONrepresentation?.inputs) &&
  transactionJSONrepresentation.inputs.some(
    (input) => input?.input?.command === 'FillOrder',
  )

const claimsHtlc = (htlc, { secret, addressesPrivateKeys }) =>
  Boolean(secret && addressesPrivateKeys[htlc.spend_key])

export const inputSignerAddress = (
  input,
  outputs,
  { secret, addressesPrivateKeys },
) => {
  const htlc = input.utxo?.htlc
  if (htlc) {
    if (claimsHtlc(htlc, { secret, addressesPrivateKeys })) {
      return htlc.spend_key
    }
    return addressesPrivateKeys[htlc.refund_key] ? htlc.refund_key : null
  }
  if (input.input.account_type === 'DelegationBalance') {
    return outputs[0].destination
  }
  return (
    input.utxo?.destination || input.input.authority || input.input.destination
  )
}

export function getTransactionHEX(
  {
    transactionBINrepresentation,
    transactionJSONrepresentation,
    addressesPrivateKeys,
    secret = null,
    // htlc = {},
  },
  _network,
  blockHeight,
  { pool_info = {}, order_info = {} },
) {
  const network = _network
  const networkType = network === 1 ? 'testnet' : 'mainnet'
  const inputsArray = transactionBINrepresentation.inputs
  const outputsArray = transactionBINrepresentation.outputs
  const transaction = encode_transaction(
    mergeUint8Arrays(inputsArray),
    mergeUint8Arrays(outputsArray),
    BigInt(0),
  )

  const optUtxos_ = transactionJSONrepresentation.inputs.map((input) => {
    if (!input.utxo) {
      return 0
    }
    if (input.utxo.type === 'Transfer') {
      return getOutputs({
        amount: BigInt(input.utxo.value.amount.atoms).toString(),
        address: input.utxo.destination,
        networkType,
        ...(input?.utxo?.value?.token_id
          ? { tokenId: input.utxo.value.token_id }
          : {}),
      })
    }
    if (input.utxo.type === 'Htlc') {
      let refund_timelock = new Uint8Array()

      if (input.utxo.htlc.refund_timelock.type === 'UntilTime') {
        refund_timelock = encode_lock_until_time(
          BigInt(input.utxo.htlc.refund_timelock.content.timestamp),
        ) // TODO: check if timestamp is correct
      }
      if (input.utxo.htlc.refund_timelock.type === 'ForBlockCount') {
        refund_timelock = encode_lock_for_block_count(
          BigInt(input.utxo.htlc.refund_timelock.content),
        )
      }

      return encode_output_htlc(
        Amount.from_atoms(input.utxo.value.amount.atoms),
        input.utxo.value.token_id,
        input.utxo.htlc.secret_hash.hex,
        input.utxo.htlc.spend_key,
        input.utxo.htlc.refund_key,
        refund_timelock,
        network,
      )
    }
    if (input.utxo.type === 'IssueNft') {
      return getOutputs({
        type: 'IssueNft',
        utxo: input,
        chainTip: blockHeight,
        networkType,
      })
    }
    if (input.utxo.type === 'LockThenTransfer') {
      return getOutputs({
        amount: BigInt(input.utxo.value.amount.atoms).toString(),
        address: input.utxo.destination,
        networkType,
        type: 'LockThenTransfer',
        lock: input.utxo.lock,
        ...(input?.utxo?.value?.token_id
          ? { tokenId: input.utxo.value.token_id }
          : {}),
      })
    }
    return null
  })

  const optUtxos = []
  for (let i = 0; i < optUtxos_.length; i++) {
    if (transactionJSONrepresentation.inputs[i].input.input_type !== 'UTXO') {
      optUtxos.push(0)
      continue
    } else {
      optUtxos.push(1)
      optUtxos.push(...optUtxos_[i])
      continue
    }
  }

  const encodedWitnesses = transactionJSONrepresentation.inputs.map(
    (input, index) => {
      if (input.input.command === 'FillOrder') {
        return encode_witness_no_signature()
      }

      const address = inputSignerAddress(
        input,
        transactionJSONrepresentation.outputs,
        { secret, addressesPrivateKeys },
      )

      if (input?.utxo?.htlc) {
        if (claimsHtlc(input.utxo.htlc, { secret, addressesPrivateKeys })) {
          const addressPrivateKey = addressesPrivateKeys[address]

          const secretuint8Array = secret

          const additionalData = {
            pool_info: {},
            order_info: {},
          }

          const witness = encode_witness_htlc_spend(
            SignatureHashType.ALL,
            addressPrivateKey,
            address,
            transaction,
            optUtxos,
            index,
            secretuint8Array,
            additionalData,
            blockHeight,
            network,
          )
          return witness
        } else if (address) {
          const addressPrivateKey = addressesPrivateKeys[address]

          const additionalInfo = {
            pool_info: {},
            order_info: {},
          }

          const witness = encode_witness_htlc_refund_single_sig(
            SignatureHashType.ALL,
            addressPrivateKey,
            address,
            transaction,
            optUtxos,
            index,
            additionalInfo,
            blockHeight,
            network,
          )

          return witness
        } else {
          return null
        }
      } else {
        const addressPrivateKey = addressesPrivateKeys[address]

        const additionalInfo = {
          pool_info,
          order_info,
        }

        const witness = encode_witness(
          SignatureHashType.ALL,
          addressPrivateKey,
          address,
          transaction,
          optUtxos,
          index,
          additionalInfo,
          blockHeight,
          network,
        )
        return witness
      }
    },
  )

  const encodedSignedTransaction = encode_signed_transaction(
    transaction,
    mergeUint8Arrays(encodedWitnesses),
  )
  const txHash = encodedSignedTransaction.reduce(
    (acc, byte) => acc + byte.toString(16).padStart(2, '0'),
    '',
  )

  return txHash
}

export const getTransactionId = ({ inputs, outputs }) =>
  get_transaction_id(
    encode_transaction(
      mergeUint8Arrays(inputs),
      mergeUint8Arrays(outputs),
      BigInt(0),
    ),
    true,
  )

export function getTransactionIntent({
  intent,
  transactionBINrepresentation,
  transactionJSONrepresentation,
  addressesPrivateKeys,
  secret = null,
}) {
  if (fillsOrder(transactionJSONrepresentation)) {
    throw new Error(INTENT_WITH_ORDER_FILL)
  }

  const inputsArray = transactionBINrepresentation.inputs
  const outputsArray = transactionBINrepresentation.outputs
  const transaction = encode_transaction(
    mergeUint8Arrays(inputsArray),
    mergeUint8Arrays(outputsArray),
    BigInt(0),
  )
  const transaction_id = get_transaction_id(transaction)
  const intent_message = make_transaction_intent_message_to_sign(
    intent,
    transaction_id,
  )

  const sign_challenges = transactionJSONrepresentation.inputs.map((input) => {
    const address = inputSignerAddress(
      input,
      transactionJSONrepresentation.outputs,
      { secret, addressesPrivateKeys },
    )
    const addressPrivateKey = addressesPrivateKeys[address]
    if (!addressPrivateKey) throw new Error(INTENT_WITHOUT_KEY)

    const signature = sign_challenge(addressPrivateKey, intent_message)

    return Array.from(signature)
  })

  const encodedIntent = encode_signed_transaction_intent(
    intent_message,
    sign_challenges,
  )

  const encodedIntentHash = encodedIntent.reduce(
    (acc, byte) => acc + byte.toString(16).padStart(2, '0'),
    '',
  )

  return encodedIntentHash
}

const ACCOUNT_COMMAND_FLAGS = {
  MintTokens: 'isTokenMint',
  UnmintTokens: 'isTokenUnmint',
  LockTokenSupply: 'isLockTokenSupply',
  ChangeTokenAuthority: 'isChangeTokenAuthority',
  ChangeMetadataUri: 'isChangeTokenMetadata',
  FreezeToken: 'isFreezeToken',
  UnfreezeToken: 'isUnfreezeToken',
  FillOrder: 'isFillOrder',
  ConcludeOrder: 'isConcludeOrder',
}

const OUTPUT_FLAGS = {
  IssueFungibleToken: 'isIssueToken',
  IssueNft: 'isIssueNft',
  CreateOrder: 'isCreateOrder',
  BurnToken: 'isBurnToken',
  DataDeposit: 'isDataDeposit',
  CreateDelegationId: 'isCreateDelegationId',
  DelegateStaking: 'isDelegateStaking',
  Htlc: 'isCreateHtlc',
  CreateHtlc: 'isCreateHtlc',
}

const TRANSFER_OUTPUTS = ['Transfer', 'LockThenTransfer']

const FLAG_NAMES = [
  'isTransfer',
  'isBridgeRequest',
  'isTokenMint',
  'isTokenUnmint',
  'isTokenMintWithLock',
  'isIssueToken',
  'isIssueNft',
  'isCreateOrder',
  'isFillOrder',
  'isConcludeOrder',
  'isBurnCoin',
  'isBurnToken',
  'isLockTokenSupply',
  'isChangeTokenAuthority',
  'isChangeTokenMetadata',
  'isFreezeToken',
  'isUnfreezeToken',
  'isCreateHtlc',
  'isSpendHtlc',
  'isDataDeposit',
  'isCreateDelegationId',
  'isDelegateStaking',
  'isDelegateWithdraw',
  'isUnknown',
]

// Flag tables are read with own string keys only: `type`/`command` are
// dApp-controlled, and a non-string never names an operation (an object
// with a shadowing `toString`/`valueOf` would even throw when coerced to a
// property key); nor may an inherited member name such as 'toString' or
// 'constructor' select one.
const flagFor = (table, key) =>
  typeof key === 'string' && Object.prototype.hasOwnProperty.call(table, key)
    ? table[key]
    : undefined

/**
 * Picks the single operation a transaction represents. The order matters:
 * an account command describes the transaction better than the outputs it
 * produces, and a burn or an issuance better than the transfer next to it.
 */
export const getTransactionType = (JSONRepresentation, intent) => {
  // The background forwards dApp params unvalidated: non-array legs, entries
  // inside them that are not objects, and non-string types/commands must
  // degrade to 'unknown operation', never crash the approval render.
  const inputs = Array.isArray(JSONRepresentation?.inputs)
    ? JSONRepresentation.inputs
    : []
  const outputs = Array.isArray(JSONRepresentation?.outputs)
    ? JSONRepresentation.outputs
    : []

  const outputTypes = outputs.map((output) =>
    typeof output?.type === 'string' ? output.type : null,
  )
  const hasOutput = (type) => outputTypes.includes(type)

  // a bridge request carries an opaque string intent; anything else present
  // is malformed (blocked by reconcileApprovalAmounts) and names no operation
  if (typeof intent === 'string' && intent) return 'isBridgeRequest'

  // account commands exist only on account-command inputs (input_type
  // 'AccountCommand' or 'Account' — shared isAccountCommandShape) — injected
  // commands on UTXO inputs are never encoded by the signer
  const command = inputs
    .filter((input) => isAccountCommandShape(input?.input))
    .map((input) =>
      typeof input.input?.command === 'string' ? input.input.command : null,
    )
    .find((name) => flagFor(ACCOUNT_COMMAND_FLAGS, name))

  if (command === 'MintTokens' && hasOutput('LockThenTransfer')) {
    return 'isTokenMintWithLock'
  }
  if (command) return flagFor(ACCOUNT_COMMAND_FLAGS, command)

  // the withdrawal flag mirrors the signer's inputCommands filter: account
  // inputs only (shared isAccountCommandShape, both input_type spellings) —
  // a UTXO input with an injected account_type encodes a plain utxo, not a
  // withdrawal
  if (
    inputs.some(
      (input) =>
        isAccountCommandShape(input?.input) &&
        input.input?.account_type === 'DelegationBalance',
    )
  ) {
    return 'isDelegateWithdraw'
  }

  // the signer reads utxo legs (and their htlc witnesses) only for
  // input_type 'UTXO' — an injected utxo object on an account-command input
  // encodes nothing and must not flip the operation to an HTLC spend
  if (
    inputs.some(
      (input) =>
        input?.input?.input_type === 'UTXO' && input?.utxo?.type === 'Htlc',
    )
  ) {
    return 'isSpendHtlc'
  }

  // Coin burns arrive as BurnToken with a Coin value (never as a
  // 'BurnCoin' output type), so they need value-level discrimination.
  const burnOutput = outputs.find((output) => output?.type === 'BurnToken')
  if (burnOutput) {
    // coin-vs-token keys off token-id presence, matching the burn encoding
    // (token burns carry value.token_id; coin burns do not)
    return burnOutput.value?.token_id ? 'isBurnToken' : 'isBurnCoin'
  }

  const outputType = outputTypes.find((type) => flagFor(OUTPUT_FLAGS, type))
  if (outputType) return flagFor(OUTPUT_FLAGS, outputType)

  if (
    outputs.length > 0 &&
    outputTypes.every((type) => TRANSFER_OUTPUTS.includes(type))
  ) {
    return 'isTransfer'
  }

  return 'isUnknown'
}

export const getTransactionDetails = (transaction) => {
  const { txData } = transaction.request.data
  const { JSONRepresentation, intent } = txData

  const type = getTransactionType(JSONRepresentation, intent)

  const flags = FLAG_NAMES.reduce(
    (acc, name) => ({ ...acc, [name]: name === type }),
    {},
  )

  const transactionData = transaction.request

  return {
    flags,
    type,
    transactionData,
  }
}

export function signChallenge(message, address, keysList) {
  const key = keysList[address]
  if (!key) {
    throw new Error(`No private key found for address: ${address}`)
  }
  const messageBytes = new TextEncoder().encode(message)
  return sign_challenge(key, messageBytes)
}
