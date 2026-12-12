import {
  Amount,
  Network,
  SourceId,
  encode_input_for_utxo,
  encode_outpoint_source_id,
  encode_output_create_delegation,
  encode_output_delegate_staking,
  encode_output_transfer,
  encode_transaction,
  estimate_transaction_size,
  get_delegation_id,
  get_transaction_id,
} from '../Crypto/Mintlayer/@mintlayerlib-js/wasm_wrappers.js'
import { getBoundWalletDelegationChain } from './network'

export const getSignedDelegationTxid = (bytes) =>
  get_transaction_id(bytes, false)

/** Uses the wallet's initialized Core WASM codec; this contains no RPC or signing. */
export function createAtomicDelegationCodec(identity) {
  const chain = getBoundWalletDelegationChain(identity)
  if (!chain) throw new Error('Invalid wallet delegation codec network')
  const network =
    identity.kind === 'mainnet' ? Network.Mainnet : Network.Testnet
  return Object.freeze({
    network: Object.freeze({ kind: identity.kind, genesisId: chain.genesisId }),
    input: ({ source_id, index }) =>
      encode_input_for_utxo(
        encode_outpoint_source_id(
          Uint8Array.from(source_id.match(/.{2}/g), (pair) =>
            parseInt(pair, 16),
          ),
          SourceId.Transaction,
        ),
        index,
      ),
    delegationId: (inputs) => get_delegation_id(inputs, network),
    create: (pool, owner) =>
      encode_output_create_delegation(pool, owner, network),
    stake: (atoms, delegation) =>
      encode_output_delegate_staking(
        Amount.from_atoms(atoms.toString()),
        delegation,
        network,
      ),
    change: (atoms, destination) =>
      encode_output_transfer(
        Amount.from_atoms(atoms.toString()),
        destination,
        network,
      ),
    size: (inputs, destinations, outputs) =>
      estimate_transaction_size(inputs, destinations, outputs, network),
    transaction: (inputs, outputs) => encode_transaction(inputs, outputs, 0n),
    txid: (transaction) => get_transaction_id(transaction, true),
  })
}
