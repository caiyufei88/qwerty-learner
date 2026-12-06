import { expect, test } from '@playwright/test'

const defaults = [
  { id: 'brooke-reading-vocab', name: 'Brooke 阅读理解词库', length: 39 },
  { id: 're-vocab', name: 'RE', length: 80 },
]

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('qwerty-learner-current-user', JSON.stringify({ id: 'e2e-user', name: '测试用户' }))
    localStorage.setItem('hasSeenEnhancedPromotion', 'true')
  })
})

for (const book of defaults) {
  test(`installs ${book.name} and lets a user enter, append and delete it`, async ({ page }) => {
    await page.goto('/gallery')
    await expect(page.getByRole('radio', { name: '我的词库', exact: true })).toBeVisible()
    const card = page.getByRole('button', { name: `选择词书 ${book.name}`, exact: true })
    await expect(card).toContainText(`${book.length} 词`)
    await card.hover()
    await card.getByRole('button', { name: '进入', exact: true }).click()
    const detail = page.getByRole('dialog')
    const originalWordSet = detail.getByRole('region', { name: book.name, exact: true })
    await expect(originalWordSet).toBeVisible()
    await detail.getByRole('button', { name: 'Close', exact: true }).click()

    await card.hover()
    // Click the empty space below the word count, inside the card body.
    await card.click({ position: { x: 30, y: 115 } })
    await expect(originalWordSet).toBeVisible()
    await detail.getByRole('link', { name: '追加单词', exact: true }).click()
    await page.getByLabel('单词表 CSV').setInputFiles({
      name: '新增词单.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('word,translation\nquartz,石英\n'),
    })
    await page.getByRole('button', { name: '确认追加 1 条单词' }).click()
    await expect(detail.getByText(`共 ${book.length + 1} 词`, { exact: true })).toBeVisible()
    await page.reload()
    const appended = detail.getByRole('region', { name: '新增词单', exact: true })
    await expect(appended).toBeVisible()
    await appended.getByRole('button', { name: /^第 1 章/ }).click()
    await expect(page.locator('[data-practice-word]')).toHaveText('quartz')

    await page.goto('/gallery')
    await card.hover()
    await card.getByRole('button', { name: '删除此词书', exact: true }).click()
    const confirmation = page.getByRole('dialog', { name: `删除“${book.name}”？` })
    await confirmation.getByRole('button', { name: '确认删除', exact: true }).click()
    await expect(confirmation).toHaveCount(0)
    await expect(card).toHaveCount(0)
    await page.reload()
    const other = defaults.find(({ id }) => id !== book.id)!
    await expect(page.getByRole('button', { name: `选择词书 ${other.name}`, exact: true })).toBeVisible()
    await expect(card).toHaveCount(0)
  })
}

test('adds both editable books when upgrading an existing installation', async ({ page }) => {
  await page.route('**/legacy-fixture', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
  await page.goto('/legacy-fixture')
  await page.evaluate(async () => {
    // Dexie stores version 1 at native IndexedDB version 10.
    const request = indexedDB.open('LocalWordBooks', 10)
    await new Promise<void>((resolve, reject) => {
      request.onupgradeneeded = () => {
        const books = request.result.createObjectStore('books', { keyPath: 'id' })
        books.createIndex('createdAt', 'createdAt')
        const wordLists = request.result.createObjectStore('wordLists', { keyPath: 'id' })
        books.add({
          id: 'local-existing',
          name: '已有的词书',
          category: '我的词书',
          tags: ['我的词书'],
          url: 'local-wordbook:local-existing',
          length: 1,
          chapterCount: 1,
          language: 'en',
          languageCategory: 'en',
          createdAt: 1,
        })
        wordLists.add({ id: 'local-existing', words: [{ name: 'cup', trans: ['杯子'] }] })
      }
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        request.result.close()
        resolve()
      }
    })
    localStorage.setItem('currentDict', JSON.stringify('re-vocab'))
  })

  await page.goto('/')
  await expect(page.locator('[data-practice-word]')).toHaveText('giant')
  await page.goto('/gallery')
  for (const name of [...defaults.map((book) => book.name), '已有的词书']) {
    await expect(page.getByRole('button', { name: `选择词书 ${name}`, exact: true })).toBeVisible()
  }
})
