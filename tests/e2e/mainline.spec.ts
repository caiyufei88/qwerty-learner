import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const silentAudio = readFileSync('tests/e2e/fixtures/silent.m4a')

// CET-4 chapter 1 is fixed in useWordList. The screen is still read back
// before each word, so a changed chapter fails on the word that is showing.
const FIRST_WORD = 'cancel'
const SECOND_WORD = 'explosive'

async function readWord(page: Page): Promise<string> {
  return page.evaluate(() => {
    return [...document.querySelectorAll('[data-practice-word] > span')]
      .map((span) => (span.textContent === '\u2423' ? ' ' : span.textContent ?? ''))
      .join('')
  })
}

async function readLocalWordNames(page: Page, bookId: string): Promise<string[]> {
  return page.evaluate(async (id) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('LocalWordBooks')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      return await new Promise<string[]>((resolve, reject) => {
        const request = db.transaction('wordLists', 'readonly').objectStore('wordLists').get(id)
        request.onsuccess = () => resolve(request.result.words.map((word: { name: string }) => word.name))
        request.onerror = () => reject(request.error)
      })
    } finally {
      db.close()
    }
  }, bookId)
}

async function letterClass(page: Page, index: number): Promise<string> {
  return page.evaluate((letterIndex) => {
    const letters = [...document.querySelectorAll('[data-practice-word] > span')]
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
    await page.keyboard.press(letter === ' ' ? 'Space' : letter)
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
      await expect(toolbar.getByRole('switch', { name: /^(单词发音|释义发音)$/ })).toHaveCount(0)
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

test('keeps Space for practice after closing the pronunciation popover and hand illustration', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('按任意键开始')).toBeVisible()
  const toolbar = page.getByRole('navigation', { name: '练习工具栏' })
  const input = page.getByRole('group', { name: '单词输入' })
  await toolbar.getByRole('button', { name: '开始' }).click()

  const pronunciation = toolbar.getByRole('button', { name: '发音开关' })
  await pronunciation.click()
  await toolbar.getByRole('switch', { name: '单词发音' }).click()
  await pronunciation.click()
  await expect(toolbar.getByRole('switch', { name: '单词发音' })).toHaveCount(0)

  await page.keyboard.press('Space')
  expect(await input.evaluate((element) => element.textContent)).toBe(' ')
  await expect(toolbar.getByRole('switch', { name: '单词发音' })).toHaveCount(0)

  await toolbar.getByRole('button', { name: '指法图示' }).click()
  const illustration = page.getByRole('dialog', { name: '推荐打字指法图示' })
  await expect(illustration).toBeVisible()
  await illustration.getByRole('button', { name: '关闭指法图示' }).click()
  await expect(illustration).toBeHidden()
  await page.keyboard.press('Space')
  await expect(illustration).toBeHidden()
  await expect(toolbar.getByRole('button', { name: '暂停' })).toBeVisible()
})

test('starts practice with Space after closing the pronunciation popover', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('按任意键开始')).toBeVisible()
  const toolbar = page.getByRole('navigation', { name: '练习工具栏' })
  const pronunciation = toolbar.getByRole('button', { name: '发音开关' })
  await pronunciation.click()
  await toolbar.getByRole('switch', { name: '单词发音' }).click()
  await pronunciation.click()
  await expect(toolbar.getByRole('switch', { name: '单词发音' })).toHaveCount(0)

  await page.keyboard.press('Space')
  await expect(toolbar.getByRole('button', { name: '暂停' })).toBeVisible()
  await expect(toolbar.getByRole('switch', { name: '单词发音' })).toHaveCount(0)
})

test('shows practice stats and saves chapter mistakes to the error book on request', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('fontsize') === null) {
      localStorage.setItem('fontsize', JSON.stringify({ foreignFont: 48, translateFont: 34, translationFontVersion: 1 }))
    }
  })
  await page.goto('/')
  await expect(page.getByText('按任意键开始')).toBeVisible()
  await expect(page.getByLabel('关闭提示')).toHaveCount(0)
  await expect.poll(() => readWord(page)).toBe(FIRST_WORD)
  await expect(page.getByText('取消， 撤销； 删去')).toHaveCSS('font-size', '26px')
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
  await expect(page.getByText('取消， 撤销； 删去')).toHaveCSS('font-size', '26px')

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

test('keeps paste import save available and prompts for the book name', async ({ page }) => {
  await page.goto('/import-words')
  await page.getByRole('button', { name: '粘贴词单', exact: true }).click()

  const save = page.getByRole('button', { name: '创建词书并保存' })
  const bookName = page.getByLabel('词书名称', { exact: true })
  const nameError = page.getByText('词书名称为空，请填写词书名称再保存。', { exact: true })
  await expect(save).toBeVisible()
  await expect(save).toBeEnabled()
  await expect(nameError).toBeHidden()
  await save.click()
  await expect(nameError).toBeVisible()
  await expect(bookName).toBeFocused()

  await page.getByLabel('词单内容').fill('borrow — 借入\ntake care of — 照顾')
  await page.getByRole('button', { name: '预览词单' }).click()
  await expect(page.getByText('2 条单词记录', { exact: true })).toBeVisible()
  await bookName.fill('   ')
  await save.click()
  await expect(nameError).toBeVisible()
  await expect(page).toHaveURL(/\/import-words$/)

  await bookName.fill('阅读词书')
  await expect(nameError).toBeHidden()
  await save.click()
  await expect(page.getByRole('region', { name: '粘贴词单', exact: true })).toBeVisible()
  const savedBookId = new URL(page.url()).searchParams.get('book')!
  expect(await readLocalWordNames(page, savedBookId)).toEqual(['borrow', 'take care of'])
})

test('appends CSV word sets to a legacy book and continues into the next set', async ({ page }) => {
  const csv = (name: string, words: string[]) => ({
    name: `${name}.csv`,
    mimeType: 'text/csv',
    buffer: Buffer.from(`word,translation\n${words.map((word) => `${word},${word} 释义`).join('\n')}`),
  })
  const originalWords = Array.from({ length: 20 }, (_, index) => `word${String.fromCharCode(97 + index)}`).concat('cat')

  await page.goto('/import-words')
  await expect(page.getByRole('list', { name: '单词导入流程' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '新建词书', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'CSV', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'WorkBuddy', exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: '怎么生成 CSV？' }).click()
  await expect(page.getByRole('link', { name: '下载「Brooke 词表转 CSV」Skill' })).toBeVisible()
  await page.getByRole('link', { name: '返回新建词书' }).click()
  await page.getByLabel('单词表 CSV').setInputFiles(csv('原词单', originalWords))
  await expect(page.getByRole('form', { name: '核对词条' }).getByRole('table').locator('..')).toHaveCSS('max-height', '768px')
  await page.getByLabel('词书名称', { exact: true }).fill('阅读词书')
  await page.getByRole('button', { name: '创建词书并保存' }).click()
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

  await page.getByRole('button', { name: 'Close', exact: true }).click()
  const bookCard = page.getByRole('button', { name: '选择词书 阅读词书', exact: true })
  await bookCard.hover()
  await expect(bookCard).toHaveAttribute('aria-pressed', 'true')
  await expect(bookCard).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await page.getByRole('button', { name: '进入', exact: true }).click()
  await expect(page.getByRole('region', { name: '阅读词书', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(bookCard).toHaveAttribute('aria-pressed', 'false')
  await bookCard.hover()
  await page.getByRole('link', { name: '追加单词', exact: true }).click()
  await expect(page.getByRole('region', { name: '目标词书' }).getByText('阅读词书', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '选择 CSV 文件' })).toBeVisible()
  await expect(page.getByText('试用示例')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'WorkBuddy', exact: true })).toHaveCount(0)
  await page.getByLabel('单词表 CSV').setInputFiles([csv('第二篇', ['bee', 'cow', 'bee', 'cat']), csv('第三篇', ['dog'])])
  await expect(page.getByRole('table', { name: '词单预览' }).locator('..')).toHaveCSS('max-height', '768px')
  await page.getByRole('link', { name: '怎么生成 CSV？' }).click()
  await expect(page.getByRole('heading', { name: '第一步：在 Agent 里运行 skill' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '第二步：下载 CSV 并导入' })).toBeVisible()
  await expect(page.getByText(/^支持 skill 的 Agent 包括 WorkBuddy/)).toBeVisible()
  for (const [title, filename, alt, caption, operationAlt] of [
    [
      'Brooke 词表转 CSV',
      'brooke-vocabulary-to-csv.zip',
      '教材中的中英文词表照片',
      '所有单词和短语',
      'WorkBuddy 里选择词表 Skill 并上传词表图片',
    ],
    [
      'Brooke 标记词转 CSV',
      'brooke-marked-words-to-csv.zip',
      '阅读文章照片，部分单词和短语下方有手写标记',
      '未标记的词不会收录',
      'WorkBuddy 里选择标记词 Skill 并上传带标记的阅读图片',
    ],
  ]) {
    const skill = page.getByRole('link', { name: `下载「${title}」Skill` })
    const card = skill.locator('..')
    const example = card.getByRole('figure').filter({ hasText: caption })
    const operation = card.getByRole('figure').filter({ hasText: '操作示例截图（改名前）' })
    await expect(operation.getByText(filename.replace(/\.zip$/, ''), { exact: true })).toBeVisible()
    for (const [figure, imageAlt] of [
      [example, alt],
      [operation, operationAlt],
    ] as const) {
      const preview = figure.getByRole('button', { name: imageAlt })
      await preview.click()
      const dialog = page.getByRole('dialog')
      const image = dialog.getByRole('img', { name: imageAlt })
      await expect(image).toBeVisible()
      await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0)
      expect(page.context().pages()).toHaveLength(1)
      await dialog.getByRole('button', { name: 'Close' }).click()
      await expect(dialog).toBeHidden()
      await expect(preview).toBeFocused()
    }
    const downloadPromise = page.waitForEvent('download')
    await skill.click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toBe(filename)
    expect(readFileSync((await download.path())!)).toEqual(readFileSync(`public/${filename}`))
  }
  await expect(page.getByRole('link', { name: '返回追加单词', exact: true })).toBeVisible()
  await page.getByRole('banner').getByRole('link', { name: '返回', exact: true }).click()
  await page.getByRole('button', { name: '编辑词单名称' }).click()
  await expect(page.getByRole('textbox', { name: '词单名称', exact: true })).toHaveValue('第二篇')
  await page.getByRole('button', { name: '确认追加 5 条单词' }).click()
  await expect(page.getByText('3 份词单 · 4 章节')).toBeVisible()
  const savedBookId = new URL(page.url()).searchParams.get('book')!
  const savedWords = await readLocalWordNames(page, savedBookId)
  expect(savedWords).toHaveLength(26)
  expect(savedWords.filter((word) => word === 'bee')).toHaveLength(2)
  expect(savedWords.filter((word) => word === 'cat')).toHaveLength(2)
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

test('advances on Enter and fits long English phrases while preserving the automatic delay', async ({ page }) => {
  const phrase = 'the rich supply of nervous nerves'
  const delay = 3500
  await page.addInitScript((milliseconds) => localStorage.setItem('typingDelayMs', JSON.stringify(milliseconds)), delay)
  await page.clock.install()
  await page.goto('/import-words')
  await page.getByLabel('单词表 CSV').setInputFiles({
    name: '短语练习.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(`word,translation\ncat,猫\n${phrase},丰富的神经\ndog,狗`),
  })
  await page.getByRole('button', { name: '创建词书并保存' }).click()
  await page
    .getByRole('region', { name: '短语练习', exact: true })
    .getByRole('button', { name: /^第 1 章/ })
    .click()
  await expect.poll(() => readWord(page)).toBe('cat')
  await expect(page.locator('[data-practice-word] > span').first()).toHaveCSS('font-size', '48px')
  await page.keyboard.press('Enter')
  await typeWord(page, 'cat')
  const progress = page.getByRole('progressbar', { name: '当前单词输入进度' })
  await expect(progress).toHaveAttribute('aria-valuenow', '3')

  await page.keyboard.press('Enter')
  await expect.poll(() => readWord(page), { timeout: 1500 }).toBe(phrase)
  await expect(page.getByText('按任意键继续', { exact: true })).toBeHidden()
  await page.clock.runFor(delay)
  expect(await readWord(page)).toBe(phrase)
  expect(
    await page
      .locator('[data-practice-word] > span')
      .evaluateAll((letters) => new Set(letters.map((letter) => letter.getBoundingClientRect().top)).size),
  ).toBe(1)

  await typeWord(page, phrase)
  await expect(progress).toHaveAttribute('aria-valuenow', String(phrase.length))
  const typedPhrase = page.getByRole('group', { name: '单词输入' }).getByText(phrase, { exact: true })
  expect(
    await typedPhrase.evaluate((text) => {
      const range = document.createRange()
      range.selectNodeContents(text)
      return range.getClientRects().length
    }),
  ).toBe(1)
  expect(await readWord(page)).toBe(phrase)
  await page.clock.runFor(delay)
  await expect.poll(() => readWord(page)).toBe('dog')
})

test('swaps the input and reference word from the practice toolbar and remembers the order', async ({ page }) => {
  await page.goto('/')
  const swap = page.getByRole('navigation', { name: '练习工具栏' }).getByRole('switch', { name: '参照单词在上方' })
  const input = page.getByRole('group', { name: '单词输入' })
  const reference = page.locator('[data-practice-word]')
  const top = (row: typeof input) => row.evaluate((element) => element.getBoundingClientRect().top)
  const inputCenterOffset = () =>
    input.evaluate((element) => {
      const bounds = element.getBoundingClientRect()
      return Math.abs(bounds.top + bounds.height / 2 - window.innerHeight / 2)
    })

  await expect(reference).toBeVisible()
  await expect(swap).toHaveAttribute('aria-checked', 'false')
  expect(await top(input)).toBeLessThan(await top(reference))

  // Keyboard use of the switch while paused must not start practice.
  await swap.press('Enter')
  await expect(swap).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText('按任意键开始', { exact: true })).toBeVisible()
  expect(await top(reference)).toBeLessThan(await top(input))
  await expect.poll(inputCenterOffset).toBeLessThan(1)

  await page.getByRole('button', { name: '开始', exact: true }).click()
  await page.keyboard.press(FIRST_WORD[0])
  await expect(input).toHaveText(FIRST_WORD[0])
  await swap.click()
  await expect(swap).toHaveAttribute('aria-checked', 'false')
  expect(await top(input)).toBeLessThan(await top(reference))
  await expect(input).toHaveText(FIRST_WORD[0])
  await page.keyboard.press(FIRST_WORD[1])
  await expect(input).toHaveText(FIRST_WORD.slice(0, 2))

  await swap.click()
  await page.reload()
  await expect(swap).toHaveAttribute('aria-checked', 'true')
  await expect(reference).toBeVisible()
  expect(await top(reference)).toBeLessThan(await top(input))
  await expect.poll(inputCenterOffset).toBeLessThan(1)
})

test('pauses after five minutes without practice input and preserves the partial word on resume', async ({ page }) => {
  const time = new Date()
  const idleLimit = 5 * 60 * 1000
  await page.clock.install({ time })
  await page.clock.pauseAt(new Date(time.getTime() + 1000))
  await page.goto('/')
  await expect.poll(() => readWord(page)).toBe(FIRST_WORD)
  await page.keyboard.press('Enter')

  const overlay = page.getByText(/按任意键(?:开始|继续)/)
  const input = page.getByRole('group', { name: '单词输入' })
  await expect(overlay).toBeHidden()
  await page.clock.fastForward(idleLimit - 1000)
  await expect(overlay).toBeHidden()
  await page.keyboard.press(FIRST_WORD[0])
  await expect(input).toHaveText(FIRST_WORD[0])

  await page.clock.fastForward(idleLimit - 1000)
  await expect(overlay).toBeHidden()
  await page.clock.fastForward(1000)
  await expect(page.getByText('按任意键继续', { exact: true })).toBeVisible()

  await page.keyboard.press('Enter')
  await expect(overlay).toBeHidden()
  await page.keyboard.press(FIRST_WORD[1])
  await expect(input).toHaveText(FIRST_WORD.slice(0, 2))
})

test('suspends timing in the background and resumes practice on focus without an overlay', async ({ page }) => {
  const delay = 1500
  const time = new Date()
  await page.clock.install({ time })
  await page.clock.pauseAt(new Date(time.getTime() + 1000))
  await page.addInitScript((milliseconds) => localStorage.setItem('typingDelayMs', JSON.stringify(milliseconds)), delay)
  await page.goto('/')
  await expect.poll(() => readWord(page)).toBe(FIRST_WORD)
  await page.keyboard.press('Enter')
  await typeWord(page, FIRST_WORD)
  const progress = page.getByRole('progressbar', { name: '当前单词输入进度' })
  await expect(progress).toHaveAttribute('aria-valuenow', String(FIRST_WORD.length))

  const practiceTime = page
    .getByText('今日用时', { exact: true })
    .locator('..')
    .getByText(/^\d{2}:\d{2}$/)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.clock.runFor(delay * 3)
  await expect(practiceTime).toHaveText('00:00')
  expect(await readWord(page)).toBe(FIRST_WORD)
  await expect(page.getByText(/按任意键(?:开始|继续)/)).toBeHidden()

  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.clock.runFor(delay)
  await expect.poll(() => readWord(page)).toBe(SECOND_WORD)
  await expect(practiceTime).toHaveText('00:01')
  await expect(page.getByText(/按任意键(?:开始|继续)/)).toBeHidden()

  await page.getByRole('button', { name: '暂停', exact: true }).click()
  await page.evaluate(() => {
    window.dispatchEvent(new Event('blur'))
    window.dispatchEvent(new Event('focus'))
  })
  await expect(page.getByText('按任意键继续', { exact: true })).toBeVisible()
})

test('skips unfinished practice with Enter and saves the previous word to a separate favorites list', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('typingDelayMs', '5000'))
  await page.goto('/')
  await expect.poll(() => readWord(page)).toBe(FIRST_WORD)
  await expect(page.getByText('今日背诵进度', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('progressbar', { name: '今日背诵进度' })).toBeVisible()

  await page.keyboard.press('Enter')
  await typeWord(page, 'ca')
  await page.keyboard.press('Enter')
  await expect.poll(() => readWord(page)).toBe(SECOND_WORD)
  await expect(page.getByRole('progressbar', { name: '当前单词输入进度' })).toHaveAttribute('aria-valuenow', '0')
  await page.keyboard.press('Enter')
  await expect.poll(() => readWord(page)).toBe('numerous')
  await expect(page.getByText('按任意键继续', { exact: true })).toBeHidden()

  await typeWord(page, 'numerous')
  await page.keyboard.press('Enter')
  await expect.poll(() => readWord(page)).toBe('govern')
  const star = page.getByRole('button', { name: '收藏 numerous', exact: true })
  await expect(star).toHaveAttribute('aria-pressed', 'false')
  await star.press('Enter')
  await expect(star).toHaveAttribute('aria-pressed', 'true')
  expect(await readWord(page)).toBe('govern')

  const sidebar = page.getByRole('navigation', { name: '任务栏' })
  const favorites = sidebar.getByRole('link', { name: '收藏单词', exact: true })
  await expect(favorites.locator('xpath=following-sibling::*[1]')).toHaveAttribute('href', '/error-book')
  await favorites.click()
  await expect(page.getByRole('heading', { name: '收藏单词' })).toBeVisible()
  await expect(page.getByText('numerous', { exact: true })).toBeVisible()
  await expect(page.getByText('众多的', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByText('numerous', { exact: true })).toBeVisible()
  await page.getByText('numerous', { exact: true }).click()
  await page.keyboard.press('Escape')
  await sidebar.getByRole('link', { name: '错题本', exact: true }).click()
  await expect(page.getByText('暂无错题', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '复习错题', exact: true })).toBeDisabled()

  await favorites.click()
  await page.getByRole('button', { name: '复习收藏', exact: true }).click()
  await expect(page).toHaveURL('/')
  const toolbar = page.getByRole('navigation', { name: '练习工具栏' })
  await expect(toolbar.getByRole('link', { name: '收藏单词', exact: true })).toBeVisible()
  await expect(toolbar.getByRole('button', { name: '暂停', exact: true })).toBeVisible()
  await expect.poll(() => readWord(page)).toBe('numerous')
  await typeWord(page, 'numerous')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: '练习其他章节', exact: true }).click()
  await expect(page).toHaveURL('/gallery')
  await expect(page.getByRole('button', { name: '选择词书 收藏单词', exact: true })).toHaveCount(0)

  await favorites.click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 CSV', exact: true }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/^FavoriteWords_.*\.csv$/)
  expect(readFileSync((await download.path())!, 'utf8')).toContain('numerous')
  await page.getByRole('button', { name: '取消收藏 numerous', exact: true }).click()
  await expect(page.getByText('暂无收藏', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '复习收藏', exact: true })).toBeDisabled()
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
      for (const [dict, word, wrongCount] of [
        ['cet4', 'cancel', 2],
        ['cet4', 'explosive', 1],
        ['cet6', 'obligation', 3],
      ] as const) {
        store.add({ dict, chapter: 0, timeStamp, word, timing: [], wrongCount, mistakes: {}, inErrorBook: true })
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
  await expect(page).toHaveURL('/')
  const toolbar = page.getByRole('navigation', { name: '练习工具栏' })
  await expect(toolbar.getByRole('link', { name: '错题本', exact: true })).toBeVisible()
  await expect(toolbar.getByRole('button', { name: '暂停', exact: true })).toBeVisible()
  await expect.poll(() => readWord(page)).toBe('explosive')
  await page.keyboard.press('Enter')
  await expect.poll(() => readWord(page)).toBe('obligation')
  await expect(page.getByText(/义务， 责任/)).toBeVisible()
  await expect(page.getByRole('button', { name: '收藏 explosive', exact: true })).toHaveAttribute('aria-pressed', 'false')
})

test('deletes a local word book and all of its practice data', async ({ page }) => {
  await page.goto('/import-words')
  await page.getByRole('button', { name: 'CSV', exact: true }).click()
  await page.getByLabel('单词表 CSV').setInputFiles({
    name: '待删除词单.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('word,translation\ncat,猫'),
  })
  await page.getByLabel('词书名称', { exact: true }).fill('待删除词书')
  await page.getByRole('button', { name: '创建词书并保存' }).click()
  await page.waitForURL(/[?&]book=/)
  const bookId = new URL(page.url()).searchParams.get('book')!
  await page
    .getByRole('region', { name: '待删除词单', exact: true })
    .getByRole('button', { name: /^第 1 章/ })
    .click()

  await page.evaluate(async (id) => {
    const open = async (name: string) =>
      new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
    const write = async (database: IDBDatabase, stores: string[], seed: (tx: IDBTransaction) => void) => {
      await new Promise<void>((resolve, reject) => {
        const tx = database.transaction(stores, 'readwrite')
        seed(tx)
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
      })
      database.close()
    }
    const now = new Date()
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const timeStamp = Math.floor(now.getTime() / 1000)
    const records = await open('RecordDB')
    await write(records, ['wordRecords', 'chapterRecords', 'reviewRecords', 'practiceTimes'], (tx) => {
      for (const dict of [id, 'cet4']) {
        tx.objectStore('wordRecords').add({
          dict,
          word: 'cat',
          chapter: 0,
          timeStamp,
          timing: [],
          wrongCount: 1,
          mistakes: {},
          inErrorBook: true,
        })
        tx.objectStore('chapterRecords').add({
          dict,
          chapter: 0,
          timeStamp,
          time: dict === id ? 30 : 20,
          correctCount: 1,
          wrongCount: 0,
          wordCount: 1,
          correctWordIndexes: [0],
          wordNumber: 1,
          wordRecordIds: [],
        })
        tx.objectStore('reviewRecords').add({ dict, index: 0, createTime: timeStamp, isFinished: false, words: [] })
      }
      tx.objectStore('practiceTimes').put({ day, seconds: 50 })
    })
    const plan = await open('DailyVocabularyPlan')
    await write(plan, ['goals', 'words', 'bookDays'], (tx) => {
      tx.objectStore('goals').put({ id: 'active', reading: 1, dictation: 1, estimateBookId: id })
      for (const bookId of [id, 'cet4']) {
        tx.objectStore('words').put({ bookId, word: 'cat', read: true })
        tx.objectStore('bookDays').put({
          bookId,
          day,
          fed: 0,
          practiced: { reading: ['cat'], dictation: [] },
          today: { reading: ['cat'], dictation: [] },
        })
      }
    })
  }, bookId)

  await page.goto('/gallery?show=my-books')
  await expect(page.getByRole('button', { name: '删除此词书', exact: true })).toHaveCount(0)
  const card = page.getByRole('button', { name: '选择词书 待删除词书', exact: true })
  await card.hover()
  await page.getByRole('button', { name: '删除此词书', exact: true }).click()
  const confirmation = page.getByRole('dialog', { name: '删除“待删除词书”？' })
  await expect(confirmation).toContainText('所有背诵记录')
  await confirmation.getByRole('button', { name: '取消', exact: true }).click()
  await expect(card).toBeVisible()
  await card.hover()
  await page.getByRole('button', { name: '删除此词书', exact: true }).click()
  await confirmation.getByRole('button', { name: '确认删除', exact: true }).click()
  await expect(confirmation).toHaveCount(0)
  await expect(card).toHaveCount(0)

  const result = await page.evaluate(async (id) => {
    const read = async (name: string, stores: string[]) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      const values = await new Promise<Record<string, any[]>>((resolve, reject) => {
        const tx = database.transaction(stores, 'readonly')
        const entries = stores.map((store) => [store, []] as [string, any[]])
        for (const store of stores) {
          const request = tx.objectStore(store).getAll()
          request.onsuccess = () => {
            entries.find(([name]) => name === store)![1] = request.result
          }
        }
        tx.oncomplete = () => resolve(Object.fromEntries(entries))
        tx.onabort = () => reject(tx.error)
      })
      database.close()
      return values
    }
    const local = await read('LocalWordBooks', ['books', 'wordLists'])
    const records = await read('RecordDB', ['wordRecords', 'chapterRecords', 'reviewRecords', 'practiceTimes'])
    const plan = await read('DailyVocabularyPlan', ['goals', 'words', 'bookDays'])
    return {
      localCount: [...local.books, ...local.wordLists].filter((entry) => entry.id === id).length,
      deletedRecordCounts: [records.wordRecords, records.chapterRecords, records.reviewRecords].map(
        (entries) => entries.filter((entry) => entry.dict === id).length,
      ),
      retainedRecordCounts: [records.wordRecords, records.chapterRecords, records.reviewRecords].map(
        (entries) => entries.filter((entry) => entry.dict === 'cet4').length,
      ),
      practiceSeconds: records.practiceTimes[0]?.seconds,
      deletedPlanCounts: [plan.words, plan.bookDays].map((entries) => entries.filter((entry) => entry.bookId === id).length),
      retainedPlanCounts: [plan.words, plan.bookDays].map((entries) => entries.filter((entry) => entry.bookId === 'cet4').length),
      estimateBookId: plan.goals[0]?.estimateBookId,
      currentDict: JSON.parse(localStorage.getItem('currentDict') ?? ''),
    }
  }, bookId)
  expect(result).toEqual({
    localCount: 0,
    deletedRecordCounts: [0, 0, 0],
    retainedRecordCounts: [1, 1, 1],
    practiceSeconds: 20,
    deletedPlanCounts: [0, 0],
    retainedPlanCounts: [1, 1],
    estimateBookId: undefined,
    currentDict: 'cet4',
  })
})
