import { render, screen, fireEvent } from '@testing-library/react'
import SettingsRow from './SettingsRow'

test('a row that goes somewhere is a button and ends in a chevron', () => {
  const onClick = jest.fn()
  render(
    <SettingsRow
      icon="globe"
      title="Network"
      value="Mainnet"
      onClick={onClick}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: /Network/ }))
  expect(onClick).toHaveBeenCalledTimes(1)
  expect(screen.getByText('Mainnet')).toBeInTheDocument()
  expect(screen.getByTestId('icon-chevron_r')).toBeInTheDocument()
})

test('a link row opens in a new tab', () => {
  render(
    <SettingsRow
      icon="shield"
      title="Terms & privacy"
      href="https://example.org/privacy"
    />,
  )
  const link = screen.getByRole('link', { name: /Terms & privacy/ })
  expect(link).toHaveAttribute('href', 'https://example.org/privacy')
  expect(link).toHaveAttribute('target', '_blank')
})

test('a plain row has no chevron', () => {
  render(
    <SettingsRow
      icon="info"
      title="Version"
      value="2.1.0"
    />,
  )
  expect(screen.queryByTestId('icon-chevron_r')).not.toBeInTheDocument()
})

test('shows a subtitle in its tone and a danger tone on the icon', () => {
  const { rerender } = render(
    <SettingsRow
      icon="trash"
      title="Delete wallet"
      subtitle="Removes it from this device"
      tone="danger"
      dataTestId="row"
    />,
  )
  const subtitle = screen.getByText('Removes it from this device')
  expect(subtitle.className).toBe('subtitle ')
  expect(screen.getByTestId('icon-trash').parentElement).toHaveClass('danger')

  rerender(
    <SettingsRow
      icon="share"
      title="Back up wallet"
      subtitle="Backup failed"
      subtitleTone="danger"
      dataTestId="row"
    />,
  )
  expect(screen.getByText('Backup failed')).toHaveClass('subtitleDanger')
  expect(screen.getByTestId('icon-share').parentElement).toHaveClass('default')
})

test('a trailing control replaces the chevron and a plain row is not pressable', () => {
  const { rerender } = render(
    <SettingsRow
      icon="lock"
      title="Lock"
      trailing={<span data-testid="switch" />}
      onClick={jest.fn()}
      dataTestId="row"
    />,
  )
  expect(screen.getByTestId('switch')).toBeInTheDocument()
  expect(screen.queryByTestId('icon-chevron_r')).not.toBeInTheDocument()
  expect(screen.getByTestId('row')).toHaveClass('pressable')
  expect(screen.getByTestId('row')).toHaveAttribute('type', 'button')

  rerender(
    <SettingsRow
      icon="info"
      title="Version"
      dataTestId="row"
    />,
  )
  expect(screen.getByTestId('row').tagName).toBe('DIV')
  expect(screen.getByTestId('row').className).toBe('row ')
  expect(screen.getByTestId('row').querySelector('.value')).toBeNull()
  expect(screen.getByTestId('row').querySelector('.subtitle')).toBeNull()
})

test('a link row does not leak the referrer', () => {
  render(
    <SettingsRow
      icon="mail"
      title="Support"
      href="mailto:support@example.org"
      dataTestId="row"
    />,
  )
  expect(screen.getByTestId('row')).toHaveAttribute('rel', 'noreferrer')
  expect(screen.getByTestId('row')).toHaveClass('pressable')
  expect(screen.getByTestId('icon-chevron_r')).toBeInTheDocument()
})
