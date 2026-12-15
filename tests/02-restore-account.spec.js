// @ts-check
const { test, expect } = require('@playwright/test')
import { WALLET_NAME, WALLET_PASSWORD, MNEMONIC } from './data/crate-restore.js'

const restoreAccountTest = async ({ page }) => {
  test.setTimeout(190000)
  await page.goto('http://127.0.0.1:8000')

  await expect(page.locator('h1')).toHaveText('Mojito')
  await expect(page.locator('h2')).toHaveText(
    'A fresh way to hold Mintlayer assets',
  )

  await page.getByText('Import existing wallet').click()

  await expect(
    page.getByRole('heading', { name: 'Enter recovery phrase' }),
  ).toBeVisible()
  const seedFields = page.getByTestId('seed-word-input')
  await expect(seedFields).toHaveCount(12)
  await seedFields.first().fill(MNEMONIC.join(' '))
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(
    page.getByRole('heading', { name: 'Name this wallet' }),
  ).toBeVisible()
  await page.getByTestId('wallet-name-input').fill(WALLET_NAME)
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(
    page.getByRole('heading', { name: 'Set a password' }),
  ).toBeVisible()
  await page.locator('input[placeholder="Password"]').fill(WALLET_PASSWORD)
  await page
    .locator('input[placeholder="Repeat password"]')
    .fill(WALLET_PASSWORD)
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(
    page.getByRole('heading', { name: 'Your wallet is restored' }),
  ).toBeVisible({ timeout: 30000 })
  await page.getByRole('button', { name: 'Open wallet' }).click()

  await expect(page.getByText(WALLET_NAME).first()).toBeVisible()

  await expect(
    page.getByTestId('crypto-item').filter({ hasText: 'Bitcoin' }),
  ).toBeVisible({ timeout: 30000 })
  await expect(
    page.getByTestId('crypto-item').filter({ hasText: 'Mintlayer' }),
  ).toBeVisible()
}

test('Restore account', restoreAccountTest)

export const login = async (page) => {
  await restoreAccountTest({ page })
}
