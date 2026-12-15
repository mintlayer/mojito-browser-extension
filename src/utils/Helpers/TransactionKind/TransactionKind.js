const KIND_NAMES = {
  sent: 'Sent',
  received: 'Received',
  self: 'Sent to yourself',
  swap: 'Swapped',
  'order-created': 'Order placed',
  'order-concluded': 'Order closed',
  delegated: 'Delegated',
  'delegation-created': 'Delegation created',
  'pool-created': 'Pool created',
  withdrawn: 'Withdrawn',
  'token-issued': 'Token issued',
  'token-minted': 'Tokens minted',
  'token-unminted': 'Tokens unminted',
  'token-updated': 'Token updated',
  burned: 'Burned',
  other: 'Transaction',
}

const COUNTERPARTY_LABELS = {
  sent: 'To',
  received: 'From',
  self: 'To',
  swap: 'Order',
  'order-created': 'Order',
  'order-concluded': 'Order',
  delegated: 'Delegation',
  'delegation-created': 'Pool',
  'pool-created': 'Pool',
  withdrawn: 'Delegation',
  'token-issued': 'Token',
  'token-minted': 'Token',
  'token-unminted': 'Token',
  'token-updated': 'Token',
  burned: 'To',
  other: 'To',
}

const NAMES_ITS_TOKEN = new Set([
  'sent',
  'received',
  'delegated',
  'withdrawn',
  'burned',
])
const STAKING = new Set([
  'delegated',
  'delegation-created',
  'pool-created',
  'withdrawn',
])
const INCOMING = new Set(['received', 'withdrawn', 'order-concluded'])

const isKind = (kind) => Object.hasOwn(KIND_NAMES, kind)

const kindName = (kind) => KIND_NAMES[isKind(kind) ? kind : 'other']

const movementTitle = (kind, symbol) =>
  NAMES_ITS_TOKEN.has(kind) ? `${kindName(kind)} ${symbol}` : kindName(kind)

const counterpartyLabel = (kind) =>
  COUNTERPARTY_LABELS[isKind(kind) ? kind : 'other']

const isStaking = (kind) => STAKING.has(kind)

const directionOf = (kind) => (INCOMING.has(kind) ? 'in' : 'out')

const readKind = (transaction, addresses, direction) => {
  const mine = new Set(addresses)
  const isMine = (destination) => destination != null && mine.has(destination)
  const inputs = transaction.inputs || []
  const outputs = transaction.outputs || []
  const commands = inputs.map((entry) => entry?.input).filter(Boolean)
  const read = (kind, counterparty = null) => ({ kind, counterparty })
  const creates = (type) => outputs.find((output) => output?.type === type)

  const fill = commands.find((input) => input.command === 'FillOrder')
  if (fill) return read('swap', fill.order_id ?? null)

  const conclude = commands.find((input) => input.command === 'ConcludeOrder')
  if (conclude) return read('order-concluded', conclude.order_id ?? null)

  const withdrawal = commands.find(
    (input) =>
      input.input_type === 'Account' &&
      input.account_type === 'DelegationBalance',
  )
  if (withdrawal) return read('withdrawn', withdrawal.delegation_id ?? null)

  const command = commands.find((input) => input.command && input.token_id)
  if (command) {
    const kind =
      command.command === 'MintTokens'
        ? 'token-minted'
        : command.command === 'UnmintTokens'
          ? 'token-unminted'
          : 'token-updated'
    return read(kind, command.token_id)
  }

  if (direction === 'in') {
    const payer = inputs.find((entry) => entry?.utxo?.destination != null)
    return read('received', payer ? payer.utxo.destination : null)
  }

  if (creates('CreateOrder')) return read('order-created')

  const pool = creates('CreateStakePool')
  if (pool) return read('pool-created', pool.pool_id ?? null)

  const stake = creates('DelegateStaking')
  if (stake) return read('delegated', stake.delegation_id ?? null)

  const delegation = creates('CreateDelegationId')
  if (delegation) return read('delegation-created', delegation.pool_id ?? null)

  if (creates('IssueFungibleToken') || creates('IssueNft')) {
    return read('token-issued')
  }

  const payee = outputs.find(
    (output) =>
      output?.value != null &&
      output.destination != null &&
      !isMine(output.destination),
  )
  if (payee) return read('sent', payee.destination)

  if (creates('Burn')) return read('burned')

  const plain = outputs.every(
    (output) =>
      (output?.type === 'Transfer' || output?.type === 'LockThenTransfer') &&
      isMine(output.destination),
  )
  if (!plain) return read('other')

  const back = outputs.find((output) => isMine(output.destination))
  return read('self', back ? back.destination : null)
}

const kindOf = (tx) => {
  if (isKind(tx?.kind)) return tx.kind
  return tx?.direction === 'in' ? 'received' : 'sent'
}

export {
  counterpartyLabel,
  directionOf,
  isKind,
  isStaking,
  kindName,
  kindOf,
  movementTitle,
  readKind,
}
