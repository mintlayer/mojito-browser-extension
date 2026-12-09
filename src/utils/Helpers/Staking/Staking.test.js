import {
  DECOMMISSIONED,
  RATE_WINDOW_SECONDS,
  blockSubsidy,
  checkWithdrawal,
  delegationFlows,
  formatMargin,
  formatRate,
  parseMargin,
  poolApyBasisPoints,
  poolInitials,
  poolPill,
  readinessOf,
  shortenId,
  stakingView,
  withdrawalLock,
} from './Staking'

const ML = 10n ** 11n
const ml = (decimal) => ({ decimal: String(decimal) })
const atoms = (value) => ({ atoms: String(value) })

const POOL = 'tpool10vs8jd9wmgqx4u0zvyk7pymuja9ntcrecctt7kse2qrtrurcr66ssu4ckn'
const OTHER_POOL = 'mpool1qq8x7mz3kabcdefghijklmnopqrstuv94kd2'
const DELEGATION =
  'tdelg1kgxt68tq7t3n8zmat039gpfzefxh2l7fjen6hpxzw62pkc77cs3swpskju'

const pool = (extra = {}) => ({
  staker_balance: ml(40000),
  delegations_balance: ml(60000),
  cost_per_block: ml(1),
  margin_ratio_per_thousand: '10%',
  ...extra,
})

const delegation = (extra = {}) => ({
  delegation_id: DELEGATION,
  pool_id: POOL,
  balance: ml(1100),
  creation_time: new Date(2026, 8, 12, 14, 32).getTime() / 1000,
  decommissioned: false,
  pool: pool(),
  pool_block_count: 100,
  ...extra,
})

const staked = (id, value, date) => ({
  kind: 'delegated',
  counterparty: id,
  value,
  date,
})
const withdrawn = (id, value, fee, date) => ({
  kind: 'withdrawn',
  counterparty: id,
  value,
  fee,
  date,
})

describe('blockSubsidy', () => {
  test('follows the emission schedule a year of blocks at a time', () => {
    expect(blockSubsidy(0)).toBeNull()
    expect(blockSubsidy(1)).toBe(202n * ML)
    expect(blockSubsidy(262800)).toBe(202n * ML)
    expect(blockSubsidy(262801)).toBe(151n * ML)
    expect(blockSubsidy(525601)).toBe(113n * ML)
    expect(blockSubsidy(739705)).toBe(113n * ML)
    expect(blockSubsidy(788401)).toBe(85n * ML)
    expect(blockSubsidy(1051200)).toBe(85n * ML)
  })

  test('knows nothing past the schedule it has', () => {
    expect(blockSubsidy(1051201)).toBeNull()
  })
})

test('reads a margin the server writes as a percent', () => {
  expect(parseMargin('10%')).toBe(100)
  expect(parseMargin('5.5%')).toBe(55)
  expect(parseMargin('0%')).toBe(0)
  expect(parseMargin('100%')).toBe(1000)
  expect(parseMargin('100.1%')).toBeNull()
  expect(parseMargin('5.55%')).toBeNull()
  expect(parseMargin('abc')).toBeNull()
  expect(parseMargin('10%x')).toBeNull()
  expect(parseMargin('x10%')).toBeNull()
  expect(parseMargin(undefined)).toBeNull()
})

describe('poolApyBasisPoints', () => {
  const terms = {
    stakerAtoms: 40000n * ML,
    delegationsAtoms: 60000n * ML,
    costAtoms: 1n * ML,
    marginPerThousand: 100,
  }

  test('shares the subsidy past the cost and the margin over the year', () => {
    const expected =
      (112n * ML * 900n * 100n * 31536000n * 10000n) /
      (1000n * 100000n * ML * BigInt(RATE_WINDOW_SECONDS))
    expect(poolApyBasisPoints(terms, 113n * ML, 100, RATE_WINDOW_SECONDS)).toBe(
      Number(expected),
    )
  })

  test('pays nothing without a balance, a share or a block', () => {
    const window = RATE_WINDOW_SECONDS
    expect(
      poolApyBasisPoints(
        { ...terms, stakerAtoms: 0n, delegationsAtoms: 0n },
        113n * ML,
        100,
        window,
      ),
    ).toBe(0)
    expect(
      poolApyBasisPoints(
        { ...terms, costAtoms: 113n * ML },
        113n * ML,
        100,
        window,
      ),
    ).toBe(0)
    expect(poolApyBasisPoints(terms, 113n * ML, 0, window)).toBe(0)
    expect(
      poolApyBasisPoints(
        { ...terms, costAtoms: 200n * ML },
        113n * ML,
        100,
        window,
      ),
    ).toBe(0)
    expect(
      poolApyBasisPoints(
        { ...terms, delegationsAtoms: 0n },
        113n * ML,
        100,
        window,
      ),
    ).toBeGreaterThan(0)
  })
})

describe('delegationFlows', () => {
  test('adds stakes and takes withdrawals with their fee, oldest first', () => {
    const flows = delegationFlows([
      withdrawn('d1', '29.9', '0.1', 30),
      staked('d1', '100', 10),
      staked('d1', '50', 20),
      staked('d2', '7', 5),
    ])

    expect(flows.get('d1')).toBe(120n * ML)
    expect(flows.get('d2')).toBe(7n * ML)
  })

  test('takes what was taken out before what was put in within a block', () => {
    const inOrder = delegationFlows([
      staked('d1', '30', 10),
      staked('d1', '40', 20),
      withdrawn('d1', '50', '0', 20),
    ])
    const reversed = delegationFlows([
      withdrawn('d1', '50', '0', 20),
      staked('d1', '40', 20),
      staked('d1', '30', 10),
    ])

    expect(inOrder.get('d1')).toBe(40n * ML)
    expect(reversed.get('d1')).toBe(40n * ML)
  })

  test('takes nothing out for a transaction of another kind', () => {
    const flows = delegationFlows([
      staked('d1', '10', 1),
      { kind: 'sent', counterparty: 'd1', value: 4, date: 2 },
    ])

    expect(flows.get('d1')).toBe(10n * ML)
  })

  test('never takes out more than was put in', () => {
    expect(
      delegationFlows([
        staked('d1', '10', 1),
        withdrawn('d1', '500', '0', 2),
      ]).get('d1'),
    ).toBe(0n)
  })

  test('takes nothing out of what the history never put in', () => {
    expect(delegationFlows([withdrawn('d1', '5', '0', 2)]).has('d1')).toBe(
      false,
    )
  })

  test('reads the delegation from its destination and leaves out the rest', () => {
    const flows = delegationFlows([
      { kind: 'delegated', destAddress: 'd1', value: 3, date: 1 },
      { kind: 'withdrawn', destAddress: 'd1', value: 1, date: 2 },
      staked('d2', '5', undefined),
      staked(undefined, '5', 3),
      { kind: 'sent', counterparty: 'd3', value: 9, date: 4 },
    ])

    expect(flows.get('d1')).toBe(2n * ML)
    expect([...flows.keys()]).toEqual(['d1'])
  })
})

test('formats rates, margins, ids and initials as mobile does', () => {
  expect(formatRate(null)).toBe('—')
  expect(formatRate(960)).toBe('9.6%')
  expect(formatRate(15)).toBe('0.2%')
  expect(formatRate(25)).toBe('0.3%')
  expect(formatRate(0)).toBe('0.0%')
  expect(formatRate(1234)).toBe('12.3%')
  expect(formatMargin(50)).toBe('5%')
  expect(formatMargin(236)).toBe('23.6%')
  expect(formatMargin(1)).toBe('0.1%')
  expect(formatMargin(null)).toBe('—')
  expect(shortenId('mpool1q8x7mz3kabcdefghv94kd2')).toBe(
    'mpool1q8x7mz3k…v94kd2',
  )
  expect(shortenId('short1abc')).toBe('short1abc')
  expect(shortenId('a'.repeat(21))).toBe('a'.repeat(21))
  expect(shortenId('a'.repeat(22))).toBe(`${'a'.repeat(14)}…${'a'.repeat(6)}`)
  expect(shortenId(POOL, 10, 4)).toBe('tpool10vs8…4ckn')
  expect(poolInitials(POOL)).toBe('0V')
  expect(poolInitials('mpool1qq8x')).toBe('QQ')
})

describe('stakingView', () => {
  const options = {
    transactions: [staked(DELEGATION, '1000', 100)],
    tipHeight: 739705,
    price: 0.5,
    hidden: false,
    maturityBlocks: 7200,
  }

  test('sums what was delegated and earned, and rates it', () => {
    const view = stakingView([delegation()], options)
    const apy = poolApyBasisPoints(
      {
        stakerAtoms: 40000n * ML,
        delegationsAtoms: 60000n * ML,
        costAtoms: ML,
        marginPerThousand: 100,
      },
      113n * ML,
      100,
      RATE_WINDOW_SECONDS,
    )

    expect(view).toMatchObject({
      empty: false,
      delegated: '1,000',
      worth: '≈ $500.00',
      rewards: '+100 ML',
      averageApy: formatRate(apy),
      count: 1,
      creating: [],
      note: 'Rewards compound into your delegation each block. Withdrawn coins are locked for 7,200 blocks (~10 days), and show in Locked coins until then.',
    })
    expect(view.cards).toEqual([
      {
        key: DELEGATION,
        status: 'active',
        hidden: false,
        initials: '0V',
        title: 'tpool10vs8…4ckn',
        subtitle: 'tdelg1kgxt68tq…wpskju',
        amount: '1,000 ML',
        rewards: '+100 ML',
        apy: `APY ${formatRate(apy)}`,
        margin: 'Margin 10%',
        decommissioned: false,
      },
    ])
  })

  test('details one delegation in its sheet', () => {
    const view = stakingView([delegation()], options)

    expect(view.sheet(DELEGATION)).toEqual({
      initials: '0V',
      title: 'tpool10vs8jd9w…su4ckn',
      poolId: POOL,
      rows: [
        { label: 'Delegated', value: '1,000 ML' },
        { label: 'Rewards earned', value: '+100 ML', accent: true },
        { label: 'Pool APY', value: view.averageApy },
        { label: 'Margin · cost', value: '10% · 1 ML / block' },
        { label: 'Delegation ID', value: DELEGATION, mono: true },
        { label: 'Since', value: '12 Sep 2026, 14:32' },
      ],
      decommissioned: false,
    })
    expect(view.sheet('missing')).toBeNull()
  })

  test('cannot tell rewards from a stake the history never saw', () => {
    const view = stakingView([delegation()], { ...options, transactions: [] })

    expect(view.rewards).toBe('—')
    expect(view.cards[0].rewards).toBeNull()
    expect(view.cards[0].amount).toBe('1,100 ML')
    expect(view.sheet(DELEGATION).rows[1]).toEqual({
      label: 'Rewards earned',
      value: '—',
      accent: false,
    })
  })

  test('marks a delegation made but not filled, and has nothing to say of it', () => {
    const view = stakingView(
      [delegation({ balance: atoms(0), creation_time: undefined })],
      { ...options, transactions: undefined },
    )

    expect(view.cards[0]).toMatchObject({
      status: 'ready',
      amount: '0 ML',
      rewards: null,
    })
    expect(view.rewards).toBe('+0 ML')
    expect(view.sheet(DELEGATION).rows[5].value).toBe('—')
  })

  test('a closed pool pays nothing and says so', () => {
    const view = stakingView([delegation({ decommissioned: true })], options)

    expect(view.cards[0]).toMatchObject({
      apy: 'APY 0.0%',
      decommissioned: true,
    })
    expect(view.sheet(DELEGATION).decommissioned).toBe(true)
    expect(DECOMMISSIONED).toBe('Decommissioned')
  })

  test('has no rate without blocks, margin or subsidy', () => {
    expect(
      stakingView([delegation({ pool_block_count: null })], options).averageApy,
    ).toBe('—')
    expect(
      stakingView(
        [delegation({ pool: pool({ margin_ratio_per_thousand: 'x' }) })],
        options,
      ).cards[0],
    ).toMatchObject({ apy: 'APY —', margin: 'Margin —' })
    expect(
      stakingView([delegation()], { ...options, tipHeight: 2000000 })
        .averageApy,
    ).toBe('—')
    expect(
      stakingView([delegation()], { ...options, tipHeight: 0 }).averageApy,
    ).toBe('—')
    expect(
      stakingView([delegation({ pool: undefined })], options).cards[0].margin,
    ).toBe('Margin —')
  })

  test('weighs the average rate by what is delegated, most first', () => {
    const big = delegation({
      delegation_id: 'big',
      pool_id: OTHER_POOL,
      balance: ml(3000),
      pool: pool({ margin_ratio_per_thousand: '0%' }),
    })
    const small = delegation({ delegation_id: 'small', balance: ml(1000) })
    const unrated = delegation({
      delegation_id: 'unrated',
      balance: ml(500),
      pool_block_count: undefined,
    })
    const view = stakingView([small, unrated, big], {
      ...options,
      transactions: [
        staked('big', '3000', 1),
        staked('small', '1000', 1),
        staked('unrated', '500', 1),
      ],
    })
    const rate = (margin) =>
      poolApyBasisPoints(
        {
          stakerAtoms: 40000n * ML,
          delegationsAtoms: 60000n * ML,
          costAtoms: ML,
          marginPerThousand: margin,
        },
        113n * ML,
        100,
        RATE_WINDOW_SECONDS,
      )

    expect(view.cards.map((card) => card.key)).toEqual([
      'big',
      'small',
      'unrated',
    ])
    expect(view.averageApy).toBe(
      formatRate(
        Number((3000n * BigInt(rate(0)) + 1000n * BigInt(rate(100))) / 4000n),
      ),
    )
    expect(view.delegated).toBe('4,500')
  })

  test('reads amounts given in atoms alone, and fractions of an ML', () => {
    const view = stakingView(
      [delegation({ balance: atoms(100050000000000n) })],
      { ...options, transactions: [staked(DELEGATION, '1000.5', 1)] },
    )

    expect(view.cards[0]).toMatchObject({
      amount: '1,000.5 ML',
      rewards: '+0 ML',
    })
  })

  test('never counts more delegated than the delegation holds', () => {
    const view = stakingView([delegation()], {
      ...options,
      transactions: [staked(DELEGATION, '2000', 1)],
    })

    expect(view.cards[0]).toMatchObject({
      amount: '1,100 ML',
      rewards: '+0 ML',
    })
  })

  test('takes an entry marked a delegation, but not unconfirmed, for a real one', () => {
    const view = stakingView([delegation({ mode: 'delegation' })], options)

    expect(view.cards).toHaveLength(1)
    expect(view.creating).toEqual([])
  })

  test('keeps the order of delegations that hold the same', () => {
    const view = stakingView(
      [
        delegation({ delegation_id: 'first' }),
        delegation({ delegation_id: 'second' }),
      ],
      { ...options, transactions: [] },
    )

    expect(view.cards.map((card) => card.key)).toEqual(['first', 'second'])
  })

  test('rates a wallet with nothing delegated yet by its first pool', () => {
    const view = stakingView([delegation({ balance: ml(0) })], {
      ...options,
      transactions: [],
    })

    expect(view.averageApy).toBe(view.cards[0].apy.replace('APY ', ''))
  })

  test('lists a delegation on its way first, until a block has it', () => {
    const creating = {
      type: 'Unconfirmed',
      poolId: OTHER_POOL,
      txid: 'tx1',
    }
    const view = stakingView([creating, delegation()], options)

    expect(view.creating).toEqual([
      {
        key: 'tx1',
        initials: 'QQ',
        title: 'mpool1qq8x…4kd2',
        note: 'Waiting for block confirmation (~2 min). You can add stake once it’s confirmed.',
      },
    ])
    expect(view.count).toBe(2)

    const landed = stakingView(
      [{ ...creating, poolId: POOL, txid: undefined }, delegation()],
      options,
    )
    expect(landed.creating).toEqual([])
    expect(landed.count).toBe(1)

    const keyless = stakingView([{ ...creating, txid: undefined }], options)
    expect(keyless.creating[0].key).toBe(OTHER_POOL)
    expect(keyless.empty).toBe(false)
  })

  test('ignores entries that are not delegations yet', () => {
    const view = stakingView(
      [{ type: 'Unconfirmed' }, delegation({ delegation_id: null })],
      options,
    )

    expect(view.empty).toBe(true)
    expect(view.count).toBe(0)
  })

  test('invites a first delegation when there is none', () => {
    const view = stakingView([], options)

    expect(view.empty).toBe(true)
    expect(view.delegated).toBe('0')
    expect(view.rewards).toBe('+0 ML')
    expect(view.averageApy).toBe('—')
    expect(view.note).toBe(
      'Rewards are added to your delegation automatically. Withdrawn coins are locked for 7,200 blocks (~10 days).',
    )
  })

  test('says less of the lock it cannot read', () => {
    expect(stakingView([], { ...options, maturityBlocks: null }).note).toBe(
      'Rewards are added to your delegation automatically.',
    )
    expect(
      stakingView([delegation()], { ...options, maturityBlocks: null }).note,
    ).toBe('Rewards compound into your delegation each block.')
  })

  test('masks the amounts but keeps the rates when hidden', () => {
    const view = stakingView([delegation()], { ...options, hidden: true })

    expect(view).toMatchObject({
      delegated: '••••••',
      worth: '•••',
      rewards: '•••',
    })
    expect(view.cards[0]).toMatchObject({
      amount: '••••••',
      rewards: '•••',
      hidden: true,
      margin: 'Margin 10%',
    })
    expect(view.sheet(DELEGATION).rows[0].value).toBe('••••••')
  })

  test('has no worth without a price', () => {
    expect(
      stakingView([delegation()], { ...options, price: null }).worth,
    ).toBeNull()
    expect(
      stakingView([delegation()], { ...options, price: undefined }).worth,
    ).toBeNull()
  })
})

describe('checkWithdrawal', () => {
  test.each([
    ['', false, null],
    ['0', false, null],
    ['abc', false, null],
    ['10', true, null],
    ['10.5', true, null],
    ['10.50000000001', false, 'Not enough ML in this delegation'],
  ])('takes %p out of 10.5 ML: valid %p', (amount, valid, message) => {
    expect(checkWithdrawal({ amount, balance: '10.5' })).toEqual({
      valid,
      message,
    })
  })

  test('treats a balance it cannot read as nothing', () => {
    expect(checkWithdrawal({ amount: '1', balance: 'x' })).toEqual({
      valid: false,
      message: 'Not enough ML in this delegation',
    })
  })
})

test('says how long withdrawn ML stays locked', () => {
  expect(withdrawalLock(7200)).toBe(
    'Withdrawn ML stays locked for 7,200 blocks (~10 days) before you can spend it.',
  )
  expect(withdrawalLock(null)).toBe(
    'Withdrawn ML stays locked for a while before you can spend it.',
  )
})

test('names a pool for the flow pill', () => {
  expect(
    poolPill(
      'tpool10vs8jd9wmgqx4u0zvyk7pymuja9ntcrecctt7kse2qrtrurcr66ssu4ckn',
    ),
  ).toEqual({ initials: '0V', label: 'tpool10vs8…4ckn' })
  expect(poolPill('')).toBeNull()
  expect(poolPill(undefined)).toBeNull()
})

describe('readinessOf', () => {
  const wallet = {
    utxos: [{}],
    balance: 5,
    unusedAddresses: { change: 'c', receive: 'r' },
    fetchingBalances: false,
    fetchingUtxos: false,
  }

  test('is ready with coins, a balance and fresh addresses to use', () => {
    expect(readinessOf(wallet)).toEqual({ ready: true, syncing: false })
  })

  test('is not ready while anything it needs is missing', () => {
    expect(readinessOf({ ...wallet, utxos: [] }).ready).toBe(false)
    expect(readinessOf({ ...wallet, balance: 0 }).ready).toBe(false)
    expect(
      readinessOf({ ...wallet, unusedAddresses: { receive: 'r' } }).ready,
    ).toBe(false)
    expect(
      readinessOf({ ...wallet, unusedAddresses: { change: 'c' } }).ready,
    ).toBe(false)
  })

  test('is syncing while balances or coins load', () => {
    expect(readinessOf({ ...wallet, fetchingBalances: true }).syncing).toBe(
      true,
    )
    expect(readinessOf({ ...wallet, fetchingUtxos: true }).syncing).toBe(true)
  })
})
