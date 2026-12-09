import { expect, test, beforeEach } from '@playwright/test'
import { useRestoreWallet } from './helpers//hooks/useRestore'
import { useSetTestnet } from './helpers/hooks/useSetTestnet'
import { receiverData } from './data/index.js'

let page

beforeEach(async ({ page: newPage }) => {
  page = newPage
  await useRestoreWallet(page, 'sender')
  await useSetTestnet(page)
})

test('Create BTC transaction', async () => {
  test.setTimeout(300000)
  await page.getByTestId('crypto-item').filter({ hasText: 'Bitcoin' }).click()
  await page.getByTestId('asset-send').click()

  await expect(page.getByRole('heading', { name: 'Send' })).toBeVisible()
  await expect(page.getByTestId('asset-picker')).toContainText('Bitcoin')
  await page
    .getByTestId('send-recipient')
    .fill(receiverData.BTC_RECEIVING_ADDRESS)
  await page.getByTestId('step-continue').click()

  await expect(page.getByRole('heading', { name: 'Amount' })).toBeVisible()
  await page.getByTestId('send-amount').fill('0.00000001')
  await page.getByRole('button', { name: /^Fast/ }).click()
  await expect(page.getByTestId('send-fee')).toContainText('BTC', {
    timeout: 30000,
  })
  await page.getByTestId('step-continue').click()

  await expect(page.getByRole('heading', { name: 'Review' })).toBeVisible({
    timeout: 30000,
  })
  await expect(page.getByText(receiverData.BTC_RECEIVING_ADDRESS)).toBeVisible()
  await expect(page.getByText('Network fee')).toBeVisible()

  await page.getByTestId('review-confirm').click()
  await page.fill(
    'input[placeholder="Enter your password"]',
    receiverData.WALLET_PASSWORD,
  )

  await page.route('*/**/tx', async (route) => {
    await route.fulfill({
      body: JSON.stringify({
        txid: 'a6a3d270fa33eb7fca6f6d2f56c0c3c431f9cad51b2a7881208b5e8f4ec12dcf',
      }),
      contentType: 'application/json',
    })
  })

  await page.getByTestId('review-send').click()

  await expect(page.getByTestId('sent-screen')).toBeVisible({
    timeout: 30000,
  })
  await expect(page.getByTestId('sent-txid')).toContainText('TX a6a3d2')
})
