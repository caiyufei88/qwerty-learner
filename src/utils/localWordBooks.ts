import { myBooksCategory } from '@/resources/dictionary'
import type { Dictionary, Word } from '@/typings'
import { calcChapterCount } from '@/utils'
import Dexie from 'dexie'
import type { Table } from 'dexie'

const localBookPrefix = 'local-wordbook:'
export const maxLocalWordBookNameLength = 80

type WordSetDraft = { name: string; words: Word[]; inboxId?: string }

class WordBookDB extends Dexie {
  books!: Table<Dictionary & { createdAt: number }, string>
  wordLists!: Table<{ id: string; words: Word[] }, string>

  constructor() {
    super('LocalWordBooks')
    this.version(1).stores({ books: 'id,createdAt', wordLists: 'id' })
  }
}

const db = new WordBookDB()
export { db as localWordBooksDb }

function getLocalWordSets(book: Dictionary) {
  return book.wordSets ?? [{ id: book.id, name: book.name, length: book.length }]
}

export async function listLocalWordBooks(): Promise<Dictionary[]> {
  const books = await db.books.orderBy('createdAt').reverse().toArray()
  return books.map((book) => ({
    ...book,
    category: myBooksCategory,
    tags: [myBooksCategory],
    wordSets: getLocalWordSets(book),
  }))
}

export function isLocalWordBook(url: string) {
  return url.startsWith(localBookPrefix)
}

export async function renameLocalWordBook(id: string, name: string) {
  const trimmedName = name.trim()
  if (!trimmedName || trimmedName.length > maxLocalWordBookNameLength) throw new Error('词书名称长度无效')
  await db.transaction('rw', db.books, async () => {
    const book = await db.books.get(id)
    if (!book) throw new Error('找不到这本词书')
    await db.books.update(id, { name: trimmedName, wordSets: getLocalWordSets(book) })
  })
}

export async function renameLocalWordSet(bookId: string, wordSetId: string, name: string) {
  const trimmedName = name.trim()
  if (!trimmedName || trimmedName.length > maxLocalWordBookNameLength) throw new Error('词单名称长度无效')
  await db.transaction('rw', db.books, async () => {
    const book = await db.books.get(bookId)
    if (!book) throw new Error('找不到这本词书')
    const sets = getLocalWordSets(book)
    if (!sets.some((set) => set.id === wordSetId)) throw new Error('找不到这份词单')
    await db.books.update(bookId, { wordSets: sets.map((set) => (set.id === wordSetId ? { ...set, name: trimmedName } : set)) })
  })
}

function prepareWordSets(drafts: WordSetDraft[]) {
  if (!drafts.length) throw new Error('请至少导入一份词单')
  const wordSets = drafts.map(({ name, words, inboxId }) => {
    const trimmedName = name.trim()
    if (!words.length || !trimmedName || trimmedName.length > maxLocalWordBookNameLength) throw new Error('词单内容或名称无效')
    return { id: inboxId ?? crypto.randomUUID(), name: trimmedName, length: words.length }
  })
  return {
    wordSets,
    words: drafts.flatMap((draft) => draft.words),
    chapterCount: wordSets.reduce((total, { length }) => total + calcChapterCount(length), 0),
  }
}

async function excludeSavedImports(drafts: WordSetDraft[]) {
  const incoming = new Set(drafts.flatMap(({ inboxId }) => (inboxId ? [inboxId] : [])))
  if (!incoming.size) return { drafts }
  const saved = new Map<string, Dictionary>()
  await db.books.each((book) => {
    for (const set of getLocalWordSets(book)) {
      if (incoming.has(set.id)) saved.set(set.id, book)
    }
  })
  return {
    drafts: drafts.filter(({ inboxId }) => !inboxId || !saved.has(inboxId)),
    existing: saved.values().next().value,
  }
}

export async function saveLocalWordBook(name: string, drafts: WordSetDraft[]) {
  const trimmedName = name.trim()
  if (!trimmedName || trimmedName.length > maxLocalWordBookNameLength) throw new Error('词书名称长度无效')
  return db.transaction('rw', db.books, db.wordLists, async () => {
    const pending = await excludeSavedImports(drafts)
    if (!pending.drafts.length && pending.existing) return pending.existing
    const { wordSets, words, chapterCount } = prepareWordSets(pending.drafts)
    const id = `local-${crypto.randomUUID()}`
    const book: Dictionary = {
      id,
      name: trimmedName,
      description: '从本地文件导入',
      category: myBooksCategory,
      tags: [myBooksCategory],
      url: localBookPrefix + id,
      length: words.length,
      chapterCount,
      wordSets,
      language: 'en',
      languageCategory: 'en',
    }
    await db.books.add({ ...book, createdAt: Date.now() })
    await db.wordLists.add({ id, words })
    return book
  })
}

export async function appendLocalWordSets(id: string, drafts: WordSetDraft[]) {
  return db.transaction('rw', db.books, db.wordLists, async () => {
    const book = await db.books.get(id)
    const list = await db.wordLists.get(id)
    if (!book || !list || book.length !== list.words.length) throw new Error('找不到完整的词书')
    const pending = await excludeSavedImports(drafts)
    if (drafts.length && !pending.drafts.length) return list.words
    const { wordSets, words, chapterCount } = prepareWordSets(pending.drafts)
    await db.books.update(id, {
      wordSets: [...getLocalWordSets(book), ...wordSets],
      chapterCount: book.chapterCount + chapterCount,
      length: book.length + words.length,
    })
    const allWords = [...list.words, ...words]
    await db.wordLists.put({ ...list, words: allWords })
    return allWords
  })
}

export async function readLocalWordList(url: string) {
  if (!isLocalWordBook(url)) return
  const entry = await db.wordLists.get(url.slice(localBookPrefix.length))
  if (!entry) throw new Error('找不到这本词书')
  return entry.words
}
