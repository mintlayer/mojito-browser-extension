import { BTC } from '@Cryptos'

import {
  SEED_LENGTHS,
  blankPhrase,
  buildPhraseChallenge,
  checkPhrase,
  layOver,
  normaliseWord,
  splitPhrase,
  unknownWordIndexes,
} from './Mnemonic'

const PHRASE =
  'pave defy issue grant pear balance mad scatter summer weasel spend metal'.split(
    ' ',
  )
const WORD_LIST = BTC.getWordList()

test('offers 12 and 24 word phrases', () => {
  expect(SEED_LENGTHS).toEqual([12, 24])
})

test('normalises and splits typed or pasted text', () => {
  expect(normaliseWord('  Pave ')).toBe('pave')
  expect(splitPhrase(' Pave  defy\nissue\t')).toEqual(['pave', 'defy', 'issue'])
  expect(splitPhrase('   ')).toEqual([])
})

test('builds a blank phrase and lays words over it without growing it', () => {
  expect(blankPhrase(3)).toEqual(['', '', ''])
  expect(layOver(['a', '', ''], 1, ['b', 'c', 'd'])).toEqual(['a', 'b', 'c'])
})

test('points at words BIP-39 does not know and skips blanks', () => {
  expect(unknownWordIndexes(['pave', 'xyzzy', '', 'Defy'], WORD_LIST)).toEqual([
    1,
  ])
})

test('checks a phrase for unknown words, then for the checksum', () => {
  const unknown = [...PHRASE]
  unknown[3] = 'xyzzy'
  expect(checkPhrase(unknown, WORD_LIST, BTC.validateMnemonic)).toEqual({
    valid: false,
    message: 'Check the highlighted words.',
    bad: [3],
  })

  const swapped = [...PHRASE]
  ;[swapped[0], swapped[1]] = [swapped[1], swapped[0]]
  expect(checkPhrase(swapped, WORD_LIST, BTC.validateMnemonic)).toEqual({
    valid: false,
    message: 'That is not a valid recovery phrase.',
    bad: [],
  })

  expect(
    checkPhrase(
      PHRASE.map((word) => ` ${word.toUpperCase()}`),
      WORD_LIST,
      BTC.validateMnemonic,
    ),
  ).toEqual({ valid: true, message: '', bad: [] })
})

test('takes three distinct words out and mixes them with decoys', () => {
  const { gaps, bank } = buildPhraseChallenge(PHRASE, WORD_LIST)

  expect(gaps).toHaveLength(3)
  expect([...gaps].sort((a, b) => a - b)).toEqual(gaps)
  expect(bank).toHaveLength(6)
  expect(new Set(bank).size).toBe(6)
  gaps.forEach((gap) => expect(bank).toContain(PHRASE[gap]))
  const decoys = bank.filter(
    (word) => !gaps.some((gap) => PHRASE[gap] === word),
  )
  decoys.forEach((word) => {
    expect(PHRASE).not.toContain(word)
    expect(WORD_LIST).toContain(word)
  })
})

test('never asks for the same word twice when the phrase repeats one', () => {
  const repeated = ['zoo', 'zoo', 'zoo', 'zoo', 'abandon']
  const { gaps, bank } = buildPhraseChallenge(repeated, WORD_LIST, {
    gapCount: 3,
    decoyCount: 1,
  })

  expect(gaps).toHaveLength(2)
  expect(gaps.map((gap) => repeated[gap]).sort()).toEqual(['abandon', 'zoo'])
  expect(bank).toHaveLength(3)
})

test('draws again instead of skewing towards low values', () => {
  const spy = jest
    .spyOn(global.crypto, 'getRandomValues')
    .mockImplementationOnce((buffer) => {
      buffer[0] = 0xffffffff
      return buffer
    })

  const { gaps } = buildPhraseChallenge(PHRASE, WORD_LIST)

  expect(gaps).toHaveLength(3)
  spy.mockRestore()
})

test('skips decoys the phrase already uses', () => {
  const values = [0, 1, 0, 0, 2]
  const spy = jest
    .spyOn(global.crypto, 'getRandomValues')
    .mockImplementation((buffer) => {
      buffer[0] = values.length ? values.shift() : 0
      return buffer
    })

  const { gaps, bank } = buildPhraseChallenge(['a', 'b'], ['a', 'b', 'c'], {
    gapCount: 1,
    decoyCount: 1,
  })

  expect(gaps).toEqual([1])
  expect([...bank].sort()).toEqual(['b', 'c'])
  spy.mockRestore()
})

test('builds the quiz without decoys when the word list has none to give', () => {
  const phrase = ['w0', 'w1', 'w2']

  const empty = buildPhraseChallenge(phrase, [], { gapCount: 2 })
  expect(empty.gaps).toHaveLength(2)
  expect([...empty.bank].sort()).toEqual(
    empty.gaps.map((gap) => phrase[gap]).sort(),
  )

  const short = buildPhraseChallenge(phrase, ['w0', 'd0', 'd0', 'w2'], {
    gapCount: 1,
    decoyCount: 3,
  })
  expect(short.bank).toHaveLength(2)
  expect(short.bank).toContain('d0')
})

test('never offers the same decoy twice', () => {
  const { bank } = buildPhraseChallenge(['w0'], ['d0', 'd0', 'd0', 'd1'], {
    gapCount: 1,
    decoyCount: 2,
  })

  expect([...bank].sort()).toEqual(['d0', 'd1', 'w0'])
})

test('builds the quiz from unbiased draws in a fixed order', () => {
  const draws = [1, 0xffffffff, 2, 0, 4, 0, 1]
  const spy = jest
    .spyOn(global.crypto, 'getRandomValues')
    .mockImplementation((buffer) => {
      buffer[0] = draws.length ? draws.shift() : 0
      return buffer
    })

  const challenge = buildPhraseChallenge(
    ['w0', 'w1', 'w2', 'w3'],
    ['w0', 'w1', 'w2', 'w3', 'd0', 'd1'],
    { gapCount: 2, decoyCount: 1 },
  )

  expect(challenge).toEqual({ gaps: [0, 3], bank: ['d0', 'w3', 'w0'] })
  expect(spy).toHaveBeenCalledTimes(7)
  spy.mockRestore()
})
