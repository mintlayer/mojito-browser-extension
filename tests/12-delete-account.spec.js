import { test, beforeEach, expect } from '@playwright/test'
import { useRestoreWallet } from './helpers//hooks/useRestore'
import { senderData } from './data/index.js'
let page

const deleteDescription = 'Save your seed phrase first'

const confirmDelete = async (sheet) => {
  await expect(
    sheet.getByRole('heading', { name: 'Delete this wallet?' }),
  ).toBeVisible()
  await expect(
    sheet.getByText('Sites connected to this wallet lose access to it.'),
  ).toBeVisible()
  await sheet
    .getByRole('switch', {
      name: 'I have saved the recovery phrase of this wallet',
    })
    .click()
  await sheet
    .getByRole('switch', { name: 'I understand this cannot be undone' })
    .click()
  await sheet.getByTestId('delete-wallet-continue').click()
}

const enterPassword = async (sheet) => {
  await expect(sheet.getByText(senderData.WALLET_NAME)).toBeVisible()
  await sheet
    .locator('input[placeholder="Password"]')
    .fill(senderData.WALLET_PASSWORD)
  await sheet.getByTestId('delete-wallet-submit').click()
}

beforeEach(async ({ page: newPage }) => {
  test.setTimeout(300000)
  page = newPage
  await useRestoreWallet(page, 'sender')
})

test('Delete account - cancel', async () => {
  await page.getByText('Settings').click()

  await expect(page.getByText(deleteDescription)).toBeVisible()
  await page.getByTestId('settings-delete').click()

  const sheet = page.getByTestId('delete-wallet-sheet')
  await expect(
    sheet.getByRole('heading', { name: 'Delete this wallet?' }),
  ).toBeVisible()
  await expect(sheet.getByTestId('delete-wallet-continue')).toBeDisabled()

  await sheet.getByTestId('delete-wallet-cancel').click()
  await expect(sheet).not.toBeVisible()
  await expect(page.getByTestId('settings-delete')).toBeVisible()
})

test('Delete account from settings', async () => {
  await page.getByText('Settings').click()

  await expect(page.getByText(deleteDescription)).toBeVisible()
  await page.getByTestId('settings-delete').click()

  const sheet = page.getByTestId('delete-wallet-sheet')
  await confirmDelete(sheet)
  await enterPassword(sheet)

  await expect(page.getByTestId('create-restore')).toBeVisible({
    timeout: 30000,
  })
})

test('Delete account from login', async () => {
  await page.getByText('Logout').click()

  await expect(page.getByText('Choose an account')).toBeVisible()
  await expect(page.getByText(senderData.WALLET_NAME)).toBeVisible()

  await page.getByTestId('delete-wallet-button').first().click()

  const sheet = page.getByTestId('delete-wallet-sheet')
  await confirmDelete(sheet)
  await enterPassword(sheet)

  await expect(page.getByTestId('create-restore')).toBeVisible({
    timeout: 30000,
  })
})
