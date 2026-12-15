const SEED_LENGTHS = [12, 24]
const GAP_COUNT = 3
const DECOY_COUNT = 3

const UNKNOWN_WORDS = 'Check the highlighted words.'
const BAD_CHECKSUM = 'That is not a valid recovery phrase.'

const normaliseWord = (word) => word.trim().toLowerCase()

const splitPhrase = (text) => {
  const words = normaliseWord(text)
  return words ? words.split(/\s+/) : []
}

const blankPhrase = (length) => Array.from({ length }, () => '')

const layOver = (phrase, at, words) => {
  const filled = [...phrase]
  words.slice(0, phrase.length - at).forEach((word, offset) => {
    filled[at + offset] = word
  })
  return filled
}

const unknownWordIndexes = (words, wordList) => {
  const known = new Set(wordList)
  return words.flatMap((word, index) =>
    word !== '' && !known.has(normaliseWord(word)) ? [index] : [],
  )
}

const checkPhrase = (words, wordList, validateMnemonic) => {
  const bad = unknownWordIndexes(words, wordList)
  if (bad.length > 0) return { valid: false, message: UNKNOWN_WORDS, bad }

  if (!validateMnemonic(words.map(normaliseWord).join(' '))) {
    return { valid: false, message: BAD_CHECKSUM, bad: [] }
  }

  return { valid: true, message: '', bad: [] }
}

const randomBelow = (bound) => {
  const limit = Math.floor(0x100000000 / bound) * bound
  const buffer = new Uint32Array(1)
  for (;;) {
    crypto.getRandomValues(buffer)
    if (buffer[0] < limit) return buffer[0] % bound
  }
}

const shuffled = (items) => {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = randomBelow(i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const pickGaps = (phrase, count) => {
  const words = new Set()
  const gaps = []
  for (const position of shuffled(phrase.map((_, index) => index))) {
    if (gaps.length === count) break
    if (words.has(phrase[position])) continue
    words.add(phrase[position])
    gaps.push(position)
  }
  return gaps.sort((a, b) => a - b)
}

const sample = (items, count) => {
  const out = [...items]
  const picked = Math.min(count, out.length)
  for (let i = 0; i < picked; i += 1) {
    const j = i + randomBelow(out.length - i)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out.slice(0, picked)
}

const pickDecoys = (phrase, wordList, count) => {
  const taken = new Set(phrase)
  const candidates = [...new Set(wordList)].filter((word) => !taken.has(word))
  return sample(candidates, count)
}

const buildPhraseChallenge = (
  phrase,
  wordList,
  { gapCount = GAP_COUNT, decoyCount = DECOY_COUNT } = {},
) => {
  const gaps = pickGaps(phrase, gapCount)
  return {
    gaps,
    bank: shuffled([
      ...gaps.map((gap) => phrase[gap]),
      ...pickDecoys(phrase, wordList, decoyCount),
    ]),
  }
}

export {
  SEED_LENGTHS,
  normaliseWord,
  splitPhrase,
  blankPhrase,
  layOver,
  unknownWordIndexes,
  checkPhrase,
  buildPhraseChallenge,
}
