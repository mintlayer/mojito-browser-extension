# Mintlayer Services API in the extension

The Services transport targets `https://api.services.mintlayer.org/v1` on
Mainnet and `https://testnet-api.services.mintlayer.org/v1` on Testnet. The
side panel gives its SDK client the same network-specific provider as the
wallet; the SDK does not use its built-in public chain API for startup.

## Build configuration

`MAINNET_MINTLAYER_SERVICES_APP_KEY` enables the Mainnet v1 reads listed below.
Without it, Mainnet reads continue to use Mojito API. Use only a provisioned
public extension app key (`mlsk_app_ext_`), which is embedded in the artifact
by design. Never use an admin or private subscriber key. Keyed requests send
`Authorization: Bearer` only to the exact Services origin; redirects are
rejected. Public chain tip and metadata requests carry no key.

**Testnet activation is blocked.** The build rejects a nonempty
`TESTNET_MINTLAYER_SERVICES_APP_KEY` until the missing reads below have v1 parity
or a compatible route on Babbage has been verified and implemented. Until then,
Testnet builds keep the existing Mojito API. The adapter, tested using fixtures,
never falls back to Lovelace once Testnet Services is selected.

## Routing

| Operation                                                                        | Services route or retained compatibility path                                                                                                                                                                                                                               |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chain tip and SDK startup                                                        | `GET /v1/chain/tip`; convert `tip_height` and `tip_id` to the extension's v2 field names.                                                                                                                                                                                   |
| Address balances and history IDs                                                 | `POST /v1/wallet/accounts`; retain the v2 account shape and derive `unused` from the zero form.                                                                                                                                                                             |
| UTXOs and spendable UTXOs                                                        | `POST /v1/wallet/utxos`; set `spendable_only` explicitly.                                                                                                                                                                                                                   |
| Address delegations and staking details                                          | `POST /v1/wallet/batch-data` with `include: ["delegations"]`, and `/v1/wallet/delegation-details`, `/v1/wallet/pools`, `/v1/wallet/block-hashes`, `/v1/wallet/blocks`.                                                                                                      |
| Fees and order lookup                                                            | `POST /v1/wallet/feerate`, `/v1/wallet/orders`, `/v1/wallet/order-pairs`; unwrap the v1 results.                                                                                                                                                                            |
| Signed Testnet broadcast (when Testnet Services is selected)                     | Require the expected network and `broadcast_enabled: true` in anonymous `/v1/meta`, then `POST /v1/wallet/transactions` with `{ "transaction": "<signed hex>" }`. Map the returned `txid` to `tx_id` in the receipt UI.                                                     |
| Signed Mainnet broadcast                                                         | Always send through the existing Mainnet Mojito submit URL. Mainnet Services submission is not enabled.                                                                                                                                                                     |
| Direct and batched transaction details                                           | Anonymous `POST /v1/wallet/transaction-details` with up to 20 IDs in `{txids}` per call. Preserve raw transaction fields and order, and check both the result row and the transaction body against the requested ID. This route still requires staged backend verification. |
| Raw token/NFT metadata, token authority, pool-delegation and full order listings | Mainnet keeps its existing Mojito v2 reads. These reads fail closed with Testnet Services selected: verified token lookup is a registry, and v1 order lookup does not provide a full order listing.                                                                         |
| DEX token inventory                                                              | Mainnet retains Mojito's full `/batch/dex_tokens` catalog. `GET /v1/dex/tokens` returns tracked pairs with optional registry metadata and cannot replace that catalog. No catalog fallback is made when Testnet Services is selected.                                       |

Transaction details use batches of at most 20 IDs; other v1 wallet batches
use at most 100. Results are matched to their inputs; a partial error is reported
rather than treated as a complete history, zero balance, or empty spendable set.
A Services error does not trigger a legacy retry. Signed submission uses the
endpoint chosen before sending and never automatically retries or switches hosts
after an uncertain outcome. Bitcoin endpoints and explorer links are unchanged.
