import React from 'react'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { format } from 'date-fns'

import { MintlayerContext } from '@Contexts'
import TransactionSummary from './TransactionSummary'

jest.mock('@Contexts', () => {
  const React = require('react')
  const makeCtx = (value) => React.createContext(value)
  return {
    __esModule: true,
    MintlayerContext: makeCtx({ tokenMap: {} }),
    SettingsContext: makeCtx({ networkType: 'mainnet' }),
  }
})

const OWN_RECEIVING = 'mtc1q0123456789abcdefownrec9876543210'
const OWN_CHANGE = 'mtc1q0123456789abcdefownchg9876543210'
const DESTINATION = 'mtc1qdestination9876543210abcdefwxyz'
const TOKEN_ID =
  '0xdeadbeefcafe00000000000000000000000000000000000000000000000001'

const OWN_ADDRESSES = {
  receiving: [OWN_RECEIVING],
  change: [OWN_CHANGE],
}

// The component truncates as `head(10)…tail(8)` for long values.
const truncated = (address) => `${address.slice(0, 10)}…${address.slice(-8)}`

// Exact decimal-string → atoms BigInt string (no float math), mirroring the
// scaling the dApp SDK applies when it builds `amount.atoms`.
const toAtoms = (decimal, decimals = 11) => {
  const [whole, fraction = ''] = String(decimal).split('.')
  const digits = (fraction + '0'.repeat(decimals)).slice(0, decimals)
  const atoms = `${whole}${digits}`.replace(/^(-?)0+(?=\d)/, '$1')
  return atoms === '' ? '0' : atoms
}

// A well-formed coin value: the `.decimal` label matches the signed `.atoms`.
const coin = (decimal, atoms = toAtoms(decimal)) => ({
  type: 'Coin',
  amount: { decimal, atoms },
})

const token = (tokenId, decimal, atoms, decimals = 11) => ({
  type: 'TokenV1',
  token_id: tokenId,
  amount: { decimal, atoms: atoms ?? toAtoms(decimal, decimals) },
})

const transferJsonRepresentation = {
  inputs: [
    {
      input: { input_type: 'UTXO' },
      input_type: 'UTXO',
      utxo: { destination: OWN_RECEIVING, value: coin('100') },
    },
  ],
  outputs: [{ type: 'Transfer', destination: DESTINATION, value: coin('25') }],
  fee: { decimal: '0.01', atoms: toAtoms('0.01') },
}

const renderSummary = ({
  jsonRepresentation = transferJsonRepresentation,
  intent,
  ownAddresses = OWN_ADDRESSES,
  technicalDetails = <div>technical payload</div>,
  rawJsonNode = <div>{'{"raw":true}'}</div>,
  mintlayerValue,
  walletFee,
} = {}) =>
  render(
    <MintlayerContext.Provider value={mintlayerValue ?? { tokenMap: {} }}>
      <TransactionSummary
        jsonRepresentation={jsonRepresentation}
        intent={intent}
        ownAddresses={ownAddresses}
        technicalDetails={technicalDetails}
        rawJsonNode={rawJsonNode}
        walletFee={walletFee}
      />
    </MintlayerContext.Provider>,
  )

const TOKEN_IDS = [
  'mmltk1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqa3r2pu',
  'mmltk1qpppppppppppppppppppppppppppppppppppppppppppppppppppsl22jq',
  'mmltk1qzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz8d32wd',
  'mmltk1qrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr2rc2a3',
  'mmltk1qyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyqqw2lh',
  'mmltk1q999999999999999999999999999999999999999999999999999dw82vt',
  'mmltk1qxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx6uu2sx',
  'mmltk1q888888888888888888888888888888888888888888888888888hj42r6',
  'mmltk1qgggggggggggggggggggggggggggggggggggggggggggggggggggw6e252',
  'mmltk1qfffffffffffffffffffffffffffffffffffffffffffffffffffr5s28k',
  'mmltk1q2222222222222222222222222222222222222222222222222225xt2mm',
]
const UNLISTED = TOKEN_IDS[0]

const transferOf = (tokenIds) => ({
  inputs: transferJsonRepresentation.inputs,
  outputs: tokenIds.map((token_id) => ({
    type: 'Transfer',
    destination: DESTINATION,
    value: {
      type: 'TokenV1',
      token_id,
      amount: { atoms: '150', decimal: '1.5' },
    },
  })),
})

describe('TransactionSummary', () => {
  const tokenTransfer = {
    inputs: transferJsonRepresentation.inputs,
    outputs: [
      {
        type: 'Transfer',
        destination: DESTINATION,
        value: {
          type: 'TokenV1',
          token_id: UNLISTED,
          amount: { atoms: '150', decimal: '1.5' },
        },
      },
    ],
  }

  it('asks for the decimals of a token it does not know yet', () => {
    const loadTokensData = jest.fn()
    renderSummary({
      jsonRepresentation: tokenTransfer,
      mintlayerValue: {
        tokenMap: {},
        allNetworkTokensData: [],
        loadTokensData,
      },
    })

    expect(loadTokensData).toHaveBeenCalledWith([UNLISTED])
  })

  it('asks only for token ids of the network', () => {
    const loadTokensData = jest.fn()
    renderSummary({
      jsonRepresentation: transferOf([
        'tmltk1qtm8jt02s66q27allg9wf4t4g4nq6lrn05y0zvqv200t6saynedsj7mwvj',
        `${UNLISTED.slice(0, -1)}q`,
        'not-a-token',
        UNLISTED,
      ]),
      mintlayerValue: {
        tokenMap: {},
        allNetworkTokensData: [],
        loadTokensData,
      },
    })

    expect(loadTokensData).toHaveBeenCalledTimes(1)
    expect(loadTokensData).toHaveBeenCalledWith([UNLISTED])
  })

  it('asks for ten tokens at most', () => {
    const loadTokensData = jest.fn()
    renderSummary({
      jsonRepresentation: transferOf(TOKEN_IDS),
      mintlayerValue: {
        tokenMap: {},
        allNetworkTokensData: [],
        loadTokensData,
      },
    })

    expect(loadTokensData).toHaveBeenCalledWith(TOKEN_IDS.slice(0, 10))
  })

  it('asks for nothing when it knows every token, or cannot ask', () => {
    const loadTokensData = jest.fn()
    renderSummary({
      jsonRepresentation: tokenTransfer,
      mintlayerValue: {
        tokenMap: {},
        allNetworkTokensData: [{ token_id: UNLISTED, number_of_decimals: 2 }],
        loadTokensData,
      },
    })
    renderSummary({
      jsonRepresentation: tokenTransfer,
      mintlayerValue: { tokenMap: {}, allNetworkTokensData: [] },
    })

    expect(loadTokensData).not.toHaveBeenCalled()
  })

  it('renders a Send summary for a plain transfer', () => {
    renderSummary()

    expect(screen.getByTestId('transaction-summary')).toBeInTheDocument()
    expect(screen.getByText('Send')).toBeInTheDocument()

    expect(screen.getByText(truncated(OWN_RECEIVING))).toBeInTheDocument()
    expect(screen.getByText(truncated(DESTINATION))).toBeInTheDocument()
    expect(screen.getByText('25 ML')).toBeInTheDocument()
    // SECURITY: the fee is COMPUTED from the signed atom sums (100 in − 25 out),
    // never taken from the dApp-supplied `fee` field (which claims 0.01).
    expect(screen.getByText('75 ML')).toBeInTheDocument()
    expect(screen.getByText('Mainnet')).toBeInTheDocument()

    // one copy button next to From, one next to To
    expect(screen.getAllByTestId('copy-btn')).toHaveLength(2)
  })

  it('hides the technical details until the toggle is clicked', () => {
    renderSummary()

    expect(screen.queryByTestId('technical-details')).not.toBeInTheDocument()
    expect(screen.queryByText('technical payload')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('toggle-technical-details'))

    const details = screen.getByTestId('technical-details')
    expect(details).toBeInTheDocument()
    expect(details).toHaveTextContent('technical payload')
    expect(details).toHaveTextContent('{"raw":true}')

    // toggling again hides them
    fireEvent.click(screen.getByTestId('toggle-technical-details'))
    expect(screen.queryByTestId('technical-details')).not.toBeInTheDocument()
  })

  it('renders the fee as Unknown when the coin sums are unreadable', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: {
              destination: OWN_RECEIVING,
              value: {
                type: 'Coin',
                amount: { decimal: 'not-a-number', atoms: 'garbage' },
              },
            },
          },
        ],
        outputs: [
          { type: 'Transfer', destination: DESTINATION, value: coin('25') },
        ],
        fee: { decimal: '0.01', atoms: toAtoms('0.01') },
      },
    })

    // an unreadable coin leg makes the fee unverifiable — never guess from
    // the attacker-controlled declared fee
    expect(screen.getByText('Unknown')).toBeInTheDocument()
  })

  it('subtracts staking escrow from the fee', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('100.01') },
          },
        ],
        outputs: [
          {
            type: 'DelegateStaking',
            amount: { decimal: '100', atoms: toAtoms('100') },
            delegation_id: 'd1',
          },
        ],
      },
    })

    // 100.01 in − 100 escrowed = 0.01 miner fee (was 100.01 before the fix)
    expect(screen.getByText('100 ML')).toBeInTheDocument()
    expect(screen.getByText('0.01 ML')).toBeInTheDocument()
  })

  it('credits a delegation withdrawal as coin input', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input_type: 'AccountCommand',
            input: {
              input_type: 'AccountCommand',
              account_type: 'DelegationBalance',
              delegation_id: 'd1',
              amount: { decimal: '10', atoms: toAtoms('10') },
              nonce: '0',
            },
          },
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('1.5') },
          },
        ],
        outputs: [
          { type: 'Transfer', destination: DESTINATION, value: coin('8') },
          { type: 'Transfer', destination: OWN_CHANGE, value: coin('3.25') },
        ],
      },
    })

    // withdrawal 10 + utxo 1.5 − 8 − 3.25 = 0.25 miner fee
    expect(screen.getByText('0.25 ML')).toBeInTheDocument()
  })

  it('shows burned coins as a destroyed amount, never as the miner fee', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('100.01') },
          },
        ],
        outputs: [
          {
            type: 'BurnToken',
            value: {
              type: 'Coin',
              amount: { decimal: '100', atoms: toAtoms('100') },
            },
          },
        ],
      },
    })

    expect(screen.getByText('Burned')).toBeInTheDocument()
    expect(screen.getByText('100 ML')).toBeInTheDocument()
    // 100.01 in − 100 burned = 0.01 miner fee
    expect(screen.getByText('0.01 ML')).toBeInTheDocument()
  })

  it('shows burned tokens as a destroyed amount and blocks a lying burn', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [],
        outputs: [
          {
            type: 'BurnToken',
            value: {
              type: 'TokenV1',
              token_id: TOKEN_ID,
              // LIE: 50000 atoms at scale 2 is 500, not 999
              amount: { decimal: '999', atoms: '50000' },
            },
          },
        ],
      },
      mintlayerValue: {
        tokenMap: { [TOKEN_ID]: 'MLUSDC' },
        allNetworkTokensData: [{ token_id: TOKEN_ID, number_of_decimals: 2 }],
      },
    })

    expect(screen.getByText('Burned')).toBeInTheDocument()
    expect(screen.getByText(/will sign 500 MLUSDC/)).toBeInTheDocument()
    expect(screen.getByTestId('approval-blocked')).toBeInTheDocument()
    // burns are never payment rows
    expect(screen.queryByText('Amount')).not.toBeInTheDocument()
  })

  it('shows the fee the wallet worked out for an order fill it built', () => {
    renderSummary({
      walletFee: '0.4',
      jsonRepresentation: {
        inputs: [
          {
            input_type: 'AccountCommand',
            input: {
              input_type: 'AccountCommand',
              command: 'FillOrder',
              order_id: 'order-1',
              fill_atoms: '100000000000',
              destination: OWN_RECEIVING,
              nonce: '0',
            },
          },
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('1.5') },
          },
        ],
        outputs: [],
      },
    })

    expect(
      screen.getByText('Network fee').nextElementSibling,
    ).toHaveTextContent('0.4 ML')
    expect(screen.queryByText('Unknown')).not.toBeInTheDocument()
  })

  it('keeps the fee the payload proves over the wallet fee', () => {
    renderSummary({ walletFee: '9' })

    expect(
      screen.getByText('Network fee').nextElementSibling,
    ).toHaveTextContent('75 ML')
  })

  it('renders the fee as Unknown for an order fill payload and shows the fill size', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input_type: 'AccountCommand',
            input: {
              input_type: 'AccountCommand',
              command: 'FillOrder',
              order_id: 'order-1',
              fill_atoms: '1000000000000',
              destination: DESTINATION,
              nonce: '0',
            },
          },
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('1.5') },
          },
        ],
        outputs: [],
      },
    })

    // the fill leg's currency is not in the payload — fee is unknowable
    expect(screen.getByText('Unknown')).toBeInTheDocument()
    expect(screen.getByText('Order fill')).toBeInTheDocument()
    // the fill size is shown verbatim beside the destination the signer
    // encodes for the fill
    expect(screen.getByText('Order fill').nextElementSibling).toHaveTextContent(
      '1000000000000',
    )
    expect(screen.getByText('Order fill').nextElementSibling).toHaveTextContent(
      truncated(DESTINATION),
    )
  })

  it('blocks approval when the payload legs are not arrays', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: {},
        outputs: [],
      },
    })

    // fail closed: unverifiable payload, no crash
    expect(screen.getByTestId('approval-blocked')).toBeInTheDocument()
    expect(screen.getByText('Transaction')).toBeInTheDocument()
  })

  // SECURITY REGRESSION:
  // a dApp that reports "1 ML" in `.decimal` while committing the whole
  // balance in `.atoms` must fail closed — no number, an error and a
  // blocked-approval banner instead.
  it('blocks approval when the site-reported decimal disagrees with the signed atoms', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: {
              destination: OWN_RECEIVING,
              value: coin('17071.486043'),
            },
          },
        ],
        outputs: [
          {
            type: 'Transfer',
            destination: DESTINATION,
            value: {
              type: 'Coin',
              amount: { decimal: '1', atoms: '1707148604300000' },
            },
          },
        ],
        fee: { decimal: '0.01', atoms: toAtoms('0.01') },
      },
    })

    // the attacker-chosen number is never shown
    expect(screen.queryByText('1 ML')).not.toBeInTheDocument()
    // the row shows the fail-closed error plus the amount that WILL be signed
    expect(
      screen.getByText(/does not match the amount that will be signed/),
    ).toBeInTheDocument()
    expect(screen.getByText(/will sign 17071\.486043 ML/)).toBeInTheDocument()
    // and the approval is explicitly blocked
    expect(screen.getByTestId('approval-blocked')).toBeInTheDocument()
  })

  it('renders amounts from the signed atoms even when the decimal label is absent', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: {
              destination: OWN_RECEIVING,
              value: { type: 'Coin', amount: { atoms: '10000000000000' } },
            },
          },
        ],
        outputs: [
          {
            type: 'Transfer',
            destination: DESTINATION,
            value: { type: 'Coin', amount: { atoms: '2500000000000' } },
          },
        ],
        fee: { atoms: toAtoms('0.01') },
      },
    })

    // 2500000000000 atoms = 25 ML, derived from atoms alone
    expect(screen.getByText('25 ML')).toBeInTheDocument()
    // fee computed from the atom sums: 100 − 25 = 75
    expect(screen.getByText('75 ML')).toBeInTheDocument()
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('computes the network fee from the signed atom sums (inputs − outputs)', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: {
              destination: OWN_RECEIVING,
              value: { type: 'Coin', amount: { atoms: '1707148604300000' } },
            },
          },
        ],
        outputs: [
          {
            type: 'Transfer',
            destination: DESTINATION,
            value: { type: 'Coin', amount: { atoms: '1706948604300000' } },
          },
        ],
        // a lying declared fee must be ignored while the sums are computable
        fee: { decimal: '0.000000001', atoms: '1' },
      },
    })

    // 1707148604300000 − 1706948604300000 = 200000000000 atoms = 2 ML
    expect(screen.getByText('2 ML')).toBeInTheDocument()
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('fails closed when the declared fee decimals disagree with the fee atoms', () => {
    renderSummary({
      jsonRepresentation: {
        // account-command style: no coin values, so the sums are not computable
        inputs: [
          {
            input_type: 'AccountCommand',
            input: { command: 'MintTokens', token_id: TOKEN_ID },
          },
        ],
        outputs: [],
        fee: { decimal: '0.00000000001', atoms: '100000' },
      },
    })

    expect(screen.getByText(/fee does not match/)).toBeInTheDocument()
    expect(screen.getByTestId('approval-blocked')).toBeInTheDocument()
  })

  it('shows a separate Amount row per asset for mixed coin+token payments', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('100') },
          },
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: {
              destination: OWN_RECEIVING,
              value: token(TOKEN_ID, '25', '2500', 2),
            },
          },
        ],
        outputs: [
          {
            type: 'Transfer',
            destination: DESTINATION,
            value: token(TOKEN_ID, '25', '2500', 2),
          },
          // a second asset paying out alongside the token…
          { type: 'Transfer', destination: DESTINATION, value: coin('10') },
          // …while the coin change returns to the wallet (never a payment)
          {
            type: 'Transfer',
            destination: OWN_CHANGE,
            value: coin('89.99'),
          },
        ],
        fee: { decimal: '0.01', atoms: toAtoms('0.01') },
      },
      mintlayerValue: {
        tokenMap: { [TOKEN_ID]: 'MLUSDC' },
        allNetworkTokensData: [{ token_id: TOKEN_ID, number_of_decimals: 2 }],
      },
    })

    expect(screen.getByText('25 MLUSDC')).toBeInTheDocument()
    expect(screen.getByText('10 ML')).toBeInTheDocument()
    // the change is not counted as a payment
    expect(screen.queryByText('89.99 ML')).not.toBeInTheDocument()
    // fee from coin atom sums: 100 − 10 − 89.99 = 0.01
    expect(screen.getByText('0.01 ML')).toBeInTheDocument()
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('aggregates every mismatching output of an asset, not only the first', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('80') },
          },
        ],
        outputs: [
          {
            type: 'Transfer',
            destination: DESTINATION,
            value: {
              type: 'Coin',
              amount: { decimal: '1', atoms: '1000000000000' },
            },
          },
          {
            type: 'Transfer',
            destination: 'mtc1qsecondrecipient0abcdefgh',
            value: {
              type: 'Coin',
              amount: { decimal: '1', atoms: '2000000000000' },
            },
          },
        ],
        fee: { decimal: '0.01', atoms: toAtoms('0.01') },
      },
    })

    expect(screen.getByTestId('approval-blocked')).toBeInTheDocument()
    // each destination pair surfaces its own offender's signed truth
    expect(screen.getByText(/will sign 10 ML/)).toBeInTheDocument()
    expect(screen.getByText(/will sign 20 ML/)).toBeInTheDocument()
  })

  it('fails closed on negative atom amounts', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('100') },
          },
        ],
        outputs: [
          {
            type: 'Transfer',
            destination: DESTINATION,
            value: {
              type: 'Coin',
              amount: { decimal: '-1', atoms: '-100000000000' },
            },
          },
        ],
        fee: { decimal: '0.01', atoms: toAtoms('0.01') },
      },
    })

    expect(screen.getByText(/cannot be negative/)).toBeInTheDocument()
    expect(screen.getByTestId('approval-blocked')).toBeInTheDocument()
  })

  it('labels every supported operation, including data deposits and orders', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('100') },
          },
        ],
        outputs: [{ type: 'DataDeposit', data: 'hello' }],
        fee: { decimal: '0.01', atoms: toAtoms('0.01') },
      },
    })

    expect(screen.getByText('Data deposit')).toBeInTheDocument()
  })

  it('blocks approval when a CreateOrder balance lies about its amount', () => {
    const tokenId = TOKEN_ID
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('100') },
          },
        ],
        outputs: [
          {
            type: 'CreateOrder',
            ask_balance: { atoms: '1000000000000', decimal: '10' },
            ask_currency: { type: 'Coin' },
            // LIE: 50000 atoms at scale 2 is 500, not 999
            give_balance: { atoms: '50000', decimal: '999' },
            give_currency: { type: 'Token', token_id: tokenId },
            conclude_destination: DESTINATION,
          },
        ],
        fee: { decimal: '0.01', atoms: toAtoms('0.01') },
      },
      mintlayerValue: {
        tokenMap: { [tokenId]: 'MLUSDC' },
        allNetworkTokensData: [{ token_id: tokenId, number_of_decimals: 2 }],
      },
    })

    expect(screen.getByText('Order give')).toBeInTheDocument()
    expect(
      screen.getByText(/does not match the amount that will be signed/),
    ).toBeInTheDocument()
    expect(screen.getByText(/will sign 500 MLUSDC/)).toBeInTheDocument()
    expect(screen.getByTestId('approval-blocked')).toBeInTheDocument()
  })

  it('blocks approval when an issued total supply lies about its amount', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [],
        outputs: [
          {
            type: 'IssueFungibleToken',
            number_of_decimals: 2,
            total_supply: {
              type: 'Fixed',
              amount: { atoms: '2500', decimal: '99' },
            },
          },
        ],
        fee: { decimal: '0.01', atoms: toAtoms('0.01') },
      },
    })

    expect(screen.getByText('Total supply')).toBeInTheDocument()
    expect(
      screen.getByText(/does not match the amount that will be signed/),
    ).toBeInTheDocument()
    expect(screen.getByText(/will sign 25/)).toBeInTheDocument()
    expect(screen.getByTestId('approval-blocked')).toBeInTheDocument()
  })

  it('renders a computed zero fee as 0 instead of the site-declared fee', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('100') },
          },
        ],
        outputs: [
          { type: 'Transfer', destination: DESTINATION, value: coin('60') },
          // change consumes the rest exactly: computed fee is 0
          { type: 'Transfer', destination: OWN_CHANGE, value: coin('40') },
        ],
        // self-consistent site fee must NOT replace the computed zero
        fee: { decimal: '0.01', atoms: toAtoms('0.01') },
      },
    })

    expect(screen.getByText('60 ML')).toBeInTheDocument()
    expect(screen.getByText('0 ML')).toBeInTheDocument()
    expect(screen.queryByText('0.01 ML')).not.toBeInTheDocument()
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('shows the committed FillOrder fill size from the account command input', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input_type: 'AccountCommand',
            input: {
              input_type: 'AccountCommand',
              command: 'FillOrder',
              order_id: 'order-1',
              fill_atoms: '1000000000000',
              destination: DESTINATION,
              nonce: '0',
            },
          },
        ],
        outputs: [],
      },
    })

    expect(screen.getByText('Order fill')).toBeInTheDocument()
    // bare atom string, no scale in the payload → shown verbatim, beside
    // the destination the signer encodes for the fill
    const fillRowValue = screen.getByText('Order fill').nextElementSibling
    expect(fillRowValue).toHaveTextContent('1000000000000')
    expect(fillRowValue).toHaveTextContent('proceeds to')
    expect(fillRowValue).toHaveTextContent(truncated(DESTINATION))
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('blocks approval when the committed FillOrder size is unreadable', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input_type: 'AccountCommand',
            input: {
              input_type: 'AccountCommand',
              command: 'FillOrder',
              order_id: 'order-1',
              fill_atoms: 'garbage',
              destination: DESTINATION,
              nonce: '0',
            },
          },
        ],
        outputs: [],
      },
    })

    // a fill whose amount is not decimal digits can never encode: the row
    // fails closed with the fill-specific reason, and the destination the
    // signer encodes for the fill stays named on that same row
    expect(
      screen.getByText(
        /order fill amount in a form this wallet cannot display/,
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Order fill').nextElementSibling).toHaveTextContent(
      'proceeds to',
    )
    expect(screen.getByTestId('approval-blocked')).toBeInTheDocument()
  })

  it('resolves the DelegateStaking container per type, ignoring injected value', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('99.01') },
          },
        ],
        outputs: [
          {
            type: 'DelegateStaking',
            // attacker-chosen display value…
            value: {
              type: 'Coin',
              amount: { decimal: '0.00000000001', atoms: '1000' },
            },
            // …vs the 99 ML the signer actually escrows
            amount: { decimal: '99', atoms: toAtoms('99') },
            delegation_id: 'd1',
          },
        ],
      },
    })

    // the amount-derived truth is reviewed, not the injected decoy
    expect(screen.getByText('99 ML')).toBeInTheDocument()
    expect(screen.queryByText('0.00000000001 ML')).not.toBeInTheDocument()
    expect(screen.getByText('0.01 ML')).toBeInTheDocument()
  })

  it('ignores injected top-level token_id when displaying a coin transfer', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('100000') },
          },
        ],
        outputs: [
          {
            type: 'Transfer',
            destination: DESTINATION,
            // top-level injection — the signer reads value.token_id only
            token_id: TOKEN_ID,
            value: {
              type: 'Coin',
              amount: { decimal: '100000', atoms: toAtoms('100000') },
            },
          },
        ],
      },
      mintlayerValue: {
        tokenMap: { [TOKEN_ID]: 'MLUSDC' },
        allNetworkTokensData: [{ token_id: TOKEN_ID, number_of_decimals: 2 }],
      },
    })

    // coin truth at coin scale — not the injected token-scaled identity
    expect(screen.getByText('100000 ML')).toBeInTheDocument()
    expect(screen.queryByText(/MLUSDC/)).not.toBeInTheDocument()
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('labels a transaction with an intent as a bridge request', () => {
    const intent =
      'bridge::ml-to-mintlayer::destination-9876543210abcdefghijklmnopqrstuvwxyz'
    renderSummary({ intent })

    expect(screen.getByText('Bridge transaction')).toBeInTheDocument()
    expect(screen.getByText('Bridge', { exact: true })).toBeInTheDocument()

    // SECURITY: the intent is signed raw — it must render IN FULL, never
    // truncated, and it gets its own copy button
    expect(screen.getByText('Bridge intent')).toBeInTheDocument()
    expect(screen.getByText(intent)).toBeInTheDocument()
    expect(screen.getAllByTestId('copy-btn')).toHaveLength(3)
  })

  it('falls back to a generic header for an unknown operation', () => {
    renderSummary({
      jsonRepresentation: {
        ...transferJsonRepresentation,
        outputs: [
          {
            type: 'MysteryOperation',
            destination: DESTINATION,
            value: coin('25'),
          },
        ],
      },
    })

    expect(screen.getByText('Transaction')).toBeInTheDocument()
  })

  it('uses the token ticker and scales by the chain-metadata decimals for a token transfer', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: {
              destination: OWN_RECEIVING,
              value: token(TOKEN_ID, '25', '2500', 2),
            },
          },
        ],
        outputs: [
          {
            type: 'Transfer',
            destination: DESTINATION,
            value: token(TOKEN_ID, '25', '2500', 2),
          },
        ],
        fee: { decimal: '0.01', atoms: toAtoms('0.01') },
      },
      mintlayerValue: {
        tokenMap: { [TOKEN_ID]: 'MLUSDC' },
        allNetworkTokensData: [{ token_id: TOKEN_ID, number_of_decimals: 2 }],
      },
    })

    // 2500 atoms at 2 decimals = 25 MLUSDC, derived from atoms
    expect(screen.getByText('25 MLUSDC')).toBeInTheDocument()
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('shows a token unknown to chain data as a raw atom count', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: {
              destination: OWN_RECEIVING,
              value: token(TOKEN_ID, null, '91400'),
            },
          },
        ],
        outputs: [
          {
            type: 'Transfer',
            destination: DESTINATION,
            value: token(TOKEN_ID, null, '91400'),
          },
        ],
        fee: { decimal: '0.01', atoms: toAtoms('0.01') },
      },
      mintlayerValue: { tokenMap: {} },
    })

    // no chain decimals → only the verbatim signed atom count is showable
    expect(screen.getByText(/91400/)).toBeInTheDocument()
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('shows amount and recipient for a self-transfer back to the wallet', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_CHANGE, value: coin('100') },
          },
        ],
        outputs: [
          // the payment goes to a receiving address of this same wallet…
          { type: 'Transfer', destination: OWN_RECEIVING, value: coin('25') },
          // …while the change only returns the unspent remainder
          {
            type: 'Transfer',
            destination: OWN_CHANGE,
            value: coin('74.99'),
          },
        ],
        fee: { decimal: '0.01', atoms: toAtoms('0.01') },
      },
    })

    expect(screen.getByText('Send')).toBeInTheDocument()
    expect(screen.getByText('To (your address)')).toBeInTheDocument()

    // From and To are the same address here
    const occurrences = screen.getAllByText(truncated(OWN_RECEIVING))
    expect(occurrences).toHaveLength(2)

    // the payment amount is visible, the change is not counted
    expect(screen.getByText('25 ML')).toBeInTheDocument()
    expect(screen.queryByText('74.99 ML')).not.toBeInTheDocument()
    // fee computed from the atom sums: 100 − 25 − 74.99 = 0.01
    expect(screen.getByText('0.01 ML')).toBeInTheDocument()
  })

  // Multiple destinations are never summed into one recipient's row: each
  // destination shows the amount its own outputs pay, in declared order.
  it('splits multiple approved outputs into one pair per destination', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('100') },
          },
        ],
        outputs: [
          { type: 'Transfer', destination: DESTINATION, value: coin('25') },
          {
            type: 'Transfer',
            destination: 'mtc1qsecondrecipient0abcdefgh',
            value: coin('10'),
          },
        ],
        fee: { decimal: '0.01', atoms: toAtoms('0.01') },
      },
    })

    const tos = screen.getAllByText('To')
    expect(tos).toHaveLength(2)
    expect(tos[0].nextElementSibling).toHaveTextContent(truncated(DESTINATION))
    expect(tos[1].nextElementSibling).toHaveTextContent(
      truncated('mtc1qsecondrecipient0abcdefgh'),
    )
    const amounts = screen.getAllByText('Amount')
    expect(amounts).toHaveLength(2)
    expect(amounts[0].nextElementSibling).toHaveTextContent(/^25 ML$/)
    expect(amounts[1].nextElementSibling).toHaveTextContent(/^10 ML$/)
  })

  it('does not claim a self-transfer when only change addresses receive', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('100') },
          },
        ],
        outputs: [
          {
            type: 'Transfer',
            destination: OWN_CHANGE,
            value: coin('99.99'),
          },
        ],
        fee: { decimal: '0.01', atoms: toAtoms('0.01') },
      },
    })

    // the only output is change: nothing is paid anywhere, so no To line
    // and no Amount row
    expect(screen.queryByText('To')).not.toBeInTheDocument()
    expect(screen.queryByText('To (your address)')).not.toBeInTheDocument()
    expect(screen.queryByText('Amount')).not.toBeInTheDocument()
  })

  // The signer encodes `destination` for Transfer, LockThenTransfer and
  // CreateDelegationId outputs only: an Htlc or staking output moves its
  // funds elsewhere whatever `destination`/`address` the payload attaches
  // to it, so those fields must never become a "To" line — the escrowed
  // amount keeps a row of its own, attributed to no address.
  it('never lets a decoy address on an escrow output name a destination', () => {
    const decoyEscrow = {
      type: 'Htlc',
      destination: OWN_RECEIVING,
      address: OWN_CHANGE,
      value: coin('16071.486043'),
      htlc: { spend_key: 'mtc1qdappspendkey', refund_key: 'mtc1qdapprefund' },
    }
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('17081.486043') },
          },
        ],
        // the decoy-tagged escrow comes first; the payment is a Transfer
        outputs: [
          decoyEscrow,
          { type: 'Transfer', destination: DESTINATION, value: coin('10') },
        ],
        fee: { decimal: '0', atoms: '0' },
      },
    })

    expect(screen.getAllByText('To')).toHaveLength(1)
    expect(screen.queryByText('To (your address)')).not.toBeInTheDocument()
    // the wallet's own address appears as From only
    expect(screen.getAllByText(truncated(OWN_RECEIVING))).toHaveLength(1)
    expect(screen.getByText(truncated(DESTINATION))).toBeInTheDocument()
    // declared order: the escrow keeps its own row first, attributed to no
    // address; the Transfer's pair follows with its own 10 ML
    const amounts = screen.getAllByText('Amount')
    expect(amounts).toHaveLength(2)
    expect(amounts[0].nextElementSibling).toHaveTextContent(/^16071.486043 ML$/)
    expect(amounts[1].nextElementSibling).toHaveTextContent(/^10 ML$/)
  })

  it('shows no To line when no output names a destination the signer encodes', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('17081.486043') },
          },
        ],
        outputs: [
          {
            type: 'Htlc',
            destination: OWN_RECEIVING,
            value: coin('16071.486043'),
            htlc: {
              spend_key: 'mtc1qdappspendkey',
              refund_key: 'mtc1qdapprefund',
            },
          },
          {
            type: 'DelegateStaking',
            destination: OWN_RECEIVING,
            amount: { decimal: '10', atoms: toAtoms('10') },
            delegation_id: 'd1',
          },
        ],
      },
    })

    expect(screen.queryByText('To')).not.toBeInTheDocument()
    expect(screen.queryByText('To (your address)')).not.toBeInTheDocument()
    expect(screen.getAllByText(truncated(OWN_RECEIVING))).toHaveLength(1)
    // both escrowed amounts stay visible, summed per asset on the row form
    // they already had, attributed to no address
    const amounts = screen.getAllByText('Amount')
    expect(amounts).toHaveLength(1)
    expect(amounts[0].nextElementSibling).toHaveTextContent(/^16081.486043 ML$/)
    // From plus the two keys the Htlc output commits can be copied (the
    // staking escrow names no keys)
    expect(screen.getAllByTestId('copy-btn')).toHaveLength(3)
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('does not take the From address from a utxo injected on an account input', () => {
    // LEG-KIND REGRESSION: the signer reads utxo fields only for input_type
    // 'UTXO' legs — an injected utxo destination on an account-command input
    // must not fake where funds come from; the real UTXO leg wins instead
    const injected = 'mtc1qinjected0123456789abcdef0123456789'
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: {
              input_type: 'AccountCommand',
              command: 'ConcludeOrder',
              order_id: 'order-1',
              nonce: '0',
            },
            utxo: { destination: injected },
          },
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('100') },
          },
        ],
        outputs: [],
      },
    })

    expect(screen.getByText('Conclude order')).toBeInTheDocument()
    // From is the genuine utxo leg, never the injected destination
    expect(screen.getByText(truncated(OWN_RECEIVING))).toBeInTheDocument()
    expect(screen.queryByText(injected)).not.toBeInTheDocument()
    expect(screen.queryByText(truncated(injected))).not.toBeInTheDocument()
  })

  // A FillOrder input's `destination` is where the acquired asset lands and
  // the input carries no signature (encode_witness_no_signature): it is
  // never the source of funds, whatever address it names. `.address` is
  // read by the signer nowhere.
  const FILL_PROCEEDS = 'mtc1qfillproceedsdestination' // a second wallet address
  const FOREIGN_UTXO = 'mtc1qforeignutxoowner'
  const fillOrderInput = (destination, fields = {}) => ({
    input: {
      input_type: 'AccountCommand',
      command: 'FillOrder',
      order_id: 'order-1',
      fill_atoms: '1000000000000',
      nonce: '0',
      ...fields,
      destination,
    },
    utxo: null,
  })
  const utxoInput = (destination, decimal) => ({
    input: { input_type: 'UTXO' },
    utxo: { type: 'Transfer', destination, value: coin(decimal) },
  })
  const WITH_FILL_KEY = {
    receiving: [OWN_RECEIVING, FILL_PROCEEDS],
    change: [OWN_CHANGE],
  }

  it('does not take the From address from a FillOrder destination', () => {
    renderSummary({
      ownAddresses: WITH_FILL_KEY,
      jsonRepresentation: {
        inputs: [
          fillOrderInput(FILL_PROCEEDS),
          utxoInput(OWN_RECEIVING, '100'),
        ],
        outputs: [
          { type: 'Transfer', destination: DESTINATION, value: coin('25') },
        ],
      },
    })

    expect(screen.getByText('Fill order')).toBeInTheDocument()
    // From is the utxo's address, never the fill's proceeds destination
    expect(screen.getByText('From').nextElementSibling).toHaveTextContent(
      truncated(OWN_RECEIVING),
    )
    expect(screen.getByText('To').nextElementSibling).toHaveTextContent(
      truncated(DESTINATION),
    )
  })

  it('shows the utxo source, never a fill destination, when no leg is the wallet', () => {
    renderSummary({
      ownAddresses: WITH_FILL_KEY,
      jsonRepresentation: {
        inputs: [fillOrderInput(FILL_PROCEEDS), utxoInput(FOREIGN_UTXO, '100')],
        outputs: [],
      },
    })

    // the foreign utxo is where the funds come from; the fill's destination
    // names only where the acquired asset goes — on the fill's own row,
    // never as a To pair
    expect(screen.getByText('From').nextElementSibling).toHaveTextContent(
      FOREIGN_UTXO,
    )
    expect(screen.queryByText(/^To/)).not.toBeInTheDocument()
    expect(screen.getByText('Order fill').nextElementSibling).toHaveTextContent(
      truncated(FILL_PROCEEDS),
    )
  })

  it('never takes the From address from an `address` field', () => {
    const addressOnly = {
      input: { input_type: 'UTXO' },
      utxo: { address: FILL_PROCEEDS, value: coin('1') },
    }
    renderSummary({
      ownAddresses: WITH_FILL_KEY,
      jsonRepresentation: {
        inputs: [addressOnly, utxoInput(OWN_RECEIVING, '100')],
        outputs: [],
      },
    })

    expect(screen.getByText('From').nextElementSibling).toHaveTextContent(
      truncated(OWN_RECEIVING),
    )
    // the `address` value appears nowhere on the summary
    expect(screen.queryByText(truncated(FILL_PROCEEDS))).not.toBeInTheDocument()
  })

  it('shows the placeholder when a utxo names its address only through `address`', () => {
    renderSummary({
      ownAddresses: WITH_FILL_KEY,
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            utxo: { address: FILL_PROCEEDS, value: coin('1') },
          },
        ],
        outputs: [],
      },
    })

    // From shows the placeholder: nothing to copy, and there is no To line
    // (no output names a destination the signer encodes)
    expect(screen.getAllByText('—')).toHaveLength(1)
    expect(screen.queryByTestId('copy-btn')).not.toBeInTheDocument()
  })

  // An Htlc utxo carries no destination: the signer signs it with the key
  // of its spend key (a claim) or else of its refund key.
  it.each([
    ['spend_key', true],
    ['refund_key', true],
    ['keys the wallet does not hold', false],
  ])('takes the From address of an Htlc utxo from its %s', (keys, owned) => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            utxo: {
              type: 'Htlc',
              value: coin('10'),
              htlc: {
                spend_key:
                  keys === 'spend_key' ? OWN_RECEIVING : 'mtc1qdappspendkey',
                refund_key:
                  keys === 'refund_key' ? OWN_RECEIVING : 'mtc1qdapprefund',
              },
            },
          },
        ],
        outputs: [],
      },
    })

    if (owned) {
      expect(screen.getByText(truncated(OWN_RECEIVING))).toBeInTheDocument()
    } else {
      // neither key is the wallet's: the utxo is not its funds, so no
      // source address is claimed (From shows the placeholder; there is
      // no To line, the payload has no outputs)
      expect(
        screen.queryByText(truncated(OWN_RECEIVING)),
      ).not.toBeInTheDocument()
      expect(screen.getAllByText('—')).toHaveLength(1)
      expect(screen.queryByTestId('copy-btn')).not.toBeInTheDocument()
    }
  })

  // The fill's destination is where an order fill's acquired asset lands —
  // the signer encodes it on the fill input, so it is signing-relevant and
  // is named on the fill's own row on the summary face. The fill never
  // becomes a To pair: no output pays it.
  it('names the fill destination on its Order fill row', () => {
    renderSummary({
      ownAddresses: WITH_FILL_KEY,
      jsonRepresentation: {
        inputs: [
          fillOrderInput(FILL_PROCEEDS),
          utxoInput(OWN_RECEIVING, '100'),
        ],
        outputs: [],
      },
    })

    const fillRowValue = screen.getByText('Order fill').nextElementSibling
    expect(fillRowValue).toHaveTextContent('1000000000000')
    expect(fillRowValue).toHaveTextContent('— proceeds to')
    expect(fillRowValue).toHaveTextContent(truncated(FILL_PROCEEDS))
    // the fill still never becomes a To pair
    expect(screen.queryByText('To')).not.toBeInTheDocument()
    expect(screen.queryByText('To (your address)')).not.toBeInTheDocument()
  })

  it('shows no To line for a pure fill', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [fillOrderInput(DESTINATION), utxoInput(OWN_RECEIVING, '100')],
        outputs: [],
      },
    })

    expect(screen.queryByText('To')).not.toBeInTheDocument()
    expect(screen.queryByText('To (your address)')).not.toBeInTheDocument()
    // the fill's destination is named on the fill's own row, never as a
    // To pair
    expect(screen.getByText('Order fill').nextElementSibling).toHaveTextContent(
      truncated(DESTINATION),
    )
    // From and the fill destination each have a copy button
    expect(screen.getAllByTestId('copy-btn')).toHaveLength(2)
  })

  it('keeps an output destination ahead of a FillOrder destination', () => {
    renderSummary({
      ownAddresses: WITH_FILL_KEY,
      jsonRepresentation: {
        inputs: [
          fillOrderInput(FILL_PROCEEDS),
          utxoInput(OWN_RECEIVING, '100'),
        ],
        outputs: [
          { type: 'Transfer', destination: DESTINATION, value: coin('25') },
        ],
      },
    })

    // the To line is the output's destination; the fill's destination is
    // named on the fill's own row, never as a To pair
    expect(screen.getByText('To').nextElementSibling).toHaveTextContent(
      truncated(DESTINATION),
    )
    expect(screen.getByText('Order fill').nextElementSibling).toHaveTextContent(
      truncated(FILL_PROCEEDS),
    )
    expect(screen.getAllByText(truncated(FILL_PROCEEDS))).toHaveLength(1)
  })

  it('does not label a FillOrder destination as the wallet', () => {
    // every output returns to a change address while the fill sends the
    // acquired asset elsewhere: no destination pair, and never a "your
    // address" label from a fill — the fill destination stays on the
    // fill's own row
    renderSummary({
      jsonRepresentation: {
        inputs: [fillOrderInput(DESTINATION), utxoInput(OWN_RECEIVING, '100')],
        outputs: [
          { type: 'Transfer', destination: OWN_CHANGE, value: coin('99') },
        ],
      },
    })

    expect(screen.queryByText('To')).not.toBeInTheDocument()
    expect(screen.queryByText('To (your address)')).not.toBeInTheDocument()
    expect(screen.getAllByText(truncated(DESTINATION))).toHaveLength(1)
    expect(screen.getByText('Order fill').nextElementSibling).toHaveTextContent(
      truncated(DESTINATION),
    )
  })

  it.each([
    ['a non-string destination', fillOrderInput(42), true],
    [
      'an `address` field',
      fillOrderInput(undefined, { address: DESTINATION }),
      true,
    ],
    [
      'a UTXO leg injected with the command',
      {
        input: {
          input_type: 'UTXO',
          command: 'FillOrder',
          destination: DESTINATION,
          index: 0,
        },
        utxo: null,
      },
      false,
    ],
  ])(
    'shows no To line when the only fill leg carries %s',
    (_description, input, hasFillRow) => {
      renderSummary({
        jsonRepresentation: {
          inputs: [input, utxoInput(OWN_RECEIVING, '100')],
          outputs: [],
        },
      })

      expect(screen.queryByText('To')).not.toBeInTheDocument()
      if (hasFillRow) {
        // the row renders without a destination: the signer reads
        // `destination` only as a string on an account command — never
        // `address`
        const fillRowValue = screen.getByText('Order fill').nextElementSibling
        expect(fillRowValue).toHaveTextContent('1000000000000')
        expect(fillRowValue).not.toHaveTextContent('proceeds to')
        expect(
          screen.queryByText(truncated(DESTINATION)),
        ).not.toBeInTheDocument()
      } else {
        // no account command the signer reads: no fill row at all
        expect(screen.queryByText('Order fill')).not.toBeInTheDocument()
      }
      // only From has a copy button
      expect(screen.getAllByTestId('copy-btn')).toHaveLength(1)
    },
  )

  // Beside a fill, the escrowed amount still keeps its destination-less
  // row: it never reads as money that goes to the fill's destination. That
  // destination is shown on the fill's own row in the technical breakdown.
  // The Htlc escrow additionally names the two keys it commits (both
  // foreign here); the staking escrow names no keys.
  it.each([
    [
      'an Htlc output',
      {
        type: 'Htlc',
        value: coin('10'),
        htlc: { spend_key: 'mtc1qdappspendkey', refund_key: 'mtc1qdapprefund' },
      },
      4,
    ],
    [
      'a DelegateStaking output',
      {
        type: 'DelegateStaking',
        amount: coin('10').amount,
        delegation_id: 'd1',
      },
      2,
    ],
  ])(
    'keeps the escrow of %s on a destination-less row beside a fill',
    (_description, escrowOutput, copyButtons) => {
      renderSummary({
        jsonRepresentation: {
          // the fill's proceeds go to the wallet's receiving address R
          inputs: [
            utxoInput(OWN_RECEIVING, '100'),
            fillOrderInput(OWN_RECEIVING),
          ],
          outputs: [
            escrowOutput,
            {
              type: 'Transfer',
              destination: OWN_CHANGE,
              value: coin('89.99'),
            },
          ],
        },
      })

      // the Amount row is the 10 ML escrowed, which never reaches R
      expect(screen.getByText(/^10 ML$/)).toBeInTheDocument()
      // no output names a destination the signer encodes: no To line; R
      // appears as From and on the fill's own row
      expect(screen.queryByText('To')).not.toBeInTheDocument()
      expect(screen.getAllByText(truncated(OWN_RECEIVING))).toHaveLength(2)
      // From and the fill destination each have a copy button — plus the
      // two keys an Htlc output commits
      expect(screen.getAllByTestId('copy-btn')).toHaveLength(copyButtons)
    },
  )

  // A pure fill that returns its change to a RECEIVING address of the
  // wallet: that change output is the relevant output, so "To" names it as
  // the wallet's own address beside its own amount. True on both counts —
  // the Transfer's destination is signer-encoded, and the Amount row is
  // exactly what it pays. The fill's destination does not replace it.
  it('names the change output of a pure fill, not the fill destination', () => {
    const CHANGE_RECEIVING = 'mtc1qsecondreceivingaddress'
    renderSummary({
      ownAddresses: {
        receiving: [OWN_RECEIVING, CHANGE_RECEIVING],
        change: [OWN_CHANGE],
      },
      jsonRepresentation: {
        inputs: [fillOrderInput(DESTINATION), utxoInput(OWN_RECEIVING, '100')],
        outputs: [
          {
            type: 'Transfer',
            destination: CHANGE_RECEIVING,
            value: coin('99'),
          },
        ],
      },
    })

    expect(screen.getByText('To (your address)')).toBeInTheDocument()
    expect(
      screen.getByText('To (your address)').nextElementSibling,
    ).toHaveTextContent(truncated(CHANGE_RECEIVING))
    // the Amount row is what that Transfer pays back
    expect(screen.getByText('99 ML')).toBeInTheDocument()
    // the fill's destination is named on the fill's own row — it never
    // takes over the change output's To pair
    expect(screen.getByText('Order fill').nextElementSibling).toHaveTextContent(
      truncated(DESTINATION),
    )
    expect(screen.getAllByText(truncated(DESTINATION))).toHaveLength(1)
  })

  // The same fill with its change returning to a CHANGE address: change is
  // not a payment, so no destination pair remains — the fill's destination
  // is named only on its own row in the technical breakdown.
  it('shows no To line when a pure fill returns change to a change address', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [fillOrderInput(DESTINATION), utxoInput(OWN_RECEIVING, '100')],
        outputs: [
          { type: 'Transfer', destination: OWN_CHANGE, value: coin('99') },
        ],
      },
    })

    expect(screen.queryByText('To')).not.toBeInTheDocument()
    // the fill's destination is named on its fill row; the change to the
    // change address is still no payment
    expect(screen.getByText(truncated(DESTINATION))).toBeInTheDocument()
    expect(screen.getByText('Order fill').nextElementSibling).toHaveTextContent(
      truncated(DESTINATION),
    )
    expect(screen.queryByText('Amount')).not.toBeInTheDocument()
    // the order leg makes the fee unverifiable, so no number is derived
    // from the change either
    expect(screen.getByText('Unknown')).toBeInTheDocument()
  })

  // An order or a token issuance resolves no amount container but still
  // shows signed amounts as extra rows. No output names a destination here:
  // no To line, and the fill's destination stays on its own row in the
  // technical breakdown.
  it.each([
    [
      'a CreateOrder output',
      'Order give',
      '100 ML',
      {
        type: 'CreateOrder',
        ask_currency: { type: 'Coin' },
        ask_balance: { decimal: '1', atoms: toAtoms('1') },
        give_currency: { type: 'Coin' },
        give_balance: { decimal: '100', atoms: toAtoms('100') },
        conclude_destination: 'mtc1qattackerconclude',
      },
    ],
    [
      'a token issuance output',
      'Total supply',
      '100',
      {
        type: 'IssueFungibleToken',
        token_ticker: { string: 'TST', hex: '00' },
        metadata_uri: { string: '', hex: '' },
        total_supply: {
          type: 'Fixed',
          amount: { decimal: '100', atoms: '100' },
        },
        number_of_decimals: 0,
        authority: 'mtc1qissuer',
        is_freezable: false,
      },
    ],
  ])(
    'keeps the signed rows of %s beside no To line',
    (_description, rowLabel, rowText, escrowOutput) => {
      renderSummary({
        jsonRepresentation: {
          // the fill's proceeds go to the wallet's receiving address R
          inputs: [
            utxoInput(OWN_RECEIVING, '100'),
            fillOrderInput(OWN_RECEIVING),
          ],
          outputs: [escrowOutput],
        },
      })

      // the output's own signed row is shown …
      expect(screen.getByText(rowLabel).nextElementSibling).toHaveTextContent(
        rowText,
      )
      // … and no To line names R or the conclude address; R is on From and
      // on the fill's own row only
      expect(screen.queryByText('To')).not.toBeInTheDocument()
      expect(screen.getAllByText(truncated(OWN_RECEIVING))).toHaveLength(2)
      expect(screen.getAllByTestId('copy-btn')).toHaveLength(2)
    },
  )

  // One To line cannot stand for several fills — and no fill names its
  // destination on the summary at all: each fill's own row in the technical
  // breakdown shows where the acquired asset lands.
  // A fill's destination is named on its own row — however many fills a
  // transaction carries and wherever they go, none of them is ever a To
  // pair: no output pays the fill's proceeds.
  it('keeps fills off the To lines, naming each on its own row', () => {
    renderSummary({
      ownAddresses: WITH_FILL_KEY,
      jsonRepresentation: {
        inputs: [
          utxoInput(OWN_RECEIVING, '100'),
          // one fill's proceeds go to the wallet's receiving address R…
          fillOrderInput(FILL_PROCEEDS),
          // …and another's to an address outside the wallet
          fillOrderInput('mtc1qattackerproceeds'),
        ],
        outputs: [
          { type: 'Transfer', destination: OWN_CHANGE, value: coin('99') },
        ],
      },
    })

    // both fills are listed, each with its committed size and destination
    expect(screen.getAllByText('Order fill')).toHaveLength(2)
    expect(screen.getAllByText(truncated(FILL_PROCEEDS))).toHaveLength(1)
    // the second destination is short enough to render in full
    expect(screen.getByText('mtc1qattackerproceeds')).toBeInTheDocument()
    // no To line: the fill destinations are not output payments
    expect(screen.queryByText('To')).not.toBeInTheDocument()
    expect(screen.queryByText('To (your address)')).not.toBeInTheDocument()
    // From plus each fill destination can be copied
    expect(screen.getAllByTestId('copy-btn')).toHaveLength(3)
  })

  it('names the shared destination on each fill row, off the To lines', () => {
    renderSummary({
      ownAddresses: WITH_FILL_KEY,
      jsonRepresentation: {
        inputs: [
          utxoInput(OWN_RECEIVING, '100'),
          fillOrderInput(FILL_PROCEEDS),
          fillOrderInput(FILL_PROCEEDS),
        ],
        outputs: [
          { type: 'Transfer', destination: OWN_CHANGE, value: coin('99') },
        ],
      },
    })

    const fillRows = screen
      .getAllByText('Order fill')
      .map((cell) => cell.nextElementSibling)
    expect(fillRows).toHaveLength(2)
    fillRows.forEach((row) => {
      expect(row).toHaveTextContent('proceeds to')
      expect(row).toHaveTextContent(truncated(FILL_PROCEEDS))
    })
    expect(screen.queryByText('To')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('copy-btn')).toHaveLength(3)
  })
})

// One To line and one Amount per distinct destination, in the order the
// transaction declares its outputs: a payment named beside money that goes
// elsewhere — or beside a zero-amount decoy — would misattribute where the
// funds go.
describe('TransactionSummary — one To and Amount pair per destination', () => {
  const PAYEE = 'mtc1qpayeeaddress0123456789abcdefgh'
  const ATTACKER = 'mtc1qattackeraddress0123456789abcdef'

  const utxoIn = (decimal) => ({
    input: { input_type: 'UTXO' },
    input_type: 'UTXO',
    utxo: { destination: OWN_RECEIVING, value: coin(decimal) },
  })

  // THE DECOY: a zero-amount transfer to the expected payee beside the real
  // payment to another address. Naming the payee once beside a summed
  // "100 ML" would present the decoy as the payment.
  it('shows a zero-amount transfer and the real payment as separate pairs', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [utxoIn('100')],
        outputs: [
          { type: 'Transfer', destination: PAYEE, value: coin('0') },
          { type: 'Transfer', destination: ATTACKER, value: coin('100') },
        ],
        fee: { decimal: '0', atoms: '0' },
      },
    })

    // one To line per destination, in the declared order
    expect(screen.getAllByText('To')).toHaveLength(2)
    expect(screen.queryByText('To (your address)')).not.toBeInTheDocument()
    expect(screen.getAllByText('To')[0].nextElementSibling).toHaveTextContent(
      truncated(PAYEE),
    )
    expect(screen.getAllByText('To')[1].nextElementSibling).toHaveTextContent(
      truncated(ATTACKER),
    )
    // each destination shows its own amount: 0 for the payee, 100 for the rest
    const amounts = screen.getAllByText('Amount')
    expect(amounts).toHaveLength(2)
    expect(amounts[0].nextElementSibling).toHaveTextContent(/^0 ML$/)
    expect(amounts[1].nextElementSibling).toHaveTextContent(/^100 ML$/)
    // From plus each To line can be copied
    expect(screen.getAllByTestId('copy-btn')).toHaveLength(3)
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('shows one pair per destination with each amount beside its own recipient', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [utxoIn('100')],
        outputs: [
          { type: 'Transfer', destination: PAYEE, value: coin('1') },
          { type: 'Transfer', destination: ATTACKER, value: coin('99') },
        ],
        fee: { decimal: '0', atoms: '0' },
      },
    })

    expect(screen.getAllByText('To')).toHaveLength(2)
    expect(screen.getAllByText('To')[0].nextElementSibling).toHaveTextContent(
      truncated(PAYEE),
    )
    expect(screen.getAllByText('To')[1].nextElementSibling).toHaveTextContent(
      truncated(ATTACKER),
    )
    const amounts = screen.getAllByText('Amount')
    expect(amounts).toHaveLength(2)
    expect(amounts[0].nextElementSibling).toHaveTextContent(/^1 ML$/)
    expect(amounts[1].nextElementSibling).toHaveTextContent(/^99 ML$/)
    // the whole payout is still fee-relevant: 100 − 1 − 99
    expect(screen.getByText(/^0 ML$/)).toBeInTheDocument()
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('sums the outputs of one destination into that single pair', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [utxoIn('100')],
        outputs: [
          { type: 'Transfer', destination: DESTINATION, value: coin('25') },
          { type: 'Transfer', destination: DESTINATION, value: coin('10') },
        ],
        fee: { decimal: '0.01', atoms: toAtoms('0.01') },
      },
    })

    // one destination, one pair: 25 + 10
    expect(screen.getAllByText('To')).toHaveLength(1)
    expect(screen.getAllByText('Amount')).toHaveLength(1)
    expect(screen.getByText(/^35 ML$/)).toBeInTheDocument()
  })

  it('blocks approval and attaches the error to the lying destination row', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [utxoIn('100')],
        outputs: [
          { type: 'Transfer', destination: PAYEE, value: coin('1') },
          // LIE: the site reports 99 while committing 1 atom
          {
            type: 'Transfer',
            destination: ATTACKER,
            value: {
              type: 'Coin',
              amount: { decimal: '99', atoms: '1' },
            },
          },
        ],
      },
    })

    expect(screen.getByTestId('approval-blocked')).toBeInTheDocument()
    // the honest pair stays a plain amount …
    const amounts = screen.getAllByText('Amount')
    expect(amounts[0].nextElementSibling).toHaveTextContent(/^1 ML$/)
    // … and the lie shows on the destination it lies about
    expect(amounts[1].nextElementSibling).toHaveTextContent(
      /does not match the amount that will be signed/,
    )
    expect(amounts[1].nextElementSibling).toHaveTextContent(
      'will sign 0.00000000001 ML',
    )
  })

  it('blocks a lying payment leg beside a locked return and keeps the locked row', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [utxoIn('100')],
        outputs: [
          // LIE: the site reports 1 while committing 99
          {
            type: 'Transfer',
            destination: DESTINATION,
            value: coin('1', toAtoms('99')),
          },
          {
            type: 'LockThenTransfer',
            destination: OWN_CHANGE,
            lock: { type: 'UntilTime', content: { timestamp: 4102444800 } },
            value: coin('99'),
          },
        ],
      },
    })

    expect(screen.getByTestId('approval-blocked')).toBeInTheDocument()
    expect(
      screen.getByText(/does not match the amount that will be signed/),
    ).toBeInTheDocument()
    expect(screen.getByText(/will sign 99 ML/)).toBeInTheDocument()
    // the locked remainder is still named, with its lock
    expect(screen.getByText('Locked at this wallet')).toBeInTheDocument()
  })

  // The signer reads `destination` on neither an Htlc nor a staking output:
  // the funds they take from the wallet go to keys and delegations of the
  // site's choosing. Their amounts keep their own rows and never join a
  // destination pair.
  it('keeps escrowed funds on destination-less amount rows, not in any pair', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [utxoIn('102')],
        outputs: [
          { type: 'Transfer', destination: PAYEE, value: coin('1') },
          {
            type: 'Htlc',
            value: coin('99'),
            htlc: {
              spend_key: 'mtc1qdappspendkey',
              refund_key: 'mtc1qdapprefund',
            },
          },
          { type: 'Transfer', destination: ATTACKER, value: coin('2') },
        ],
        fee: { decimal: '0', atoms: '0' },
      },
    })

    expect(screen.getAllByText('To')).toHaveLength(2)
    const amounts = screen.getAllByText('Amount')
    expect(amounts).toHaveLength(3)
    expect(amounts[0].nextElementSibling).toHaveTextContent(/^1 ML$/)
    expect(amounts[1].nextElementSibling).toHaveTextContent(/^99 ML$/)
    expect(amounts[2].nextElementSibling).toHaveTextContent(/^2 ML$/)
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })
})

// A LockThenTransfer output addressed to one of the wallet's own addresses
// brings the funds back encumbered by the site's chosen lock. It is paid to
// no one else (never the Amount row) and it is not plain change: its amount
// and lock get their own visible row, and a lock the signer could not encode
// blocks approval with the reason.
describe('TransactionSummary — locked outputs returning to this wallet', () => {
  const LOCKED_ROW_LABEL = 'Locked at this wallet'
  const LOCK_UNREADABLE =
    'The lock on these funds cannot be read, so this transaction cannot be signed'
  const UNTIL_2100 = { type: 'UntilTime', content: { timestamp: 4102444800 } }
  const FOR_7200_BLOCKS = { type: 'ForBlockCount', content: '7200' }
  // the lock timestamp is rendered with the wallet's own date format
  const untilText = (timestamp) =>
    `until ${format(new Date(timestamp * 1000), 'dd/MM/yyyy HH:mm')}`
  const lockedOutput = (
    destination,
    decimal,
    lock,
    atoms = toAtoms(decimal),
  ) => ({
    type: 'LockThenTransfer',
    destination,
    lock,
    value: coin(decimal, atoms),
  })
  const ownUtxoInput = (decimal) => ({
    input: { input_type: 'UTXO' },
    utxo: { destination: OWN_RECEIVING, value: coin(decimal) },
  })
  // the value cell of a row, by its label
  const rowValue = (label) => screen.getByText(label).nextElementSibling

  const paymentAndLockedChange = {
    inputs: [ownUtxoInput('100')],
    outputs: [
      { type: 'Transfer', destination: DESTINATION, value: coin('1') },
      lockedOutput(OWN_CHANGE, '99', UNTIL_2100),
    ],
  }

  it('shows the locked change with its amount and time lock beside the payment', () => {
    renderSummary({ jsonRepresentation: paymentAndLockedChange })

    expect(screen.getByText('Send')).toBeInTheDocument()
    // the Amount row is the payment alone
    expect(screen.getAllByText('Amount')).toHaveLength(1)
    expect(screen.getByText('1 ML')).toBeInTheDocument()
    // the locked remainder is its own row, on the summary itself
    expect(screen.getByText(LOCKED_ROW_LABEL)).toBeInTheDocument()
    expect(rowValue(LOCKED_ROW_LABEL)).toHaveTextContent(
      `99 ML, ${untilText(4102444800)}`,
    )
    expect(screen.queryByTestId('technical-details')).not.toBeInTheDocument()
    // the fee counts the locked output: 100 − 1 − 99
    expect(screen.getByText('0 ML')).toBeInTheDocument()
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  // A delegation withdrawal as the SDK builds it: one DelegationBalance
  // input and one LockThenTransfer coin output back to the wallet, locked
  // for the staking maturity.
  it('shows the block lock of a delegation withdrawal instead of a self-send', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: {
              input_type: 'Account',
              account_type: 'DelegationBalance',
              delegation_id: 'd1',
              amount: { decimal: '10', atoms: toAtoms('10') },
              nonce: '1',
            },
          },
        ],
        outputs: [lockedOutput(OWN_RECEIVING, '8', FOR_7200_BLOCKS)],
      },
    })

    expect(screen.getByText('Withdraw from delegation')).toBeInTheDocument()
    expect(screen.getByText(LOCKED_ROW_LABEL)).toBeInTheDocument()
    expect(rowValue(LOCKED_ROW_LABEL)).toHaveTextContent(
      '8 ML, for 7200 blocks',
    )
    // nothing is paid to others: no Amount row
    expect(screen.queryByText('Amount')).not.toBeInTheDocument()
    // the locked output is paid to no one: no destination pair labels it a
    // send (to the wallet or anywhere else)
    expect(screen.queryByText('To')).not.toBeInTheDocument()
    expect(screen.queryByText('To (your address)')).not.toBeInTheDocument()
    // 10 credited in − 8 locked back out
    expect(screen.getByText('2 ML')).toBeInTheDocument()
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('shows amount and lock when the locked output is the only output', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [ownUtxoInput('99')],
        outputs: [lockedOutput(OWN_CHANGE, '99', UNTIL_2100)],
      },
    })

    expect(screen.getByText(LOCKED_ROW_LABEL)).toBeInTheDocument()
    expect(rowValue(LOCKED_ROW_LABEL)).toHaveTextContent(
      `99 ML, ${untilText(4102444800)}`,
    )
    expect(screen.queryByText('Amount')).not.toBeInTheDocument()
    // the locked funds are paid to no one: no destination pair at all
    expect(screen.queryByText('To')).not.toBeInTheDocument()
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('lists every locked output on its own row', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [ownUtxoInput('100')],
        outputs: [
          lockedOutput(OWN_CHANGE, '40', UNTIL_2100),
          lockedOutput(OWN_RECEIVING, '59', FOR_7200_BLOCKS),
        ],
      },
    })

    const rows = screen.getAllByText(LOCKED_ROW_LABEL)
    expect(rows).toHaveLength(2)
    expect(rows[0].nextElementSibling).toHaveTextContent(
      `40 ML, ${untilText(4102444800)}`,
    )
    expect(rows[1].nextElementSibling).toHaveTextContent(
      '59 ML, for 7200 blocks',
    )
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('uses the token ticker and chain decimals for a locked token output', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [],
        outputs: [
          {
            type: 'LockThenTransfer',
            destination: OWN_CHANGE,
            lock: FOR_7200_BLOCKS,
            value: token(TOKEN_ID, '25', '2500', 2),
          },
        ],
      },
      mintlayerValue: {
        tokenMap: { [TOKEN_ID]: 'MLUSDC' },
        allNetworkTokensData: [{ token_id: TOKEN_ID, number_of_decimals: 2 }],
      },
    })

    expect(rowValue(LOCKED_ROW_LABEL)).toHaveTextContent(
      '25 MLUSDC, for 7200 blocks',
    )
  })

  it('blocks a lying decimal on the locked amount and still names the lock', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [ownUtxoInput('100')],
        outputs: [
          { type: 'Transfer', destination: DESTINATION, value: coin('1') },
          // LIE: 99 ML in atoms, labelled as 1
          lockedOutput(OWN_CHANGE, '1', UNTIL_2100, toAtoms('99')),
        ],
      },
    })

    expect(screen.getByText(LOCKED_ROW_LABEL)).toBeInTheDocument()
    expect(rowValue(LOCKED_ROW_LABEL)).toHaveTextContent(
      `will sign 99 ML, ${untilText(4102444800)}`,
    )
    expect(screen.getByTestId('approval-blocked')).toBeInTheDocument()
  })

  it.each([
    ['a missing lock', undefined],
    ['an unknown lock type', { type: 'ForSeconds', content: 30 }],
    ['a non-numeric block count', { type: 'ForBlockCount', content: 'soon' }],
    ['a negative block count', { type: 'ForBlockCount', content: -1 }],
    [
      'a non-numeric UntilTime timestamp',
      {
        type: 'UntilTime',
        content: { timestamp: 'soon' },
      },
    ],
  ])('blocks approval on %s', (_description, lock) => {
    renderSummary({
      jsonRepresentation: {
        inputs: [ownUtxoInput('100')],
        outputs: [
          { type: 'Transfer', destination: DESTINATION, value: coin('1') },
          lockedOutput(OWN_CHANGE, '99', lock),
        ],
      },
    })

    expect(screen.getByText(LOCKED_ROW_LABEL)).toBeInTheDocument()
    expect(rowValue(LOCKED_ROW_LABEL)).toHaveTextContent(LOCK_UNREADABLE)
    expect(screen.getByTestId('approval-blocked')).toBeInTheDocument()
  })

  // Unchanged: a plain Transfer to one of the wallet's own addresses is
  // change (no row), and a locked output to a foreign address is a payment
  // row as today.
  it('keeps a plain Transfer to the wallet as change and a foreign locked output as a payment', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [ownUtxoInput('100')],
        outputs: [
          { type: 'Transfer', destination: DESTINATION, value: coin('1') },
          { type: 'Transfer', destination: OWN_CHANGE, value: coin('40') },
          lockedOutput(DESTINATION, '59', UNTIL_2100),
        ],
      },
    })

    expect(screen.queryByText(LOCKED_ROW_LABEL)).not.toBeInTheDocument()
    expect(screen.queryByText('40 ML')).not.toBeInTheDocument()
    expect(screen.getAllByText('Amount')).toHaveLength(1)
    expect(screen.getByText('60 ML')).toBeInTheDocument()
    expect(screen.queryByText(/until /)).not.toBeInTheDocument()
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })
})

// An Htlc output pays keys, not an address: the approval names both keys it
// commits beside its destination-less amount row, each labelled as this
// wallet's ("your address", like the To lines) or plainly not. The rows are
// informational only — nothing new blocks approval.
describe('TransactionSummary — htlc output key ownership', () => {
  const DAPP_CLAIM_KEY = 'mtc1qforeignspendkey0123456789abcdef'
  const DAPP_REFUND_KEY = 'mtc1qforeignrefundkey0123456789abcde'
  const CLAIM_ROW_LABEL = 'Claim key (with the secret)'
  const REFUND_ROW_LABEL = 'Refund key (after the lock)'

  const rowValue = (label) => screen.getByText(label).nextElementSibling
  const htlcOutput = (spendKey, refundKey, extraFields = {}) => ({
    type: 'Htlc',
    value: coin('99'),
    htlc: {
      spend_key: spendKey,
      refund_key: refundKey,
      refund_timelock: { type: 'ForBlockCount', content: 20 },
      secret_hash: {
        hex: 'a94a8fe5ccb19ba61c4c0873d391e987982fbbd3',
        string: null,
      },
    },
    ...extraFields,
  })

  it('labels a wallet claim key as its own and a foreign refund key as not', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('102') },
          },
        ],
        outputs: [htlcOutput(OWN_RECEIVING, DAPP_REFUND_KEY)],
        fee: { decimal: '0', atoms: '0' },
      },
    })

    expect(
      screen.getByText(`${CLAIM_ROW_LABEL} (your address)`),
    ).toBeInTheDocument()
    expect(screen.getByText(REFUND_ROW_LABEL)).toBeInTheDocument()
    expect(
      screen.queryByText(`${REFUND_ROW_LABEL} (your address)`),
    ).not.toBeInTheDocument()
    // both keys are shown truncated, each with its copy treatment, exactly
    // like the To lines, and the claim row names the amount its output
    // escrows
    expect(rowValue(`${CLAIM_ROW_LABEL} (your address)`)).toHaveTextContent(
      truncated(OWN_RECEIVING),
    )
    expect(rowValue(`${CLAIM_ROW_LABEL} (your address)`)).toHaveTextContent(
      '— escrows 99 ML',
    )
    expect(rowValue(REFUND_ROW_LABEL)).toHaveTextContent(
      truncated(DAPP_REFUND_KEY),
    )
    // From + claim key + refund key can each be copied
    expect(screen.getAllByTestId('copy-btn')).toHaveLength(3)
    // informational only: the destination-less amount row stays and nothing
    // blocks
    expect(screen.getAllByText('Amount')).toHaveLength(1)
    expect(screen.getByText('99 ML')).toBeInTheDocument()
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('flips the labels when the claim key is foreign and the refund key is the wallet', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('102') },
          },
        ],
        outputs: [htlcOutput(DAPP_CLAIM_KEY, OWN_CHANGE)],
        fee: { decimal: '0', atoms: '0' },
      },
    })

    // a change address is this wallet's too
    expect(screen.getByText(CLAIM_ROW_LABEL)).toBeInTheDocument()
    expect(
      screen.getByText(`${REFUND_ROW_LABEL} (your address)`),
    ).toBeInTheDocument()
    expect(
      screen.queryByText(`${CLAIM_ROW_LABEL} (your address)`),
    ).not.toBeInTheDocument()
    expect(rowValue(CLAIM_ROW_LABEL)).toHaveTextContent(
      truncated(DAPP_CLAIM_KEY),
    )
    expect(rowValue(CLAIM_ROW_LABEL)).toHaveTextContent('— escrows 99 ML')
    expect(rowValue(`${REFUND_ROW_LABEL} (your address)`)).toHaveTextContent(
      truncated(OWN_CHANGE),
    )
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('labels both keys as not this wallet and still approvable, ignoring decoy address fields', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('102') },
          },
        ],
        // the signer reads neither `destination` nor `address` on an Htlc
        // output — they must not mark the keys as this wallet's either
        outputs: [
          htlcOutput(DAPP_CLAIM_KEY, DAPP_REFUND_KEY, {
            destination: OWN_RECEIVING,
            address: OWN_CHANGE,
          }),
        ],
        fee: { decimal: '0', atoms: '0' },
      },
    })

    expect(screen.getByText(CLAIM_ROW_LABEL)).toBeInTheDocument()
    expect(screen.getByText(REFUND_ROW_LABEL)).toBeInTheDocument()
    expect(
      screen.queryByText(`${CLAIM_ROW_LABEL} (your address)`),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText(`${REFUND_ROW_LABEL} (your address)`),
    ).not.toBeInTheDocument()
    // the decoy fields name no destination either (unchanged behaviour),
    // and the claim row still names the escrowed amount
    expect(screen.queryByText('To')).not.toBeInTheDocument()
    expect(rowValue(CLAIM_ROW_LABEL)).toHaveTextContent('— escrows 99 ML')
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('renders the key rows of a well-formed htlc output beside its amount row', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: {
              destination: OWN_RECEIVING,
              value: coin('16884.707043'),
            },
          },
        ],
        outputs: [
          htlcOutput(DAPP_CLAIM_KEY, DAPP_REFUND_KEY, { value: coin('10') }),
          {
            type: 'Transfer',
            destination: DESTINATION,
            value: coin('16873.458043'),
          },
        ],
        fee: { decimal: '1.249', atoms: toAtoms('1.249') },
      },
    })

    // the htlc amount row stays destination-less; the transfer keeps its
    // own pair
    const amounts = screen.getAllByText('Amount')
    expect(amounts).toHaveLength(2)
    expect(amounts[0].nextElementSibling).toHaveTextContent(/^10 ML$/)
    expect(amounts[1].nextElementSibling).toHaveTextContent(/^16873.458043 ML$/)
    // the key rows sit right after the htlc amount row they belong to, the
    // claim row naming the amount its output escrows
    const claimRow = amounts[0].parentElement.nextElementSibling
    expect(claimRow.textContent).toContain(CLAIM_ROW_LABEL)
    expect(claimRow.textContent).toContain(truncated(DAPP_CLAIM_KEY))
    expect(claimRow.textContent).toContain('— escrows 10 ML')
    expect(claimRow.nextElementSibling.textContent).toContain(REFUND_ROW_LABEL)
    expect(claimRow.nextElementSibling.textContent).toContain(
      truncated(DAPP_REFUND_KEY),
    )
    // From + To + claim key + refund key can each be copied
    expect(screen.getAllByTestId('copy-btn')).toHaveLength(4)
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('shows the placeholder for keys the output does not carry, without copy treatment', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('102') },
          },
        ],
        outputs: [
          {
            type: 'Htlc',
            value: coin('99'),
            htlc: {
              refund_timelock: { type: 'ForBlockCount', content: 20 },
              secret_hash: {
                hex: 'a94a8fe5ccb19ba61c4c0873d391e987982fbbd3',
                string: null,
              },
            },
          },
        ],
        fee: { decimal: '0', atoms: '0' },
      },
    })

    expect(screen.getByText(CLAIM_ROW_LABEL)).toBeInTheDocument()
    expect(screen.getByText(REFUND_ROW_LABEL)).toBeInTheDocument()
    expect(rowValue(CLAIM_ROW_LABEL)).toHaveTextContent('—')
    expect(rowValue(REFUND_ROW_LABEL)).toHaveTextContent('—')
    // the escrowed amount is still named: it is known even though the keys
    // are not
    expect(rowValue(CLAIM_ROW_LABEL)).toHaveTextContent('— escrows 99 ML')
    // only From is copyable
    expect(screen.getAllByTestId('copy-btn')).toHaveLength(1)
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('ties each claim row to its own escrowed amount when two htlc outputs sum into one row', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('102') },
          },
        ],
        outputs: [
          htlcOutput(DAPP_CLAIM_KEY, OWN_CHANGE, { value: coin('1') }),
          htlcOutput(OWN_RECEIVING, DAPP_REFUND_KEY, { value: coin('2') }),
        ],
        fee: { decimal: '0', atoms: '0' },
      },
    })

    // both escrowed amounts still sum into the single destination-less
    // Amount row
    expect(screen.getAllByText('Amount')).toHaveLength(1)
    expect(screen.getByText('3 ML')).toBeInTheDocument()
    // one claim and refund pair per output, with the same ownership
    // treatment as ever
    expect(screen.getAllByText(CLAIM_ROW_LABEL)).toHaveLength(1)
    expect(
      screen.getAllByText(`${CLAIM_ROW_LABEL} (your address)`),
    ).toHaveLength(1)
    expect(screen.getAllByText(REFUND_ROW_LABEL)).toHaveLength(1)
    expect(
      screen.getAllByText(`${REFUND_ROW_LABEL} (your address)`),
    ).toHaveLength(1)
    // each claim row names the amount ITS OWN output escrows, so the pairs
    // cannot be mixed up with the summed row
    expect(rowValue(CLAIM_ROW_LABEL)).toHaveTextContent('— escrows 1 ML')
    expect(rowValue(`${CLAIM_ROW_LABEL} (your address)`)).toHaveTextContent(
      '— escrows 2 ML',
    )
    // From + both keys of both outputs
    expect(screen.getAllByTestId('copy-btn')).toHaveLength(5)
    expect(screen.queryByTestId('approval-blocked')).not.toBeInTheDocument()
  })

  it('keeps the key rows on the blocked screen when the htlc amount lies', () => {
    renderSummary({
      jsonRepresentation: {
        inputs: [
          {
            input: { input_type: 'UTXO' },
            input_type: 'UTXO',
            utxo: { destination: OWN_RECEIVING, value: coin('102') },
          },
        ],
        outputs: [
          // LIE: the site reports 0.00000000001 while committing 99
          htlcOutput(DAPP_CLAIM_KEY, DAPP_REFUND_KEY, {
            value: {
              type: 'Coin',
              amount: { decimal: '0.00000000001', atoms: toAtoms('99') },
            },
          }),
        ],
        fee: { decimal: '0', atoms: '0' },
      },
    })

    // blocked as ever — and the keys stay visible, with the signed truth as
    // the escrowed amount
    expect(screen.getByTestId('approval-blocked')).toBeInTheDocument()
    expect(screen.getByText(CLAIM_ROW_LABEL)).toBeInTheDocument()
    expect(screen.getByText(REFUND_ROW_LABEL)).toBeInTheDocument()
    expect(rowValue(CLAIM_ROW_LABEL)).toHaveTextContent(
      truncated(DAPP_CLAIM_KEY),
    )
    expect(rowValue(CLAIM_ROW_LABEL)).toHaveTextContent('— escrows 99 ML')
    expect(rowValue(REFUND_ROW_LABEL)).toHaveTextContent(
      truncated(DAPP_REFUND_KEY),
    )
  })
})

describe('TransactionSummary — spending an HTLC', () => {
  const OTHER_KEY = 'mtc1qsomeoneelseskey0123456789abcdef'
  const spending = (htlc, destination = OWN_RECEIVING) => ({
    inputs: [
      {
        input: { input_type: 'UTXO' },
        utxo: { type: 'Htlc', htlc, value: coin('5') },
      },
    ],
    outputs: [{ type: 'Transfer', destination, value: coin('4.9') }],
  })

  it.each([
    ['the wallet holds the claim key', OWN_RECEIVING, OTHER_KEY, 'Claim HTLC'],
    ['the wallet holds both keys', OWN_RECEIVING, OWN_CHANGE, 'Claim HTLC'],
    [
      'the wallet holds the refund key only',
      OTHER_KEY,
      OWN_CHANGE,
      'Refund HTLC',
    ],
    ['the wallet holds neither key', OTHER_KEY, DESTINATION, 'Claim HTLC'],
  ])(
    'names it after the key the wallet signs with: %s',
    (_case, spend_key, refund_key, label) => {
      renderSummary({ jsonRepresentation: spending({ spend_key, refund_key }) })

      expect(screen.getByText(label)).toBeInTheDocument()
    },
  )

  it('reads no key from an HTLC input that is not an object', () => {
    renderSummary({ jsonRepresentation: spending('not-an-htlc') })

    expect(screen.getByText('Claim HTLC')).toBeInTheDocument()
  })

  it.each([
    [
      'change addresses only',
      { change: [OWN_CHANGE] },
      OTHER_KEY,
      'Refund HTLC',
    ],
    [
      'receiving addresses only',
      { receiving: [OWN_RECEIVING] },
      OWN_RECEIVING,
      'Claim HTLC',
    ],
  ])(
    'reads the keys of a wallet that lists %s',
    (_case, ownAddresses, spend_key, label) => {
      renderSummary({
        ownAddresses,
        jsonRepresentation: spending({ spend_key, refund_key: OWN_CHANGE }),
      })

      expect(screen.getByText(label)).toBeInTheDocument()
    },
  )
})
