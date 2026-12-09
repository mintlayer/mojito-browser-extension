import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

import { AccountContext, MintlayerContext, SettingsContext } from '@Contexts'

import NftSendPage from './NftSend'

const NFT_ID =
  'tmltk1jzgup986mh3x9n5024svm4wtuf2qp5vedlgy5632wah0pjffwhpqgsvmuq'
const RECIPIENT = 'tmt1q8kuuc9d5t0cd478p9t6rlfql6h0tjp38vsru0cf'
const COIN = { outpoint: { source_id: 'aa', index: 0 } }
const NFT_UTXO = { outpoint: { source_id: 'bb', index: 1 } }
const NFT = {
  token_id: NFT_ID,
  data: { name: { hex: '', string: 'VespaDog' }, ticker: { string: 'VED' } },
}

const built = { JSONRepresentation: { fee: { decimal: '0.373' } } }
let location

const Where = () => {
  location = useLocation()
  return null
}

const pageOf = ({
  client,
  accountID = 'account-1',
  nftData = [NFT],
  utxos = [COIN],
  nftInitialUtxos = [NFT_UTXO, COIN],
} = {}) => (
  <AccountContext.Provider value={{ accountID }}>
    <SettingsContext.Provider value={{ networkType: 'testnet' }}>
      <MintlayerContext.Provider
        value={{ client, utxos, nftInitialUtxos, nftData }}
      >
        <MemoryRouter initialEntries={[`/wallet/${NFT_ID}/nft/${NFT_ID}/send`]}>
          <Routes>
            <Route
              path="/wallet/:coinType/nft/:tokenId/send"
              element={<NftSendPage />}
            />
            <Route
              path="*"
              element={<Where />}
            />
          </Routes>
        </MemoryRouter>
      </MintlayerContext.Provider>
    </SettingsContext.Provider>
  </AccountContext.Provider>
)

const renderPage = (options) => render(pageOf(options))

const clientWith = (overrides = {}) => ({
  buildTransaction: jest.fn().mockResolvedValue(built),
  buildTransferNft: jest.fn().mockResolvedValue(built),
  signTransaction: jest.fn().mockResolvedValue(undefined),
  ...overrides,
})

const recipient = () => screen.getByTestId('nft-recipient')
const review = () => screen.getByTestId('step-continue')
const notice = () => screen.getByTestId('nft-send-error')
const fee = () => screen.getByTestId('nft-fee')

beforeEach(() => {})

test('asks where the NFT goes', () => {
  renderPage({ client: clientWith() })

  expect(screen.getByRole('heading', { name: 'Send NFT' })).toBeVisible()
  expect(screen.getByLabelText('Step 1 of 2')).toBeInTheDocument()
  expect(screen.getByTestId('nft-send-item')).toHaveTextContent('NFTVespaDog')
  expect(screen.getByLabelText('Recipient address')).toHaveValue('')
  expect(fee()).toHaveTextContent('Network fee —')
  expect(fee()).toHaveAttribute('aria-live', 'polite')
  expect(review()).toBeDisabled()
})

test('turns away an address that is not Mintlayer’s', () => {
  const client = clientWith()
  renderPage({ client })

  fireEvent.change(recipient(), {
    target: { value: 'tb1q5dh2dpel6vmarmpc678assqhzgjguga00ggc7y' },
  })

  expect(screen.getByTestId('nft-recipient-error')).toHaveTextContent(
    "This doesn't look like a Mintlayer address",
  )
  expect(client.buildTransaction).not.toHaveBeenCalled()
})

test('quotes the fee with its own coins and NFT, then hands it to signing', async () => {
  const client = clientWith()
  renderPage({ client })

  fireEvent.change(recipient(), { target: { value: ` ${RECIPIENT} ` } })
  await waitFor(() => expect(fee()).toHaveTextContent('Network fee ≈ 0.373 ML'))
  expect(client.buildTransaction).toHaveBeenCalledWith({
    type: 'Transfer',
    params: {
      to: RECIPIENT,
      amount: 1,
      token_id: NFT_ID,
      token_details: { ...NFT.data, number_of_decimals: 0 },
    },
    opts: { withUTXO: [COIN, NFT_UTXO] },
  })

  await act(async () => {
    fireEvent.click(review())
  })
  expect(client.signTransaction).toHaveBeenCalledWith(built)
})

test('sends an NFT the wallet has not described yet from its own coins', async () => {
  const client = clientWith()
  renderPage({ client, nftData: [] })

  expect(screen.getByTestId('nft-send-item')).toHaveTextContent(
    'NFTtmltk1jzgu…vmuq',
  )
  fireEvent.change(recipient(), { target: { value: RECIPIENT } })
  await waitFor(() => expect(fee()).toHaveTextContent('≈ 0.373 ML'))

  expect(client.buildTransaction).toHaveBeenCalledWith({
    type: 'Transfer',
    params: {
      to: RECIPIENT,
      amount: 1,
      token_id: NFT_ID,
      token_details: { number_of_decimals: 0 },
    },
    opts: { withUTXO: [COIN, NFT_UTXO] },
  })
  expect(client.buildTransferNft).not.toHaveBeenCalled()
})

test('never lets the SDK pick coins a transaction on its way already spends', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const client = clientWith({
    buildTransaction: jest
      .fn()
      .mockRejectedValue(new Error('Not enough token UTXOs')),
  })
  renderPage({ client, utxos: [], nftInitialUtxos: [] })

  fireEvent.change(recipient(), { target: { value: RECIPIENT } })
  await waitFor(() =>
    expect(client.buildTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ opts: { withUTXO: [] } }),
    ),
  )
  expect(client.buildTransferNft).not.toHaveBeenCalled()
  await waitFor(() => expect(review()).toBeDisabled())
})

test('says why the fee could not be worked out', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const client = clientWith({
    buildTransaction: jest
      .fn()
      .mockRejectedValue(
        new Error(
          'Not enough coin UTXOs: required 37300000000 atoms (outputs + fee), selected 0',
        ),
      ),
  })
  renderPage({ client })

  fireEvent.change(recipient(), { target: { value: RECIPIENT } })
  await waitFor(() =>
    expect(notice()).toHaveTextContent('Insufficient balance'),
  )
  expect(review()).toBeDisabled()
  expect(console.error).toHaveBeenCalledWith(
    'Fee calculation failed:',
    expect.any(Error),
  )
  console.error.mockRestore()
})

test('says why the NFT could not be handed to signing', async () => {
  let fail
  const client = clientWith({
    signTransaction: jest.fn(
      () => new Promise((_resolve, reject) => (fail = reject)),
    ),
  })
  renderPage({ client })

  fireEvent.change(recipient(), { target: { value: RECIPIENT } })
  await waitFor(() => expect(review()).toBeEnabled())
  await act(async () => {
    fireEvent.click(review())
  })
  expect(review()).toHaveTextContent('Preparing…')

  await act(async () => fail(new Error('Gone stale')))
  expect(notice()).toHaveTextContent('Gone stale')
  expect(review()).toHaveTextContent('Review')
})

test('sends a locked-out visitor to the dashboard', () => {
  renderPage({ client: clientWith(), accountID: '' })

  expect(location.pathname).toBe('/dashboard')
})

test('waits for the SDK client, then quotes the fee', async () => {
  const view = renderPage({ client: null })

  fireEvent.change(recipient(), { target: { value: RECIPIENT } })
  expect(fee()).toHaveTextContent('Network fee —')

  const client = clientWith()
  view.rerender(pageOf({ client }))
  await waitFor(() => expect(fee()).toHaveTextContent('Network fee ≈ 0.373 ML'))
  expect(client.buildTransaction).toHaveBeenCalledTimes(1)
})
