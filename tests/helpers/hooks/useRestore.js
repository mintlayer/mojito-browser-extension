const { expect } = require('@playwright/test')
import { receiverData, senderData } from '../../data/index.js'

export const useRestoreWallet = async (page, walletType) => {
  const wallet = walletType === 'sender' ? senderData : receiverData
  const walletName = wallet.WALLET_NAME
  await page.goto('http://127.0.0.1:8000')
  await page.getByRole('button', { name: 'Import existing wallet' }).click()

  await expect(
    page.getByRole('heading', { name: 'Enter recovery phrase' }),
  ).toBeVisible()
  const seedFields = page.getByTestId('seed-word-input')
  await expect(seedFields).toHaveCount(12)
  await seedFields.first().fill(wallet.MNEMONIC.join(' '))
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(
    page.getByRole('heading', { name: 'Name this wallet' }),
  ).toBeVisible()
  await page.getByTestId('wallet-name-input').fill(walletName)
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(
    page.getByRole('heading', { name: 'Set a password' }),
  ).toBeVisible()
  await page
    .locator('input[placeholder="Password"]')
    .fill(wallet.WALLET_PASSWORD)
  await page
    .locator('input[placeholder="Repeat password"]')
    .fill(wallet.WALLET_PASSWORD)
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(
    page.getByRole('heading', { name: 'Your wallet is restored' }),
  ).toBeVisible({ timeout: 30000 })
  await page.getByRole('button', { name: 'Open wallet' }).click()

  await expect(page.getByText(walletName).first()).toBeVisible()
  await expect(
    page.getByTestId('crypto-item').filter({ hasText: 'Bitcoin' }),
  ).toBeVisible({ timeout: 30000 })
  await expect(
    page.getByTestId('crypto-item').filter({ hasText: 'Mintlayer' }),
  ).toBeVisible()
}
