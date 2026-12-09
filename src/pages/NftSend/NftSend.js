import { useContext, useMemo, useState } from 'react'
import { Navigate, useParams } from 'react-router'

import {
  AddressInput,
  FeeNotice,
  FlowPill,
  StepScreen,
} from '@ComposedComponents'
import { PageWrapper } from '@BasicComponents'
import { useFeeQuote } from '@Hooks'
import { AccountContext, MintlayerContext, SettingsContext } from '@Contexts'
import { BuildError, ML, Send, Staking } from '@Helpers'

import styles from './NftSend.module.css'

const NFT_STEPS = 2

const NftSendPage = () => {
  const { accountID } = useContext(AccountContext)
  const { tokenId } = useParams()
  const { client, utxos, nftInitialUtxos, nftData } =
    useContext(MintlayerContext)
  const { networkType } = useContext(SettingsContext)
  const [address, setAddress] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  const nftUtxos = useMemo(() => {
    const outpointKey = ({ outpoint }) =>
      `${outpoint.source_id}:${outpoint.index}`
    const selectedKeys = new Set(utxos.map(outpointKey))
    return [
      ...utxos,
      ...nftInitialUtxos.filter((utxo) => !selectedKeys.has(outpointKey(utxo))),
    ]
  }, [utxos, nftInitialUtxos])

  const nft = nftData.find((item) => item.token_id === tokenId)
  const to = address.trim()
  const check = Send.checkRecipient(
    address,
    (value) => ML.isMlAddressValid(value, networkType),
    'Mintlayer',
  )

  const build = () =>
    client.buildTransaction({
      type: 'Transfer',
      params: {
        to,
        amount: 1,
        token_id: tokenId,
        token_details: { ...nft?.data, number_of_decimals: 0 },
      },
      opts: { withUTXO: nftUtxos },
    })

  const quote = useFeeQuote({
    enabled: Boolean(client) && check.valid,
    request: `${tokenId}:${to}:${nftUtxos.length}:${Boolean(nft)}`,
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

  const notice = quote.error || submitError
  const canReview =
    check.valid && quote.fee !== null && !quote.loading && !submitting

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
        total={NFT_STEPS}
        current={1}
        title="Send NFT"
        actionLabel={submitting ? 'Preparing…' : 'Review'}
        actionDisabled={!canReview}
        onSubmit={review}
        dataTestId="nft-send-step"
      >
        <FlowPill
          label="NFT"
          dataTestId="nft-send-item"
        >
          {nft?.data?.name?.string || Staking.shortenId(tokenId, 10, 4)}
        </FlowPill>

        <AddressInput
          id="nft-recipient"
          label="Recipient address"
          value={address}
          onChange={setAddress}
          placeholder="Paste the address"
          message={check.message}
          pasteTestId="nft-paste"
          errorTestId="nft-recipient-error"
        />

        <FeeNotice
          fee={Send.feeText({ ...quote, symbol: 'ML' })}
          notice={notice}
          feeTestId="nft-fee"
          noticeTestId="nft-send-error"
        />
      </StepScreen>
    </PageWrapper>
  )
}

export default NftSendPage
