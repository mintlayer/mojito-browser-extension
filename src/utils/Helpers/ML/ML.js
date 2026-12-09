import * as AppInfo from '../../Constants/AppInfo/AppInfoCore'
import { bech32VerifyChecksum } from './bech32'
import * as TransactionKind from '../TransactionKind/TransactionKind'
import { ArrayHelper } from '@Helpers'
import Decimal from 'decimal.js'
import { Mintlayer } from '@APIs'

const getSwapDetails = (transaction) => {
  // Extract transaction ID
  // const tx_id = transaction.id

  // Track input and output amounts by asset type (Coin or Token with token_id)
  const inputAmounts = {}
  const outputAmounts = {}

  // Process inputs (ignoring FillOrder)
  transaction.inputs.forEach((inputItem) => {
    if (inputItem.input.input_type === 'UTXO' && inputItem.utxo) {
      const { value } = inputItem.utxo
      const amount = new Decimal(value.amount.decimal)
      const assetKey =
        value.type === 'Coin' ? 'Coin' : value.token_id || 'Unknown'

      inputAmounts[assetKey] = inputAmounts[assetKey]
        ? inputAmounts[assetKey].plus(amount)
        : amount
    }
  })

  // Process outputs
  transaction.outputs.forEach((output) => {
    const { value } = output
    const amount = new Decimal(value.amount.decimal)
    const assetKey =
      value.type === 'Coin' ? 'Coin' : value.token_id || 'Unknown'

    outputAmounts[assetKey] = outputAmounts[assetKey]
      ? outputAmounts[assetKey].plus(amount)
      : amount
  })

  // Identify the "from" and "to" assets
  let fromAsset = null
  let toAsset = null

  const allAssets = new Set([
    ...Object.keys(inputAmounts),
    ...Object.keys(outputAmounts),
  ])
  allAssets.forEach((assetKey) => {
    const inputAmt = inputAmounts[assetKey] || new Decimal(0)
    const outputAmt = outputAmounts[assetKey] || new Decimal(0)

    // Asset decreases (input > output): this is the "from" asset
    if (inputAmt.greaterThan(outputAmt)) {
      const amount = inputAmt.minus(outputAmt).toString()
      fromAsset =
        assetKey === 'Coin'
          ? { Coin: 'Coin', amount }
          : { token_id: assetKey, amount }
    }
    // Asset increases (output > input): this is the "to" asset
    else if (outputAmt.greaterThan(inputAmt)) {
      const amount = outputAmt.minus(inputAmt).toString()
      toAsset =
        assetKey === 'Coin'
          ? { Coin: 'Coin', amount }
          : { token_id: assetKey, amount }
    }
  })

  if (fromAsset && toAsset) {
    return { from: fromAsset, to: toAsset }
  }
  return null
}

const getParsedTransactions = (transactions, addresses) => {
  const filteredTransactions = ArrayHelper.removeDuplicates(
    transactions,
    (transaction) => transaction.id || transaction.txid,
  )
  const sortedTransactions = filteredTransactions.sort(
    (a, b) => b.timestamp - a.timestamp,
  )

  return sortedTransactions.map((transaction) => {
    let withInputUTXO = true

    if (!transaction.inputs[0].utxo) {
      withInputUTXO = false
    }

    const isInputMine = withInputUTXO
      ? addresses.some((address) =>
          transaction.inputs.find(
            (input) =>
              input?.utxo?.destination === address ||
              input?.command === 'FillOrder',
          ),
        ) // if at least one input is mine or input.command is "FillOrder"
      : !addresses.some(
          (address) =>
            transaction.outputs[0].destination === address &&
            !transaction.inputs.find((input) => {
              return input?.input.command === 'FillOrder'
            }),
        )

    const direction = isInputMine ? 'out' : 'in'

    let destAddress
    let value
    let swapDetails = null

    const token_id = transaction.outputs.find(
      (output) => output?.value?.token_id,
    )?.value?.token_id

    const nft_id = transaction.outputs.find(
      (output) => output?.type === 'IssueNft',
    )?.token_id

    const order_id =
      transaction.inputs.find((input) => input?.input?.command === 'FillOrder')
        ?.input?.order_id || null

    // outbound transaction
    if (direction === 'out' && transaction.inputs.length > 0) {
      const destAddressOutput = transaction.outputs.find((output) => {
        return !addresses.includes(output.destination)
      })

      destAddress = (destAddressOutput ?? transaction.outputs[0]).destination

      const totalValue = transaction.outputs.reduce((acc, output) => {
        if (!addresses.includes(output.destination)) {
          if (output.type === 'CreateOrder') {
            destAddress = output.conclude_key
            return acc + Number(output.give_value.amount.decimal)
          }
          if (order_id) {
            destAddress = order_id
            const fillOrderInput = transaction.inputs.find(
              (input) => input.input.command === 'FillOrder',
            )
            if (fillOrderInput && fillOrderInput.input?.fill_atoms?.atoms) {
              swapDetails = getSwapDetails(transaction)
              return acc
            }
          }
          if (output.type === 'Transfer') {
            // Number() is required: amount.decimal is a string, and
            // 'acc + string' would concatenate instead of accumulate.
            return acc + Number(output.value.amount.decimal)
          }
          if (output.type === 'LockThenTransfer') {
            return acc + Number(output.value.amount.decimal)
          }
          if (output.type === 'CreateStakePool') {
            destAddress = output.pool_id
            return acc + Number(output.data.amount.decimal)
          }
          if (output.type === 'DelegateStaking') {
            destAddress = output.delegation_id
            return acc + Number(output.amount.decimal)
          }
          if (output.type === 'CreateDelegationId') {
            destAddress = output.pool_id
            return acc + Number(0)
          }
        }
        if (addresses.includes(output.destination)) {
          if (order_id) {
            destAddress = order_id
            const fillOrderInput = transaction.inputs.find(
              (input) => input.input.command === 'FillOrder',
            )
            if (fillOrderInput && fillOrderInput.input?.fill_atoms?.atoms) {
              swapDetails = getSwapDetails(transaction)
              return acc
            }
          }
          if (output.type === 'CreateStakePool') {
            destAddress = output.pool_id
            return acc + Number(output.data.amount.decimal)
          }
          if (output.type === 'DelegateStaking') {
            destAddress = output.delegation_id
            return acc + Number(output.amount.decimal)
          }
          if (output.type === 'CreateDelegationId') {
            destAddress = output.pool_id
            return acc + Number(0)
          }
        }
        return acc
      }, 0)
      value = swapDetails || totalValue
    }

    // inbound transaction
    if (withInputUTXO && direction === 'in' && transaction.outputs.length > 0) {
      destAddress = transaction.inputs[0].utxo.destination
      const totalValue = transaction.outputs
        .filter(({ destination }) => addresses.includes(destination))
        .reduce((acc, output) => {
          if (token_id) {
            if (output.value.token_id === token_id) {
              // Number(): string concat would corrupt multi-output sums.
              return acc + Number(output.value.amount.decimal)
            }
          } else {
            if (output.type === 'Transfer') {
              if (output.value.type === 'Coin') {
                // Number(): string concat would corrupt multi-output sums.
                return acc + Number(output.value.amount.decimal)
              }
            }
            if (output.type === 'LockThenTransfer') {
              if (output.value.type === 'Coin') {
                return acc + Number(output.value.amount.decimal)
              }
            }
            if (output.type === 'FillOrder') {
              destAddress = output.order_id
              return acc + Number(output.data.amount.decimal)
            }
          }
          return acc // return the accumulator if none of the conditions are met
        }, 0)
      value = totalValue
    }

    // if there is no input utxo, that is staking reward
    if (
      !withInputUTXO &&
      direction === 'in' &&
      transaction.outputs.length > 0
    ) {
      destAddress = transaction.outputs.find(
        (output) => !addresses.includes(output.destination),
      )?.destination

      const totalValue = transaction.outputs.reduce((acc, output) => {
        if (addresses.includes(output.destination)) {
          if (output.type === 'Transfer') {
            // Number(): string concat would corrupt multi-output sums.
            return acc + Number(output.value.amount.decimal)
          }
          if (output.type === 'LockThenTransfer') {
            if (
              transaction.inputs[0].input?.account_type === 'DelegationBalance'
            ) {
              destAddress = transaction.inputs[0].input?.delegation_id
            }

            return acc + Number(output.value.amount.decimal)
          }
        }
        return acc
      }, 0)
      value = totalValue
    }

    const confirmations = transaction.confirmations
    const date = transaction.timestamp
    const txid = transaction.id || transaction.txid
    const fee = transaction.fee.decimal
    const isConfirmed = confirmations > 0
    const blockId = transaction.block_id

    const { kind, counterparty } = TransactionKind.readKind(
      transaction,
      addresses,
      direction,
    )

    return {
      blockId,
      direction,
      kind,
      counterparty,
      destAddress,
      value: value || 0,
      confirmations,
      date,
      txid,
      fee,
      isConfirmed,
      token_id,
      nft_id,
      order_id,
    }
  })
}

const isMlAddressValid = (address, network) => {
  // Pubkeyhash (mtc1/tmt1) AND multisig (mmtc1/tmtc1) bech32 addresses —
  // mmtc1… was rejected before, breaking sends to multisig destinations.
  const mainnetRegex = /^(mtc1|mmtc1)[a-z0-9]{30,}$/
  const testnetRegex = /^(tmt1|tmtc1)[a-z0-9]{30,}$/
  // Regex pre-filter (charset/shape), then the BIP-173 checksum + HRP
  // check: a single-character typo must never pass validation.
  return network === AppInfo.NETWORK_TYPES.MAINNET
    ? mainnetRegex.test(address) &&
        bech32VerifyChecksum(address, ['mtc', 'mmtc'])
    : testnetRegex.test(address) &&
        bech32VerifyChecksum(address, ['tmt', 'tmtc'])
}

const isMlPoolIdValid = (poolId, network) => {
  const mainnetRegex = /^mpool[a-z0-9]{30,}$/
  const testnetRegex = /^tpool[a-z0-9]{30,}$/
  return network === AppInfo.NETWORK_TYPES.MAINNET
    ? mainnetRegex.test(poolId) && bech32VerifyChecksum(poolId, ['mpool'])
    : testnetRegex.test(poolId) && bech32VerifyChecksum(poolId, ['tpool'])
}

const isMlTokenIdValid = (tokenId, network) => {
  const mainnetRegex = /^mmltk1[a-z0-9]{30,}$/
  const testnetRegex = /^tmltk1[a-z0-9]{30,}$/
  return network === AppInfo.NETWORK_TYPES.MAINNET
    ? mainnetRegex.test(tokenId) && bech32VerifyChecksum(tokenId, ['mmltk'])
    : testnetRegex.test(tokenId) && bech32VerifyChecksum(tokenId, ['tmltk'])
}

const formatAddress = (address, limitSize = 24) => {
  if (!address) {
    return 'Wrong address'
  }
  const halfLimit = limitSize / 2
  const firstPart = address.slice(0, halfLimit)
  const lastPart = address.slice(address.length - halfLimit, address.length)
  return `${firstPart}...${lastPart}`
}

const getBatchData = async (ids, type) => {
  const uniqueIds = [...new Set(ids)]

  if (uniqueIds.length > AppInfo.BATCH_REQUEST_MINTLAYER_LIMIT) {
    const chunks = []
    for (
      let i = 0;
      i < uniqueIds.length;
      i += AppInfo.BATCH_REQUEST_MINTLAYER_LIMIT
    ) {
      chunks.push(uniqueIds.slice(i, i + AppInfo.BATCH_REQUEST_MINTLAYER_LIMIT))
    }

    const allPromises = chunks.map((chunk) =>
      Mintlayer.batchRequestMintlayer({
        ids: chunk,
        type: type,
      }),
    )
    const allResults = await Promise.all(allPromises)
    return allResults.flat()
  }

  return await Mintlayer.batchRequestMintlayer({
    ids: uniqueIds,
    type: type,
  })
}

const getMlAddressLink = (address, network) => {
  if (!address) {
    return ''
  }
  const baseUrl =
    network === AppInfo.NETWORK_TYPES.MAINNET
      ? AppInfo.ML_EXPLORER_MAINNET
      : AppInfo.ML_EXPLORER_TESTNET
  return `${baseUrl}address/${address}`
}

const getMlTransactionLink = (txId, network) => {
  if (!txId) {
    return ''
  }
  const baseUrl =
    network === AppInfo.NETWORK_TYPES.MAINNET
      ? AppInfo.ML_EXPLORER_MAINNET
      : AppInfo.ML_EXPLORER_TESTNET
  return `${baseUrl}tx/${txId}`
}

export {
  getParsedTransactions,
  isMlAddressValid,
  isMlPoolIdValid,
  formatAddress,
  isMlTokenIdValid,
  getBatchData,
  getMlAddressLink,
  getMlTransactionLink,
}
