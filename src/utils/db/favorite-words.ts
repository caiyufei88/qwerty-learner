import { db } from '.'
import type { Dictionary, Word } from '@/typings'

export type FavoriteWord = {
  userId: string
  dict: string
  dictName: string
  language: Dictionary['language']
  word: Word
  addedAt: number
}

export type FavoriteWordKey = [userId: string, dict: string, headword: string]

export function favoriteWordKey({ userId, dict, word }: Pick<FavoriteWord, 'userId' | 'dict' | 'word'>): FavoriteWordKey {
  return [userId, dict, word.name]
}

export async function toggleFavoriteWord(favorite: Omit<FavoriteWord, 'addedAt'>) {
  const key = favoriteWordKey(favorite)
  await db.transaction('rw', db.favoriteWords, async () => {
    if (await db.favoriteWords.get(key)) {
      await db.favoriteWords.delete(key)
    } else {
      await db.favoriteWords.put({ ...favorite, addedAt: Date.now() })
    }
  })
}
