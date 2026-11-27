global.structuredClone = (val) => JSON.parse(JSON.stringify(val))

import { IndexedDB } from '@Databases'

import { deleteAccount, getAccount, updateAccount } from './Account'

const allAccounts = async () => IndexedDB.getAll(await IndexedDB.loadAccounts())

const seedAccount = async (record) =>
  IndexedDB.save(await IndexedDB.loadAccounts(), record)

beforeEach(async () => {
  await IndexedDB.clearDatabase()
})

test('updates the stored account and keeps its other fields', async () => {
  const id = await seedAccount({ name: 'Main', salt: 'old', walletType: 'x' })

  const updated = await updateAccount(id, { salt: 'new' })

  expect(updated).toEqual({ id, name: 'Main', salt: 'new', walletType: 'x' })
  expect(await getAccount(id)).toEqual(updated)
  expect(await allAccounts()).toHaveLength(1)
})

test('never brings a deleted account back as a nameless one', async () => {
  const id = await seedAccount({ name: 'Main', salt: 'old' })
  await deleteAccount(id)

  await expect(
    updateAccount(id, { salt: 'new', encryptionVersion: 3 }),
  ).rejects.toThrow(`Account ${id} no longer exists`)

  expect(await allAccounts()).toEqual([])
})

test('a delete racing an update leaves no record behind', async () => {
  const id = await seedAccount({ name: 'Main', salt: 'old' })

  await Promise.allSettled([
    updateAccount(id, { salt: 'new' }),
    deleteAccount(id),
  ])

  expect(await allAccounts()).toEqual([])
})

test('an update racing a delete leaves no record behind', async () => {
  const id = await seedAccount({ name: 'Main', salt: 'old' })

  await Promise.allSettled([
    deleteAccount(id),
    updateAccount(id, { salt: 'new' }),
  ])

  expect(await allAccounts()).toEqual([])
})
