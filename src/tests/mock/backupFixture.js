const bytes = (length, seed) =>
  String.fromCharCode(
    ...Array.from({ length }, (_, index) => (seed + index * 37) % 256),
  )

const backupFixture = () => ({
  name: 'Test Wallet',
  salt: '6207c335e0229517efade759a1b2c3d4',
  encryptionVersion: 3,
  iv: {
    btcIv: bytes(12, 1),
    mlTestnetPrivKeyIv: bytes(12, 2),
    mlMainnetPrivKeyIv: bytes(12, 3),
  },
  tag: {
    btcTag: bytes(16, 4),
    mlTestnetPrivKeyTag: bytes(16, 5),
    mlMainnetPrivKeyTag: bytes(16, 6),
  },
  seed: {
    btcEncryptedSeed: bytes(128, 7),
    encryptedMlTestnetPrivateKey: bytes(156, 8),
    encryptedMlMainnetPrivateKey: bytes(156, 9),
  },
  walletType: 'nativeSegwit',
  walletsToCreate: ['btc', 'ml'],
  htlsSecrets: {},
  id: 1,
})

export { bytes, backupFixture }
