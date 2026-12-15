import { render, screen } from '@testing-library/react'
import { SettingsContext } from '@Contexts'
import Logo from './Logo'

describe('Logo', () => {
  test.each(['mainnet', 'testnet'])('reads the same on %s', (networkType) => {
    render(
      <SettingsContext.Provider value={{ networkType }}>
        <Logo />
      </SettingsContext.Provider>,
    )

    expect(screen.getByTestId('logo')).toBeInTheDocument()
    expect(screen.getByTestId('logo-name')).toHaveTextContent(/^Mojito$/)
    expect(screen.getByTestId('logo-name').children).toHaveLength(0)
    expect(screen.getByTestId('logo-container')).not.toHaveTextContent(
      /testnet/i,
    )
  })
})
