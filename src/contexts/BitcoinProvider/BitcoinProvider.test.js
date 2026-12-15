import { useContext } from 'react'
import { render, screen, waitFor } from '@testing-library/react'

import { AccountContext, SettingsContext } from '@Contexts'
import { Electrum } from '@APIs'

import { BitcoinContext, BitcoinProvider } from './BitcoinProvider'

jest.mock('@APIs', () => ({
  Electrum: {
    getLastBlockHeight: jest.fn(),
    cancelAllRequests: jest.fn(),
  },
}))

const Height = () => {
  const { currentBlockHeight } = useContext(BitcoinContext)
  return <span data-testid="height">{currentBlockHeight}</span>
}

const tree = (networkType) => (
  <AccountContext.Provider value={{ addresses: {}, accountID: 'acc' }}>
    <SettingsContext.Provider value={{ networkType }}>
      <BitcoinProvider>
        <Height />
      </BitcoinProvider>
    </SettingsContext.Provider>
  </AccountContext.Provider>
)

test('reads the tip of the network it is switched to at once', async () => {
  jest.spyOn(console, 'log').mockImplementation(() => {})
  Electrum.getLastBlockHeight
    .mockResolvedValueOnce(925000)
    .mockResolvedValueOnce(84000)
  const { rerender } = render(tree('mainnet'))
  await waitFor(() =>
    expect(screen.getByTestId('height')).toHaveTextContent('925000'),
  )

  rerender(tree('testnet'))

  await waitFor(() =>
    expect(screen.getByTestId('height')).toHaveTextContent('84000'),
  )
  expect(Electrum.getLastBlockHeight).toHaveBeenCalledTimes(2)
  console.log.mockRestore()
})
