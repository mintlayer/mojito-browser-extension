const GCM_IV_BYTES = 12
const GCM_TAG_BYTES = 16
const MIN_SALT_LENGTH = 16
const MAX_SECRET_LENGTH = 4096
const MAX_BYTE = 0xff
const SALT_PATTERN = /^[0-9a-zA-Z+/=]+$/

const BACKUP_SHAPE = {
  id: 'number',
  iv: {
    btcIv: 'string',
    mlTestnetPrivKeyIv: 'string',
    mlMainnetPrivKeyIv: 'string',
  },
  name: 'string',
  salt: 'string',
  tag: {
    btcTag: 'string',
    mlTestnetPrivKeyTag: 'string',
    mlMainnetPrivKeyTag: 'string',
  },
  seed: {
    btcEncryptedSeed: 'string',
    encryptedMlMainnetPrivateKey: 'string',
    encryptedMlTestnetPrivateKey: 'string',
  },
  walletsToCreate: ['string'],
}

const isRecord = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const matchesShape = (value, shape) => {
  if (Array.isArray(shape)) {
    return (
      Array.isArray(value) && value.every((item) => typeof item === shape[0])
    )
  }
  if (isRecord(shape)) {
    return (
      isRecord(value) &&
      Object.entries(shape).every(([key, inner]) =>
        matchesShape(value[key], inner),
      )
    )
  }
  return typeof value === shape
}

const isByteString = (value) =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= MAX_SECRET_LENGTH &&
  [...value].every((char) => char.charCodeAt(0) <= MAX_BYTE)

const hasLength = (length) => (value) =>
  isByteString(value) && value.length === length

const isPlausibleSalt = (value) =>
  value.length >= MIN_SALT_LENGTH &&
  value.length <= MAX_SECRET_LENGTH &&
  SALT_PATTERN.test(value)

const SECRET_RULES = {
  iv: hasLength(GCM_IV_BYTES),
  tag: hasLength(GCM_TAG_BYTES),
  seed: isByteString,
}

const hasPlausibleContent = (json) =>
  (json.walletType === undefined || typeof json.walletType === 'string') &&
  isPlausibleSalt(json.salt) &&
  Object.entries(SECRET_RULES).every(([group, rule]) =>
    Object.values(json[group]).every(rule),
  )

const isValidBackup = (json) =>
  matchesShape(json, BACKUP_SHAPE) && hasPlausibleContent(json)

export { GCM_IV_BYTES, GCM_TAG_BYTES, isByteString, isValidBackup }
