import { Cipher } from '@Cryptos'

import { bytes, backupFixture } from '../../../../tests/mock/backupFixture'
import {
  GCM_IV_BYTES,
  GCM_TAG_BYTES,
  isByteString,
  isValidBackup,
} from './validateBackup'

const withChange = (change) => {
  const json = backupFixture()
  change(json)
  return json
}

test('accepts a backup exactly as the wallet exports it', () => {
  expect(isValidBackup(backupFixture())).toBe(true)
  expect(isValidBackup(JSON.parse(JSON.stringify(backupFixture())))).toBe(true)
})

test('accepts a legacy backup without walletType and with extra fields', () => {
  expect(
    isValidBackup(
      withChange((json) => {
        delete json.walletType
        json.passkeyBlob = { credentialId: 'abc' }
      }),
    ),
  ).toBe(true)
})

test.each([
  ['null', () => null],
  ['an array', () => []],
  ['a string', () => 'backup'],
])('rejects %s', (_, make) => {
  expect(isValidBackup(make())).toBe(false)
})

test.each([
  ['a missing id', (json) => delete json.id],
  ['a string id', (json) => (json.id = '1')],
  ['a missing name', (json) => delete json.name],
  ['a missing salt', (json) => delete json.salt],
  ['a null iv group', (json) => (json.iv = null)],
  ['an array iv group', (json) => (json.iv = [])],
  ['a string seed group', (json) => (json.seed = 'seed')],
  ['a missing tag key', (json) => delete json.tag.btcTag],
  ['a numeric seed key', (json) => (json.seed.btcEncryptedSeed = 5)],
  ['walletsToCreate as a string', (json) => (json.walletsToCreate = 'btc')],
  ['a numeric asset', (json) => (json.walletsToCreate = ['btc', 1])],
  ['a numeric walletType', (json) => (json.walletType = 5)],
])('rejects %s', (_, change) => {
  expect(isValidBackup(withChange(change))).toBe(false)
})

test('accepts an empty asset list', () => {
  expect(isValidBackup(withChange((json) => (json.walletsToCreate = [])))).toBe(
    true,
  )
})

test('checks the salt against its plausible length and alphabet', () => {
  const salt = (value) => withChange((json) => (json.salt = value))

  expect(isValidBackup(salt('a'.repeat(15)))).toBe(false)
  expect(isValidBackup(salt('a'.repeat(16)))).toBe(true)
  expect(isValidBackup(salt('a'.repeat(4096)))).toBe(true)
  expect(isValidBackup(salt('a'.repeat(4097)))).toBe(false)
  expect(isValidBackup(salt('aaaaaaaaaaaaaaa-'))).toBe(false)
  expect(isValidBackup(salt(`-${'a'.repeat(16)}`))).toBe(false)
  expect(isValidBackup(salt('Az09+/=Az09+/=Az'))).toBe(true)
})

test('holds the IVs and tags to the sizes AES-GCM produces', () => {
  expect(GCM_IV_BYTES).toBe(Cipher.IVSIZE)
  expect(GCM_TAG_BYTES).toBe(16)

  const iv = (value) => withChange((json) => (json.iv.btcIv = value))
  expect(isValidBackup(iv(bytes(11, 1)))).toBe(false)
  expect(isValidBackup(iv(bytes(13, 1)))).toBe(false)

  const tag = (value) =>
    withChange((json) => (json.tag.mlMainnetPrivKeyTag = value))
  expect(isValidBackup(tag(bytes(15, 1)))).toBe(false)
  expect(isValidBackup(tag(bytes(17, 1)))).toBe(false)
})

test('checks every value in the secret groups, extras included', () => {
  expect(
    isValidBackup(withChange((json) => (json.iv.extraIv = bytes(11, 1)))),
  ).toBe(false)
  expect(isValidBackup(withChange((json) => (json.seed.extra = '')))).toBe(
    false,
  )
  expect(
    isValidBackup(withChange((json) => (json.iv.extraIv = [...bytes(12, 1)]))),
  ).toBe(false)
  expect(
    isValidBackup(
      withChange((json) => (json.seed.btcEncryptedSeed = `${bytes(10, 1)}€`)),
    ),
  ).toBe(false)
})

test('reads a byte string as one char per byte, up to a sane length', () => {
  expect(isByteString('')).toBe(false)
  expect(isByteString(5)).toBe(false)
  expect(isByteString(['a', 'b'])).toBe(false)
  expect(isByteString('\u0000\u00ff')).toBe(true)
  expect(isByteString('\u0100')).toBe(false)
  expect(isByteString('x'.repeat(4096))).toBe(true)
  expect(isByteString('x'.repeat(4097))).toBe(false)
})
