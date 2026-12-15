const { expect } = require('@playwright/test')
import { useLogin } from './useLogin.js'

export const useSetTestnet = async (page) => {
  await page.getByText('Settings').click()

  await page.getByTestId('settings-testnet').click()
  await page.getByRole('radio', { name: /Testnet/ }).click()
  await useLogin(page)

  await expect(
    page.getByTestId('crypto-item').filter({ hasText: 'Mintlayer' }),
  ).toBeVisible({
    timeout: 30000,
  })
  await expect(
    page.getByTestId('crypto-item').filter({ hasText: 'Bitcoin' }),
  ).toBeVisible()
}
