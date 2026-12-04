import type { FavoriteWord } from '@/utils/db/favorite-words'
import type { WordRecord } from '@/utils/db/record'

export type groupedWordRecords = {
  word: string
  dict: string
  records: WordRecord[]
  wrongCount: number
  favorite?: FavoriteWord
}
