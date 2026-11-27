// @ts-nocheck
const { test, expect } = require('@playwright/test')
import { WALLET_NAME, WALLET_PASSWORD } from './data/crate-restore.js'

test('Create account', async ({ page }) => {
  test.setTimeout(190000)
  await page.goto('http://127.0.0.1:8000')

  const createRestore = page.getByTestId('create-restore')
  await expect(createRestore).toBeVisible()
  await expect(createRestore.locator('h1')).toHaveText('Mojito')
  await expect(
    createRestore.getByText(
      'Self-custody wallet for Bitcoin and Mintlayer tokens.',
      {
        exact: false,
      },
    ),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Create a new wallet' }).click()

  await expect(
    page.getByRole('heading', { name: 'Secret recovery phrase' }),
  ).toBeVisible()
  await expect(page.getByTestId('recovery-phrase-saved')).toBeDisabled()
  await page.getByTestId('seed-phrase-reveal').click()

  const words = await page
    .locator('[data-testid="seed-word-cell"] span:last-child')
    .allTextContents()
  expect(words).toHaveLength(12)

  await page.getByTestId('recovery-phrase-saved').click()

  await expect(
    page.getByRole('heading', { name: 'Confirm your phrase' }),
  ).toBeVisible()
  const gaps = await page
    .getByLabel(/^Word \d+, missing$/)
    .evaluateAll((cells) =>
      cells.map((cell) =>
        Number(cell.getAttribute('aria-label').match(/\d+/)[0]),
      ),
    )
  expect(gaps).toHaveLength(3)
  for (const position of gaps) {
    await page
      .getByTestId('word-bank-chip')
      .filter({ hasText: new RegExp(`^${words[position - 1]}$`) })
      .click()
  }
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
    page.getByRole('heading', { name: 'Your wallet is ready' }),
  ).toBeVisible({ timeout: 30000 })
  await page.getByRole('button', { name: 'Open wallet' }).click()

  await expect(page.getByText(WALLET_NAME).first()).toBeVisible()

  await expect(
    page.getByTestId('crypto-item').filter({ hasText: 'Bitcoin' }),
  ).toBeVisible({ timeout: 30000 })
  await expect(
    page.getByTestId('crypto-item').filter({ hasText: 'Mintlayer' }),
  ).toBeVisible()
})
