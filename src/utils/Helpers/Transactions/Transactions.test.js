import {
  activityOf,
  activitySeq,
  adaptDesignTx,
  resolveTxSymbol,
  transactionPath,
} from './Transactions'

const TOKEN_ID =
  '00000000abc123def4567890abcdef1234567890abcdef1234567890abcdef12'

describe('resolveTxSymbol', () => {
  test('returns ML for a coin transaction (no token_id)', () => {
    const tx = { direction: 'in', value: 1.5 }

    expect(resolveTxSymbol(tx)).toBe('ML')
  })

  test('returns ML when token_id is explicitly undefined', () => {
    expect(resolveTxSymbol({ token_id: undefined })).toBe('ML')
  })

  test('returns the token ticker from tokenBalances when token_ticker is an object', () => {
    const tokenBalances = {
      [TOKEN_ID]: { token_info: { token_ticker: { string: 'mlUSDC' } } },
    }

    expect(resolveTxSymbol({ token_id: TOKEN_ID }, tokenBalances)).toBe(
      'mlUSDC',
    )
  })

  test('returns the token ticker from tokenBalances when token_ticker is a flat string', () => {
    const tokenBalances = {
      [TOKEN_ID]: { token_info: { token_ticker: 'mlUSDC' } },
    }

    expect(resolveTxSymbol({ token_id: TOKEN_ID }, tokenBalances)).toBe(
      'mlUSDC',
    )
  })

  test('falls back to the whole-network tokenMap when there is no balances entry', () => {
    const tokenMap = { [TOKEN_ID]: 'mlUSDC' }

    expect(resolveTxSymbol({ token_id: TOKEN_ID }, {}, tokenMap)).toBe('mlUSDC')
  })

  test('returns the neutral fallback Token when the ticker is in neither source', () => {
    const tx = { token_id: TOKEN_ID }

    expect(resolveTxSymbol(tx)).toBe('Token')
    expect(resolveTxSymbol(tx, {})).toBe('Token')
    expect(resolveTxSymbol(tx, {}, {})).toBe('Token')
  })

  test('prefers the balances ticker over the tokenMap ticker', () => {
    const tokenBalances = {
      [TOKEN_ID]: { token_info: { token_ticker: { string: 'mlUSDC' } } },
    }
    const tokenMap = { [TOKEN_ID]: 'mlUSDC-OTHER' }

    expect(
      resolveTxSymbol({ token_id: TOKEN_ID }, tokenBalances, tokenMap),
    ).toBe('mlUSDC')
  })

  test('falls back to the tokenMap past a balances entry with no ticker', () => {
    const tx = { token_id: 'tkn' }

    expect(resolveTxSymbol(tx, { tkn: {} }, { tkn: 'MAP' })).toBe('MAP')
    expect(
      resolveTxSymbol(
        tx,
        { tkn: { token_info: { token_ticker: null } } },
        { tkn: 'MAP' },
      ),
    ).toBe('MAP')
  })

  test('tolerates a missing transaction object', () => {
    expect(resolveTxSymbol()).toBe('ML')
  })
})

describe('adaptDesignTx', () => {
  test('carries the kind, symbol and chain of a received transaction', () => {
    const tx = {
      direction: 'in',
      kind: 'received',
      value: 1.5,
      date: 1700000000,
      txid: 'abc123',
    }

    expect(adaptDesignTx(tx, 'ML', 'Mintlayer')).toMatchObject({
      kind: 'received',
      sym: 'ML',
      chain: 'Mintlayer',
      amount: 1.5,
      status: 'Confirmed',
      hash: 'abc123',
    })
  })

  test('reads the kind of an entry without one from its direction', () => {
    expect(adaptDesignTx({ direction: 'out', value: 2 }, 'ML', 'x').kind).toBe(
      'sent',
    )
    expect(adaptDesignTx({ direction: 'in' }, 'ML', 'x').kind).toBe('received')
  })

  test('formats a BTC amount through the BTC formatter', () => {
    const tx = { direction: 'out', kind: 'sent', value: 2, date: 1700000000 }

    expect(adaptDesignTx(tx, 'BTC', 'Bitcoin').amount).toBe('2')
  })

  test('keeps a coin amount a number', () => {
    expect(
      adaptDesignTx({ direction: 'in', value: 1.5 }, 'ML', 'Mintlayer').amount,
    ).toBe(1.5)
  })

  test('has no amount for a value it cannot read', () => {
    expect(
      adaptDesignTx({ kind: 'swap', value: { from: {}, to: {} } }, 'ML', 'x')
        .amount,
    ).toBeNull()
    expect(
      adaptDesignTx({ direction: 'in' }, 'BTC', 'Bitcoin').amount,
    ).toBeNull()
  })

  test('names a transfer to the wallet itself by the fee it cost', () => {
    const tx = { kind: 'self', value: 0, fee: '0.25', date: 1700000000 }

    expect(adaptDesignTx(tx, 'ML', 'Mintlayer').amount).toBe(0.25)
    expect(
      adaptDesignTx({ ...tx, fee: '0.0001' }, 'BTC', 'Bitcoin').amount,
    ).toBe(0.0001)
    expect(
      adaptDesignTx({ ...tx, fee: undefined }, 'ML', 'Mintlayer').amount,
    ).toBe(0)
    expect(adaptDesignTx(tx, 'LAZY', 'Mintlayer').amount).toBe(0)
  })

  test('dates a confirmed transaction by month, day and time', () => {
    const { when } = adaptDesignTx(
      { direction: 'in', value: 1, date: 1700000000 },
      'ML',
      'Mintlayer',
    )

    expect(when).toMatch(/^Nov 1[45], \d\d:\d\d [AP]M$/)
  })

  test('renders pending transactions with Pending when/status', () => {
    const result = adaptDesignTx({ direction: 'out', value: 1 }, 'ML', 'x')

    expect(result.when).toBe('Pending')
    expect(result.status).toBe('Pending')
  })

  test('says a transaction noted when it went out is awaiting confirmation since then', () => {
    const result = adaptDesignTx(
      { direction: 'out', value: 1, date: '', at: 1700000000000 },
      'ML',
      'Mintlayer',
    )

    expect(result.when).toMatch(
      /^Awaiting confirmation · Nov 1[45], \d\d:\d\d [AP]M$/,
    )
    expect(result.status).toBe('Pending')
  })
})

describe('activitySeq', () => {
  test('orders a transaction by its block, one on its way by when it went, and one with neither first', () => {
    expect(activitySeq({ date: 1700000000, at: 1 })).toBe(1700000000)
    expect(activitySeq({ date: '', at: 1700000000500 })).toBe(1700000000.5)
    expect(activitySeq({ date: '' })).toBe(Number.MAX_SAFE_INTEGER)
  })
})

describe('activityOf', () => {
  test('lists both chains newest first, those on their way on top', () => {
    const rows = activityOf({
      btc: [
        { txid: 'b-old', kind: 'received', value: 1, date: 100 },
        { txid: 'b-new', kind: 'sent', value: 1, date: 300 },
      ],
      ml: [
        { txid: 'm-mid', kind: 'sent', value: '2', date: 200 },
        { txid: 'm-wait', kind: 'sent', value: '3', date: '', at: 400000 },
        {
          txid: 'm-tok',
          kind: 'received',
          value: '4',
          date: 50,
          token_id: 'tkn',
        },
      ],
      tokenBalances: {},
      tokenMap: { tkn: 'LAZY' },
    })

    expect(rows.map(({ hash, chain, sym }) => [hash, chain, sym])).toEqual([
      ['m-wait', 'Mintlayer', 'ML'],
      ['b-new', 'Bitcoin', 'BTC'],
      ['m-mid', 'Mintlayer', 'ML'],
      ['b-old', 'Bitcoin', 'BTC'],
      ['m-tok', 'Mintlayer', 'LAZY'],
    ])
  })

  test('is empty while neither chain has loaded', () => {
    expect(activityOf({})).toEqual([])
  })
})

describe('transactionPath', () => {
  test('leads to the transaction screen of its chain', () => {
    expect(transactionPath({ chain: 'Mintlayer', hash: 'ab/c' })).toBe(
      '/transaction/Mintlayer/ab%2Fc',
    )
  })

  test('leads nowhere without an id', () => {
    expect(transactionPath({ chain: 'Bitcoin' })).toBeNull()
  })
})
