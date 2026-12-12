import { submitWalletDelegationOnce } from './relay'

const txid = 'a'.repeat(64)
const signedHex = '00aA'
const testnet = {
  kind: 'testnet',
  genesisId: 'acf37a3f1745238c45db2e4a6e0f087989e4bfcc1c431dbe31028299f485cd97',
}
const mainnet = {
  kind: 'mainnet',
  genesisId: '2cf01f196066bb6f3a4856deb7999294ff520f633fe48e118e8044390e409870',
}
const response = (status, body) => ({
  ok: status === 200,
  json: async () => body,
})

test.each([testnet, mainnet])(
  'uses the established relay for %j once and returns only the checked receipt',
  async (network) => {
    const request = jest.fn().mockResolvedValue(response(200, { tx_id: txid }))
    await expect(
      submitWalletDelegationOnce(
        { network, signedHex, txid },
        { request, enabled: { [network.kind]: true } },
      ),
    ).resolves.toEqual({ txid, network, status: 'submitted' })
    expect(request).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledWith(
      `https://mojito-api.mintlayer.org/mintlayer/${network.kind}/transaction`,
      expect.objectContaining({
        method: 'POST',
        body: signedHex,
        redirect: 'error',
        credentials: 'omit',
      }),
    )
  },
)

test.each([
  () => Promise.reject(new Error('timeout')),
  () => Promise.resolve(response(503, { error: 'unavailable' })),
  () => Promise.resolve(response(200, { tx_id: 'b'.repeat(64) })),
  () =>
    Promise.resolve({
      ok: true,
      json: async () => {
        throw new Error('unexpected receipt')
      },
    }),
])(
  'does not reroute or leak bytes for an ambiguous relay response',
  async (failure) => {
    const request = jest.fn(failure)
    await expect(
      submitWalletDelegationOnce(
        { network: testnet, signedHex, txid },
        { request, enabled: { testnet: true } },
      ),
    ).rejects.toMatchObject({
      code: 'DELEGATION_SUBMISSION_UNCERTAIN',
      txid,
      network: testnet,
    })
    expect(request).toHaveBeenCalledTimes(1)
  },
)

test('rejects unknown, generic or mixed genesis networks, and malformed transactions before networking', async () => {
  const request = jest.fn()
  for (const input of [
    { network: 'testnet', signedHex, txid },
    { network: { ...mainnet, genesisId: testnet.genesisId }, signedHex, txid },
    { network: mainnet, signedHex, txid: 'wrong' },
    { network: mainnet, signedHex: 'a00', txid },
  ]) {
    await expect(
      submitWalletDelegationOnce(input, {
        request,
        enabled: { mainnet: true, testnet: true },
      }),
    ).rejects.toThrow('Invalid wallet delegation submission')
  }
  expect(request).not.toHaveBeenCalled()
})
