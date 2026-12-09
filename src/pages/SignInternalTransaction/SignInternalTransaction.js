import { useLocation, useNavigate } from 'react-router'
import {
  SignTransaction as SignTxHelpers,
  Pending,
  Send,
  TransactionAmounts,
  Transactions,
} from '@Helpers'
import { MOCKS } from './mocks'
import { Button, Error, Input, PageWrapper, TextLink } from '@BasicComponents'
import { BeSheet, SentScreen } from '@ComposedComponents'
import { SignTransaction } from '@ContainerComponents'
import { Mintlayer } from '@APIs'

import styles from './SignInternalTransaction.module.css'
import { useState, useContext, useEffect } from 'react'
import { Network } from '../../services/Crypto/Mintlayer/@mintlayerlib-js'

import { AppInfo } from '@Constants'
import { Account } from '@Entities'
import { ML } from '@Cryptos'
import { AccountContext, SettingsContext, MintlayerContext } from '@Contexts'

const keepOpen = () => {}

export const SignTransactionPage = () => {
  const { state: external_state } = useLocation()
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [password, setPassword] = useState('')

  // Declared BEFORE the effects below: their dependency arrays are
  // evaluated during render, and referencing `accountID` above its
  // declaration is a temporal-dead-zone crash on every render.
  const { addresses, accountID } = useContext(AccountContext)

  const [hasPasskey, setHasPasskey] = useState(false)

  useEffect(() => {
    if (!accountID) return
    let cancelled = false
    Account.hasPasskey(accountID).then((has) => {
      if (!cancelled) setHasPasskey(has)
    })
    return () => {
      cancelled = true
    }
  }, [accountID])
  const [usePasswordEntry, setPasswordEntry] = useState(false)
  const [sendingTransaction, setSendingTransaction] = useState(false)
  const [transactionId, setTransactionId] = useState(null)
  const [txErrorMessage, setTxErrorMessage] = useState(null)
  const navigate = useNavigate()

  const [selectedMock, setSelectedMock] = useState('transfer')
  const extraButtonStyles = [styles.buttonSignTransaction]

  const state =
    external_state ||
    (process.env.NODE_ENV === 'development' ? MOCKS[selectedMock] : null)

  const { networkType } = useContext(SettingsContext)
  const {
    fetchAllData,
    fetchDelegations,
    currentHeight,
    tokenBalances,
    tokenMap,
    allNetworkTokensData,
  } = useContext(MintlayerContext)

  const blockHeight = currentHeight ? BigInt(currentHeight) : 0n
  const currentMlAddresses = addresses.mlAddresses
  const ownAddresses = {
    receiving: currentMlAddresses.mlReceivingAddresses,
    change: currentMlAddresses.mlChangeAddresses,
  }
  const tokenDecimalsById =
    TransactionAmounts.buildTokenDecimalsIndex(allNetworkTokensData)
  const sentOf = (transaction) =>
    Send.sentOf(transaction, ownAddresses, tokenDecimalsById)
  const builtFee = TransactionAmounts.verifyDeclaredFee(
    state?.request?.data?.txData?.JSONRepresentation?.fee,
  )
  const walletFee = builtFee && !builtFee.error ? builtFee.amount : undefined

  const network =
    networkType === AppInfo.NETWORK_TYPES.MAINNET
      ? Network.Mainnet
      : Network.Testnet

  const handleApprove = async () => {
    setIsModalOpen(true) // Open the modal
  }

  const handleUpodateInfo = () => {
    fetchAllData()
    fetchDelegations()
  }

  const handleModalSubmit = async ({ usePasskey }) => {
    setSendingTransaction(true)
    try {
      const transactionJSONrepresentation =
        state?.request?.data?.txData?.JSONRepresentation
      const transactionBINrepresentation =
        SignTxHelpers.getTransactionBINrepresentation(
          transactionJSONrepresentation,
          network,
          blockHeight,
        )

      let unlockedAccount
      try {
        unlockedAccount = usePasskey
          ? await Account.unlockAccountWithPasskey(accountID, {
              wallets: ['ml'],
            })
          : await Account.unlockAccount(accountID, password, {
              wallets: ['ml'],
            })
      } catch {
        // a passkey cancellation falls back to the password form
        if (usePasskey) {
          setPasswordEntry(true)
          setTxErrorMessage(
            'Passkey unlock failed — use your password instead.',
          )
        } else {
          setTxErrorMessage('Incorrect password')
        }
        setPassword('')
        return
      }

      const mlPrivKeys = unlockedAccount.mlPrivKeys
      const privKey =
        networkType === 'mainnet'
          ? mlPrivKeys.mlMainnetPrivateKey
          : mlPrivKeys.mlTestnetPrivateKey

      const walletPrivKeys = ML.getWalletPrivKeysList(privKey, networkType, [
        ...currentMlAddresses.mlReceivingAddresses,
        ...currentMlAddresses.mlChangeAddresses,
      ])
      const keysList = {
        ...walletPrivKeys.mlReceivingPrivKeys,
        ...walletPrivKeys.mlChangePrivKeys,
      }

      const order_info = {}

      // if fill/conclude order then check for order id and fetch data
      const orderInput = transactionJSONrepresentation.inputs.find((input) =>
        ['FillOrder', 'ConcludeOrder'].includes(input.input.command),
      )

      if (orderInput) {
        const order_id = orderInput.input.order_id
        const orderdata = JSON.parse(await Mintlayer.getOrderById(order_id))

        order_info[order_id] = {
          initially_asked: {
            ...(orderdata.ask_currency.type === 'Coin'
              ? {
                  coins: {
                    atoms: orderdata.initially_asked.atoms,
                  },
                }
              : {
                  tokens: {
                    token_id: orderdata.ask_currency.token_id,
                    amount: {
                      atoms: orderdata.initially_asked.atoms,
                    },
                  },
                }),
          },
          initially_given: {
            ...(orderdata.give_currency.type === 'Coin'
              ? {
                  coins: {
                    atoms: orderdata.initially_given.atoms,
                  },
                }
              : {
                  tokens: {
                    token_id: orderdata.give_currency.token_id,
                    amount: {
                      atoms: orderdata.initially_given.atoms,
                    },
                  },
                }),
          },
          ask_balance: {
            atoms: orderdata.ask_balance.atoms,
          },
          give_balance: {
            atoms: orderdata.give_balance.atoms,
          },
        }
      }

      const transactionHex = SignTxHelpers.getTransactionHEX(
        {
          transactionBINrepresentation,
          transactionJSONrepresentation,
          addressesPrivateKeys: keysList,
        },
        network,
        blockHeight,
        {
          pool_info: {},
          order_info,
        },
      )

      const result = JSON.parse(
        await Mintlayer.broadcastTransaction(transactionHex),
      )
      Pending.notePending({
        accountId: accountID,
        network: networkType,
        txid: result.tx_id,
        transaction: transactionJSONrepresentation,
        ownAddresses,
        tokenDecimalsById,
      })
      setTransactionId(result)
      handleUpodateInfo()
    } catch (error) {
      SignTxHelpers.handleTxError(error, setTxErrorMessage, setPassword)
    } finally {
      setSendingTransaction(false)
    }
  }

  const handleDecline = () => {
    setPassword('')
    setSendingTransaction(false)
    setTxErrorMessage('')
    setIsModalOpen(false)
  }

  const handleReject = () => {
    navigate('/dashboard')
  }

  const selectMock = (name) => {
    setSelectedMock(name)
  }

  const passwordChangeHandler = (value) => {
    setPassword(value)
  }

  if (transactionId && !sendingTransaction) {
    const sent = sentOf(state?.request?.data?.txData?.JSONRepresentation)
    const symbol = Transactions.resolveTxSymbol(
      { token_id: sent?.tokenId },
      tokenBalances,
      tokenMap,
    )
    return (
      <PageWrapper className={styles.pageWrapper}>
        <SentScreen
          txid={transactionId.tx_id}
          amount={sent?.amount}
          symbol={symbol}
          address={sent?.address}
          onBack={() => navigate('/dashboard')}
          onView={() =>
            navigate(`/transaction/Mintlayer/${transactionId.tx_id}`)
          }
        />
      </PageWrapper>
    )
  }

  return (
    <PageWrapper className={styles.pageWrapper}>
      <div className={styles.signTransaction}>
        <h1 className={styles.signTxTitle}>Review</h1>

        <div className={styles.signTxContent}>
          {!external_state && process.env.NODE_ENV === 'development' && (
            <div className={styles.mockSelector}>
              {Object.keys(MOCKS).map((key) => {
                return (
                  <div
                    key={key}
                    onClick={() => selectMock(key)}
                    title={key}
                    className={selectedMock === key ? 'active' : ''}
                    aria-pressed={selectedMock === key}
                  >
                    {key}
                  </div>
                )
              })}
            </div>
          )}

          {state?.request?.data?.txData?.JSONRepresentation && (
            <SignTransaction.TransactionSummary
              jsonRepresentation={state.request.data.txData.JSONRepresentation}
              intent={state.request.data.txData.intent}
              ownAddresses={ownAddresses}
              technicalDetails={
                <SignTransaction.InternalTransactionPreview data={state} />
              }
              rawJsonNode={<SignTransaction.JsonPreview data={state} />}
              walletFee={walletFee}
            />
          )}

          {!state?.request?.data?.txData?.JSONRepresentation && (
            <Error error="No pending transaction to sign." />
          )}
        </div>

        <div className={styles.footer}>
          <Button
            onClickHandle={handleApprove}
            extraStyleClasses={extraButtonStyles}
            disabled={
              !state?.request?.data?.txData?.JSONRepresentation || !blockHeight
            }
            dataTestId="review-confirm"
          >
            {blockHeight ? 'Confirm & send' : 'Waiting for the network…'}
          </Button>
          <TextLink
            label="Decline"
            onClick={handleReject}
            dataTestId="review-decline"
          />
        </div>
      </div>

      <BeSheet
        open={isModalOpen}
        onClose={sendingTransaction ? keepOpen : handleDecline}
        title={
          hasPasskey && !usePasswordEntry
            ? 'Confirm with this device'
            : 'Confirm with your password'
        }
      >
        <div
          className={styles.sheet}
          data-testid="ml-password-sheet"
        >
          {hasPasskey && !usePasswordEntry ? (
            <p className={styles.passkeyHint}>
              Confirm with this device (biometrics or screen lock).
            </p>
          ) : (
            <Input
              password
              value={password}
              onChangeHandle={(event) =>
                passwordChangeHandler(event.target.value)
              }
              placeholder="Enter your password"
              validity={txErrorMessage ? 'invalid' : null}
              focus
            />
          )}
          <p
            className={styles.error}
            role={txErrorMessage ? 'alert' : undefined}
            data-testid="review-error"
          >
            {txErrorMessage}
          </p>
          <div className={styles.modalButtons}>
            <Button
              onClickHandle={handleDecline}
              extraStyleClasses={extraButtonStyles}
              disabled={sendingTransaction}
              alternate
            >
              Cancel
            </Button>
            <Button
              onClickHandle={() =>
                handleModalSubmit({
                  usePasskey: hasPasskey && !usePasswordEntry,
                })
              }
              extraStyleClasses={extraButtonStyles}
              disabled={sendingTransaction}
              dataTestId="review-send"
            >
              {sendingTransaction ? 'Sending…' : 'Send'}
            </Button>
          </div>
        </div>
      </BeSheet>
    </PageWrapper>
  )
}
export default SignTransactionPage
