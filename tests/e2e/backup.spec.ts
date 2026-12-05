import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { gunzipSync, gzipSync } from 'node:zlib'

const bookId = 'local-backup-test'
const day = '2026-12-01'
const practice = { reading: ['bell'], dictation: ['bell'] }
const fixture = {
  RecordDB: {
    wordRecords: [{ id: 11, word: 'bell', dict: bookId, chapter: 0, timeStamp: 1796083200, timing: [100], wrongCount: 1, mistakes: {} }],
    chapterRecords: [{ id: 12, dict: bookId, chapter: 0, timeStamp: 1796083200, time: 10, wordCount: 1, wordRecordIds: [11] }],
  },
  DailyVocabularyPlan: {
    goals: [{ id: 'active', reading: 5, dictation: 3, estimateBookId: bookId }],
    days: [{ day, fed: 1, completed: true, practiced: practice }],
    bookDays: [{ bookId, day, fed: 1, practiced: practice, today: practice, reward: { id: 'meal', food: 'fish' } }],
    words: [{ bookId, word: 'bell', read: true, dictated: true }],
    pet: [{ id: 'cat', lastFood: 'fish' }],
  },
  LocalWordBooks: {
    books: [
      {
        id: bookId,
        name: '备份测试词书',
        description: '从本地文件导入',
        category: '我的词书',
        tags: ['我的词书'],
        url: `local-wordbook:${bookId}`,
        length: 1,
        chapterCount: 1,
        wordSets: [{ id: 'lesson', name: '第一课', length: 1 }],
        language: 'en',
        languageCategory: 'en',
        createdAt: 1,
      },
    ],
    wordLists: [{ id: bookId, words: [{ name: 'bell', trans: ['铃（声）'] }] }],
  },
}

async function useFixture(page: Page, mode: 'seed' | 'clear' | 'read') {
  return page.evaluate(
    async ({ fixture, mode }) => {
      const result: Record<string, Record<string, unknown[]>> = {}
      for (const [databaseName, tables] of Object.entries(fixture)) {
        const database = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open(databaseName)
          request.onsuccess = () => resolve(request.result)
          request.onerror = () => reject(request.error)
        })
        try {
          const tableNames = Object.keys(tables)
          const transaction = database.transaction(tableNames, mode === 'read' ? 'readonly' : 'readwrite')
          const finished = new Promise<void>((resolve, reject) => {
            transaction.oncomplete = () => resolve()
            transaction.onabort = () => reject(transaction.error)
          })
          result[databaseName] = {}
          for (const [name, rows] of Object.entries(tables)) {
            const store = transaction.objectStore(name)
            if (mode === 'read') {
              const request = store.getAll()
              request.onsuccess = () => {
                result[databaseName][name] = request.result
              }
            } else {
              store.clear()
              if (mode === 'seed') for (const row of rows) store.put(row)
            }
          }
          await finished
        } finally {
          database.close()
        }
      }
      return result
    },
    { fixture, mode },
  )
}

test.beforeEach(async ({ page }) => {
  await page.route('**/dict.youdao.com/**', (route) => route.abort())
  await page.addInitScript(() => {
    localStorage.setItem('qwerty-learner-current-user', JSON.stringify({ id: 'e2e-user', name: '测试用户' }))
    localStorage.setItem('hasSeenEnhancedPromotion', 'true')
  })
  await page.goto('/')
  await page.getByRole('navigation', { name: '任务栏' }).getByRole('button', { name: '设置', exact: true }).click()
  await page.getByRole('dialog', { name: '设置' }).getByRole('tab', { name: '数据设置' }).click()
  await expect
    .poll(() => page.evaluate(async () => (await indexedDB.databases()).map(({ name }) => name)))
    .toEqual(expect.arrayContaining(Object.keys(fixture)))
  await useFixture(page, 'seed')
})

async function exportBackup(page: Page) {
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出数据', exact: true }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.gz$/)
  const path = await download.path()
  return JSON.parse(gunzipSync(await readFile(path)).toString())
}

async function importBackup(page: Page, backup: unknown) {
  await page
    .getByRole('dialog', { name: '设置' })
    .locator('input[type=file]')
    .setInputFiles({
      name: 'learning-backup.gz',
      mimeType: 'application/gzip',
      buffer: gzipSync(JSON.stringify(backup)),
    })
}

test('restores exercise records, daily plan, pet progress and custom books from one backup', async ({ page }) => {
  const backup = await exportBackup(page)
  expect(Object.keys(backup.databases).sort()).toEqual(Object.keys(fixture).sort())
  await useFixture(page, 'clear')

  await importBackup(page, backup)
  await expect(page.getByText('备份已恢复。')).toBeVisible()
  await expect.poll(() => useFixture(page, 'read')).toEqual(fixture)

  const settings = page.getByRole('dialog', { name: '设置' })
  await settings.getByRole('button', { name: '关闭设置' }).click()
  await page.getByRole('link', { name: '单词计划', exact: true }).click()
  const plan = page.getByRole('region', { name: '单词计划' })
  await expect(plan.getByRole('combobox', { name: '词书' })).toHaveValue(bookId)
  await expect(plan.getByLabel('每天背词数')).toHaveValue('5')
})

test('restores the original backup format without replacing the daily plan or custom books', async ({ page }) => {
  const { databases } = await exportBackup(page)
  const legacy = databases.RecordDB
  legacy.data.data.find(({ tableName }: { tableName: string }) => tableName === 'wordRecords').rows[0].word = 'spell'
  await importBackup(page, legacy)

  await expect(page.getByText('备份已恢复。')).toBeVisible()
  await expect
    .poll(() => useFixture(page, 'read'))
    .toEqual({
      ...fixture,
      RecordDB: {
        ...fixture.RecordDB,
        wordRecords: [{ ...fixture.RecordDB.wordRecords[0], word: 'spell' }],
      },
    })
})

test('installs the default books when restoring a backup from before they were editable', async ({ page }) => {
  const backup = await exportBackup(page)
  backup.databases.LocalWordBooks.data.databaseVersion = 1

  await importBackup(page, backup)
  await expect(page.getByText('备份已恢复。')).toBeVisible()
  const records = await useFixture(page, 'read')
  const books = records.LocalWordBooks.books
  expect(books).toEqual(
    expect.arrayContaining([
      fixture.LocalWordBooks.books[0],
      expect.objectContaining({ id: 'brooke-reading-vocab', length: 39 }),
      expect.objectContaining({ id: 're-vocab', length: 80 }),
    ]),
  )
})

test('leaves all existing data intact when the last database contains an invalid row', async ({ page }) => {
  const backup = await exportBackup(page)
  backup.databases.RecordDB.data.data.find(({ tableName }: { tableName: string }) => tableName === 'wordRecords').rows[0].word = 'spell'
  delete backup.databases.LocalWordBooks.data.data.find(({ tableName }: { tableName: string }) => tableName === 'wordLists').rows[0].id

  await importBackup(page, backup)
  await expect(page.getByRole('alert')).toHaveText('导入失败，原有数据已保留。')
  await expect.poll(() => useFixture(page, 'read')).toEqual(fixture)
})

test('rolls back earlier databases when writing restored books fails', async ({ page }) => {
  const backup = await exportBackup(page)
  backup.databases.RecordDB.data.data.find(({ tableName }: { tableName: string }) => tableName === 'wordRecords').rows[0].word = 'spell'

  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
      if (this.transaction.db.name === 'LocalWordBooks' && this.name === 'wordLists') {
        IDBObjectStore.prototype.add = add
        throw new DOMException('Simulated IndexedDB write failure', 'QuotaExceededError')
      }
      return add.call(this, value, key)
    }
  })

  await importBackup(page, backup)
  await expect(page.getByRole('alert')).toHaveText('导入失败，原有数据已保留。')
  await expect.poll(() => useFixture(page, 'read')).toEqual(fixture)
})
