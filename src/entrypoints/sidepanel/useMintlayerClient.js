import { useEffect, useRef } from 'react'
import { Client, MintlayerApiProvider } from '@mintlayer/sdk'

import { EnvVars } from '@Constants'

const SEPARATOR = ','

const listOf = (key) => (key ? key.split(SEPARATOR) : [])

// The SDK's hardcoded fallback API server for mainnet is often
// unreachable, which fails the whole init ("Failed to fetch") and
// blocks connect approvals. Point it at the same servers the
// wallet's own Mintlayer API service uses instead.
const serverOf = (networkType) =>
  networkType === 'testnet'
    ? EnvVars.TESTNET_MINTLAYER_SERVERS[0]
    : EnvVars.MAINNET_MINTLAYER_SERVERS[0]

export const useMintlayerClient = ({
  mlAddresses,
  networkType,
  navigate,
  AccountProvider,
  setClient,
}) => {
  const navigateRef = useRef(navigate)
  const receivingKey = mlAddresses?.mlReceivingAddresses?.join(SEPARATOR) || ''
  const changeKey = mlAddresses?.mlChangeAddresses?.join(SEPARATOR) || ''

  useEffect(() => {
    navigateRef.current = navigate
  }, [navigate])

  useEffect(() => {
    setClient(null)
    if (!receivingKey) return undefined
    let current = true
    const create = async () => {
      const server = serverOf(networkType)
      const client = await Client.create({
        network: networkType,
        apiProvider: new MintlayerApiProvider(server, `${server}/batch`),
        accountProvider: new AccountProvider(
          {
            addressesByChain: {
              mintlayer: {
                receiving: listOf(receivingKey),
                change: listOf(changeKey),
              },
            },
          },
          (...args) => navigateRef.current(...args),
        ),
      })
      await client.connect()
      if (current) setClient(client)
    }
    create().catch((error) => {
      console.error('Failed to initialize Mintlayer Connect SDK:', error)
    })
    return () => {
      current = false
    }
  }, [receivingKey, changeKey, networkType, AccountProvider, setClient])
}
