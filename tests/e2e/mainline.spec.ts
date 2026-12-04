import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const silentAudio = readFileSync('tests/e2e/fixtures/silent.m4a')

// CET-4 chapter 1 is fixed in useWordList. The screen is still read back
// before each word, so a changed chapter fails on the word that is showing.
const FIRST_WORD = 'cancel'
const SECOND_WORD = 'explosive'

async function readWord(page: Page): Promise<string> {
  return page.evaluate(() => {
    return [...document.querySelectorAll('span.font-mono')]
      .filter((span) => Number.parseFloat(getComputedStyle(span).fontSize) >= 40)
      .map((span) => (span.textContent === '\u2423' ? ' ' : span.textContent ?? ''))
      .join('')
  })
}

async function letterClass(page: Page, index: number): Promise<string> {
  return page.evaluate((letterIndex) => {
    const letters = [...document.querySelectorAll('span.font-mono')].filter(
      (span) => Number.parseFloat(getComputedStyle(span).fontSize) >= 40,
    )
    return letters[letterIndex]?.className ?? ''
  }, index)
}

async function playsOf(page: Page, word: string): Promise<number> {
  const plays = await page.evaluate(() => (window as Window & { __pronPlays?: string[] }).__pronPlays ?? [])
  return plays.filter((name) => name === word).length
}

async function practiceAccuracy(page: Page): Promise<number> {
  return page.evaluate(() => {
    const label = [...document.querySelectorAll('span')].find((span) => span.textContent === '正确率')
    return Number.parseInt(label?.previousElementSibling?.textContent ?? '', 10)
  })
}

async function typeWord(page: Page, word: string) {
  for (const letter of word) {
    await page.keyboard.press(letter)
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const store = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value))
    store('qwerty-learner-current-user', { id: 'e2e-user', name: '测试用户' })
    store('currentDict', 'cet4')
    store('currentChapter', 0)
    store('randomConfig', { isOpen: false })
    store('pronunciation', {
      isOpen: true,
      volume: 1,
      type: 'us',
      name: '美音',
      isLoop: false,
      isTransRead: false,
      transVolume: 1,
      rate: 1,
    })
    store('wordDictationConfig', { isOpen: false, type: 'hideAll', openBy: 'auto' })
    store('dismissStartCardDate', '2020-01-01T00:00:00.000Z')
    store('hasSeenEnhancedPromotion', true)

    const plays: string[] = []
    ;(window as Window & { __pronPlays?: string[] }).__pronPlays = plays
    const originalPlay = HTMLAudioElement.prototype.play
    HTMLAudioElement.prototype.play = function play(this: HTMLAudioElement) {
      const src = this.currentSrc || this.src
      if (src.includes('dictvoice')) {
        plays.push(new URL(src).searchParams.get('audio') ?? '')
      }
      const pending = originalPlay.call(this)
      pending.catch(() => undefined)
      return pending
    }
  })

  // Prefetch downloads the next word without playing it. Count play() calls.
  await page.route('**/dict.youdao.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'audio/mp4',
      body: silentAudio,
    }),
  )
})

for (const mode of ['背诵', '默写']) {
  test(`plays the word before the definition in ${mode}`, async ({ page }) => {
    await page.addInitScript(() => {
      const sequence: string[] = []
      Object.assign(window, { pronunciationSequence: sequence })
      const play = HTMLAudioElement.prototype.play
      HTMLAudioElement.prototype.play = function () {
        const src = this.currentSrc || this.src
        if (src.includes('dictvoice')) {
          const word = new URL(src).searchParams.get('audio')
          sequence.push(`word:${word}`)
          this.addEventListener('ended', () => sequence.push(`finished:${word}`), { once: true })
        }
        return play.call(this)
      }
      window.speechSynthesis.speak = (utterance) => {
        sequence.push(`${utterance.lang}:${utterance.text}`)
        utterance.dispatchEvent(new Event('end'))
      }
    })

    await page.goto('/')
    await expect(page.getByText('按任意键开始')).toBeVisible()
    const toolbar = page.getByRole('navigation', { name: '练习工具栏' })
    const dictation = toolbar.getByRole('button', { name: '开关默写模式' })
    await expect(dictation).toHaveAttribute('aria-pressed', 'false')
    if (mode === '默写') {
      await dictation.click()
      await expect(dictation).toHaveAttribute('aria-pressed', 'true')
      await expect(toolbar.getByText('默写已开启')).toHaveCount(0)
      await expect(toolbar.getByRole('switch')).toHaveCount(0)
    }

    const pronunciation = toolbar.getByRole('button', { name: '发音开关' })
    await pronunciation.click()
    await toolbar.getByRole('switch', { name: '释义发音' }).click()
    await pronunciation.click()

    const sequence = () => page.evaluate(() => (window as Window & { pronunciationSequence: string[] }).pronunciationSequence)
    expect(await sequence()).toEqual([])
    await toolbar.getByRole('button', { name: '开始' }).click()
    const first = [`word:${FIRST_WORD}`, `finished:${FIRST_WORD}`, 'zh-CN:取消， 撤销； 删去']
    await expect.poll(sequence).toEqual(first)

    await typeWord(page, FIRST_WORD)
    await expect.poll(sequence).toEqual([...first, `word:${SECOND_WORD}`, `finished:${SECOND_WORD}`, expect.stringMatching(/^zh-CN:/)])
  })
}

test('shows practice stats and saves chapter mistakes to the error book on request', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('fontsize') === null) {
      localStorage.setItem('fontsize', JSON.stringify({ foreignFont: 48, translateFont: 26 }))
    }
  })
  await page.goto('/')
  await expect(page.getByText('按任意键开始')).toBeVisible()
  await expect(page.getByLabel('关闭提示')).toHaveCount(0)
  await expect.poll(() => readWord(page)).toBe(FIRST_WORD)
  await expect(page.getByText('取消， 撤销； 删去')).toHaveCSS('font-size', '34px')
  await expect(page.getByRole('group', { name: '练习统计' }).getByText('今日用时')).toBeVisible()

  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('RecordDB')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const tx = db.transaction(['chapterRecords', 'wordRecords'], 'readwrite')
    const committed = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    const timeStamp = Math.floor(Date.now() / 1000)
    for (let chapter = 0; chapter < 4; chapter++) {
      tx.objectStore('chapterRecords').add({
        dict: 'cet6',
        chapter,
        timeStamp,
        time: 20,
        correctCount: 50,
        wrongCount: 0,
        wordCount: 10,
        wordNumber: 10,
        correctWordIndexes: [],
        wordRecordIds: [],
      })
    }
    tx.objectStore('wordRecords').add({
      dict: 'cet4',
      chapter: 0,
      timeStamp,
      word: 'explosive',
      timing: [],
      wrongCount: 1,
      mistakes: { 0: ['x'] },
    })
    await committed
    db.close()
  })
  await page.reload()
  const stats = page.getByRole('group', { name: '练习统计' })
  await expect(stats.getByText('01:20')).toBeVisible()
  await expect(page.getByText('取消， 撤销； 删去')).toHaveCSS('font-size', '34px')

  // The first word is loaded on the idle screen and must stay quiet.
  await page.waitForTimeout(800)
  expect(await playsOf(page, FIRST_WORD)).toBe(0)

  await page.keyboard.press('Enter')
  await expect(page.getByText('按任意键开始')).toBeHidden()
  await expect.poll(() => playsOf(page, FIRST_WORD)).toBe(1)

  await page.keyboard.press('x')
  await expect.poll(() => letterClass(page, 0)).toMatch(/text-red-600/)
  await expect.poll(() => letterClass(page, 0)).toMatch(/text-gray-600/)
  expect(await playsOf(page, FIRST_WORD)).toBe(1)

  await page.keyboard.press(FIRST_WORD[0])
  await expect.poll(() => letterClass(page, 0)).toMatch(/text-green-600/)
  await typeWord(page, FIRST_WORD.slice(1))

  await expect.poll(() => readWord(page)).toBe(SECOND_WORD)
  await expect.poll(() => playsOf(page, SECOND_WORD)).toBe(1)
  await expect
    .poll(async () => {
      const accuracy = await practiceAccuracy(page)
      return accuracy > 0 && accuracy < 100
    })
    .toBe(true)

  const playsBeforeLetter = await playsOf(page, SECOND_WORD)
  await page.keyboard.press(SECOND_WORD[0])
  await expect.poll(() => letterClass(page, 0)).toMatch(/text-green-600/)
  await page.waitForTimeout(500)
  expect(await playsOf(page, SECOND_WORD)).toBe(playsBeforeLetter)

  await page.locator('button.h-full.w-full').click()
  await expect.poll(() => playsOf(page, SECOND_WORD)).toBe(playsBeforeLetter + 1)
  await typeWord(page, SECOND_WORD.slice(1))
  await expect.poll(() => readWord(page)).not.toBe(SECOND_WORD)

  for (let guard = 0; guard < 20; guard += 1) {
    if (await page.getByRole('button', { name: '下一章节' }).isVisible()) break

    const word = await readWord(page)
    expect(word).not.toBe('')
    await typeWord(page, word)
    await expect
      .poll(async () => {
        if (await page.getByRole('button', { name: '下一章节' }).isVisible()) return 'done'
        return readWord(page)
      })
      .not.toBe(word)
  }

  const nextChapter = page.getByRole('button', { name: '下一章节' })
  await expect(nextChapter).toBeVisible()
  await expect(page.getByTitle(`朗读 ${FIRST_WORD}`)).toBeVisible()
  await expect(page.getByText(/^\d+%$/)).not.toHaveText('100%')

  const sidebar = page.getByRole('navigation', { name: '任务栏' })
  const errorBook = sidebar.getByRole('link', { name: '错题本' })
  const savedWord = page.getByRole('listitem').filter({ has: page.getByText(FIRST_WORD, { exact: true }) })
  await expect
    .poll(() =>
      page.evaluate(async (word) => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open('RecordDB')
          request.onsuccess = () => resolve(request.result)
          request.onerror = () => reject(request.error)
        })
        const tx = db.transaction(['chapterRecords', 'wordRecords'], 'readonly')
        const result = await Promise.all([
          new Promise((resolve) => {
            const request = tx.objectStore('chapterRecords').count()
            request.onsuccess = () => resolve(request.result)
          }),
          new Promise((resolve) => {
            const request = tx.objectStore('wordRecords').index('word').get(word)
            request.onsuccess = () => resolve(request.result?.inErrorBook)
          }),
        ])
        db.close()
        return result
      }, FIRST_WORD),
    )
    .toEqual([5, false])
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTitle('捐赠我们的项目')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'GitHub' })).toHaveCount(0)
  await page.getByRole('button', { name: '加入错题本', exact: true }).press('Enter')
  await expect(page.getByRole('button', { name: '已加入错题本' })).toBeDisabled()
  await nextChapter.click()
  await expect(page.getByRole('button', { name: '第 2 章' })).toBeVisible()
  await expect.poll(() => readWord(page)).not.toBe(FIRST_WORD)
  await expect.poll(() => practiceAccuracy(page)).toBeLessThan(100)
  await errorBook.click()
  await expect(savedWord).toBeVisible()
  await expect(page.getByText(SECOND_WORD, { exact: true })).toBeVisible()
  await page.reload()
  await expect(savedWord).toHaveCount(1)
  await page.goto('/')
  await expect(stats.getByText(/^\d+:\d{2}$/)).not.toHaveText('01:20')
})

test('appends CSV word sets to a legacy book and continues into the next set', async ({ page }) => {
  const csv = (name: string, words: string[]) => ({
    name: `${name}.csv`,
    mimeType: 'text/csv',
    buffer: Buffer.from(`word,translation\n${words.map((word) => `${word},${word} 释义`).join('\n')}`),
  })
  const originalWords = Array.from({ length: 20 }, (_, index) => `word${String.fromCharCode(97 + index)}`).concat('cat')

  await page.goto('/import-words')
  await expect(page.getByRole('button', { name: 'CSV', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('link', { name: '怎么生成 CSV？' }).click()
  await expect(page.getByText('支持 Skill 的平台包括 WorkBuddy、Kimi、DeepSeek、MiniMax、Codex、Claude Code 等。')).toBeVisible()
  for (const [name, filename] of [
    ['词表转 CSV', 'vocabulary-to-csv.zip'],
    ['标记词转 CSV', 'marked-words-to-csv.zip'],
  ]) {
    const skill = page.getByRole('link', { name: `下载「${name}」Skill` })
    const photo = skill.locator('..').getByRole('img')
    await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
    const downloadPromise = page.waitForEvent('download')
    await skill.click()
    expect((await downloadPromise).suggestedFilename()).toBe(filename)
  }
  await page.getByRole('link', { name: '返回导入单词' }).click()
  await page.getByLabel('单词表 CSV').setInputFiles(csv('原词单', originalWords))
  await page.getByLabel('词书名称', { exact: true }).fill('阅读词书')
  await page.getByRole('button', { name: '保存到我的词书' }).click()
  await expect(page.getByRole('region', { name: '原词单', exact: true })).toBeVisible()

  // Recreate the on-disk shape of a word book saved before word sets existed.
  await page.evaluate(async () => {
    const id = new URLSearchParams(location.search).get('book')!
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('LocalWordBooks')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction('books', 'readwrite')
        const store = transaction.objectStore('books')
        const request = store.get(id)
        request.onsuccess = () => {
          const book = request.result
          delete book.wordSets
          store.put(book)
        }
        transaction.oncomplete = () => resolve()
        transaction.onabort = () => reject(transaction.error)
      })
    } finally {
      db.close()
    }
  })
  await page.reload()
  const legacy = page.getByRole('region', { name: '阅读词书', exact: true })
  const legacyChapter = legacy.getByRole('button', { name: /^第 2 章/ })
  const legacyBookUrl = page.url()
  await legacyChapter.click()
  await expect.poll(() => readWord(page)).toBe('cat')
  await page.keyboard.press('Enter')
  await typeWord(page, 'cat')
  await expect(page.getByRole('button', { name: '重复本章节' })).toBeVisible()
  await expect(page.getByRole('button', { name: /下一份词单|下一章节/ })).toHaveCount(0)
  await page.goto(legacyBookUrl)
  await expect(legacyChapter).toContainText('练习 1 次')

  await page.getByRole('link', { name: '追加词单' }).click()
  await page.getByLabel('单词表 CSV').setInputFiles([csv('第二篇', ['bee', 'cow']), csv('第三篇', ['dog'])])
  await expect(page.getByLabel('词单名称')).toHaveValue('第二篇')
  await page.getByRole('button', { name: '添加 2 份词单' }).click()
  await expect(page.getByText('3 份词单 · 4 章节')).toBeVisible()
  await expect(legacyChapter).toContainText('练习 1 次')
  await page.getByRole('button', { name: '重命名词单 第二篇' }).click()
  await page.getByLabel('词单名称').fill('第二篇改名')
  await page.getByRole('button', { name: '保存词单名称' }).click()
  await expect(page.getByRole('region', { name: '第二篇改名' })).toBeVisible()
  await expect(page.getByRole('region', { name: '第三篇' })).toBeVisible()

  await legacyChapter.click()
  await expect.poll(() => readWord(page)).toBe('cat')
  await page.keyboard.press('Enter')
  await typeWord(page, 'cat')
  const nextSet = page.getByRole('button', { name: /下一份词单.*第二篇改名/ })
  await expect(nextSet).toBeVisible()
  await nextSet.click()
  await expect(page.getByRole('button', { name: '第二篇改名 · 第 1 章' })).toBeVisible()
  await expect.poll(() => readWord(page)).toBe('bee')
})

test('supports compact error book batch deletion, CSV export, and review navigation', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('按任意键开始')).toBeVisible()
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('RecordDB')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const timeStamp = Math.floor(Date.now() / 1000)
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('wordRecords', 'readwrite')
      const store = tx.objectStore('wordRecords')
      for (const [word, wrongCount] of [
        ['cancel', 2],
        ['explosive', 1],
      ] as const) {
        store.add({ dict: 'cet4', chapter: 0, timeStamp, word, timing: [], wrongCount, mistakes: {}, inErrorBook: true })
      }
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    db.close()
  })

  await page.goto('/error-book')
  await expect(page.getByRole('button', { name: '批量删除', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '导出 CSV', exact: true })).toBeEnabled()
  await expect(page.getByRole('button', { name: '复习错题', exact: true })).toBeVisible()
  await expect(page.getByText('cancel', { exact: true })).toHaveCSS('font-size', '14px')

  await page.getByRole('button', { name: '批量删除', exact: true }).click()
  await page.getByLabel('选择 cancel', { exact: true }).check()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: '删除所选 (1)', exact: true }).click()
  await expect(page.getByText('cancel', { exact: true })).toHaveCount(0)
  await expect(page.getByText('explosive', { exact: true })).toBeVisible()

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 CSV', exact: true }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/^ErrorBook_.*\.csv$/)
  const downloadPath = await download.path()
  expect(downloadPath).not.toBeNull()
  expect(readFileSync(downloadPath!, 'utf8')).toContain('explosive')

  await page.getByRole('button', { name: '复习错题', exact: true }).click()
  await expect(page).toHaveURL('http://127.0.0.1:4173/')
  await expect(page.getByText('按任意键开始')).toBeVisible()
})
