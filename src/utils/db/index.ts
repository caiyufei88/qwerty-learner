import type { FavoriteWord, FavoriteWordKey } from './favorite-words'
import type { IChapterRecord, IReviewRecord, IRevisionDictRecord, IWordRecord, LetterMistakes } from './record'
import { ChapterRecord, ReviewRecord, WordRecord } from './record'
import { TypingContext, TypingStateActionType } from '@/pages/Typing/store'
import type { TypingState } from '@/pages/Typing/store/type'
import { currentChapterAtom, currentDictIdAtom, isReviewModeAtom, reviewModeInfoAtom } from '@/store'
import dayjs from 'dayjs'
import type { Table } from 'dexie'
import Dexie from 'dexie'
import { useAtomValue } from 'jotai'
import { useCallback, useContext } from 'react'

class RecordDB extends Dexie {
  wordRecords!: Table<IWordRecord, number>
  chapterRecords!: Table<IChapterRecord, number>
  reviewRecords!: Table<IReviewRecord, number>
  practiceTimes!: Table<{ day: string; seconds: number }, string>
  favoriteWords!: Table<FavoriteWord, FavoriteWordKey>

  revisionDictRecords!: Table<IRevisionDictRecord, number>
  revisionWordRecords!: Table<IWordRecord, number>

  constructor() {
    super('RecordDB')
    this.version(1).stores({
      wordRecords: '++id,word,timeStamp,dict,chapter,errorCount,[dict+chapter]',
      chapterRecords: '++id,timeStamp,dict,chapter,time,[dict+chapter]',
    })
    this.version(2).stores({
      wordRecords: '++id,word,timeStamp,dict,chapter,wrongCount,[dict+chapter]',
      chapterRecords: '++id,timeStamp,dict,chapter,time,[dict+chapter]',
    })
    this.version(3).stores({
      wordRecords: '++id,word,timeStamp,dict,chapter,wrongCount,[dict+chapter]',
      chapterRecords: '++id,timeStamp,dict,chapter,time,[dict+chapter]',
      reviewRecords: '++id,dict,createTime,isFinished',
    })
    this.version(4).stores({
      wordRecords: '++id,word,timeStamp,dict,chapter,wrongCount,[dict+chapter],attemptId',
      practiceTimes: 'day',
    })
    this.version(5).stores({
      favoriteWords: '[userId+dict+word.name],userId',
    })
  }
}

export const db = new RecordDB()

db.wordRecords.mapToClass(WordRecord)
db.chapterRecords.mapToClass(ChapterRecord)
db.reviewRecords.mapToClass(ReviewRecord)

export async function readDailyPracticeSeconds(day: string) {
  const savedTime = await db.practiceTimes.get(day)
  if (savedTime) return savedTime.seconds

  const start = dayjs(day).startOf('day')
  let seconds = 0
  await db.chapterRecords
    .where('timeStamp')
    .between(start.unix(), start.add(1, 'day').startOf('day').unix(), true, false)
    .each((record) => {
      if (!record.attemptId) seconds += record.time
    })
  return seconds
}

export async function recordDailyPracticeSecond(day: string) {
  await db.transaction('rw', db.practiceTimes, db.chapterRecords, async () => {
    const seconds = await readDailyPracticeSeconds(day)
    await db.practiceTimes.put({ day, seconds: seconds + 1 })
  })
}

export async function resetBookPracticeRecords(dict: string, day: string) {
  await db.transaction('rw', [db.practiceTimes, db.chapterRecords, db.wordRecords, db.reviewRecords], async () => {
    await db.practiceTimes.put({ day, seconds: 0 })
    await db.chapterRecords.where('dict').equals(dict).delete()
    await db.reviewRecords.where('dict').equals(dict).delete()
    await db.wordRecords
      .where('dict')
      .equals(dict)
      .and(({ inErrorBook, wrongCount }) => inErrorBook === false || !wrongCount)
      .delete()
  })
}

export async function readBookInputCounts(dict: string) {
  const counts = { correct: 0, wrong: 0 }
  await db.chapterRecords
    .where('dict')
    .equals(dict)
    .each(({ correctCount, wrongCount }) => {
      counts.correct += correctCount
      counts.wrong += wrongCount
    })
  return counts
}

export async function addAttemptMistakesToErrorBook(attemptId: string, wrongWords: string[]) {
  const mistakes = db.wordRecords
    .where('attemptId')
    .equals(attemptId)
    .and((record) => record.wrongCount > 0)
  await db.transaction('rw', db.wordRecords, async () => {
    const recordedWords = new Set((await mistakes.toArray()).map(({ word }) => word))
    if (wrongWords.some((word) => !recordedWords.has(word))) throw new Error('本次错词记录尚未保存')
    await mistakes.modify({ inErrorBook: true })
  })
}

export function useSaveChapterRecord() {
  const currentChapter = useAtomValue(currentChapterAtom)
  const { isReviewMode, collection } = useAtomValue(reviewModeInfoAtom)
  const currentDictId = useAtomValue(currentDictIdAtom)
  const dictID = collection ?? currentDictId

  const saveChapterRecord = useCallback(
    (typingState: TypingState) => {
      const {
        chapterData: { attemptId, correctCount, wrongCount, userInputLogs, wordCount, words, wordRecordIds },
        timerData: { time },
      } = typingState
      const correctWordIndexes = userInputLogs.filter((log) => log.correctCount > 0 && log.wrongCount === 0).map((log) => log.index)

      const chapterRecord: IChapterRecord = new ChapterRecord(
        dictID,
        isReviewMode ? -1 : currentChapter,
        time,
        correctCount,
        wrongCount,
        wordCount,
        correctWordIndexes,
        words.length,
        wordRecordIds ?? [],
      )
      chapterRecord.attemptId = attemptId
      db.chapterRecords.add(chapterRecord)
    },
    [currentChapter, dictID, isReviewMode],
  )

  return saveChapterRecord
}

export type WordKeyLogger = {
  letterTimeArray: number[]
  letterMistake: LetterMistakes
}

export function useSaveWordRecord(dictID: string) {
  const isRevision = useAtomValue(isReviewModeAtom)
  const currentChapter = useAtomValue(currentChapterAtom)

  const context = useContext(TypingContext)
  const dispatch = context?.dispatch
  const attemptId = context?.state.chapterData.attemptId

  const saveWordRecord = useCallback(
    async ({
      word,
      wrongCount,
      letterTimeArray,
      letterMistake,
    }: {
      word: string
      wrongCount: number
      letterTimeArray: number[]
      letterMistake: LetterMistakes
    }) => {
      const timing = []
      for (let i = 1; i < letterTimeArray.length; i++) {
        const diff = letterTimeArray[i] - letterTimeArray[i - 1]
        timing.push(diff)
      }

      const wordRecord: IWordRecord = new WordRecord(word, dictID, isRevision ? -1 : currentChapter, timing, wrongCount, letterMistake)
      wordRecord.attemptId = attemptId
      wordRecord.inErrorBook = false

      let dbID = -1
      try {
        dbID = await db.wordRecords.add(wordRecord)
      } catch (e) {
        console.error(e)
      }
      if (dispatch) {
        dbID > 0 && dispatch({ type: TypingStateActionType.ADD_WORD_RECORD_ID, payload: dbID })
        dispatch({ type: TypingStateActionType.SET_IS_SAVING_RECORD, payload: false })
      }
    },
    [attemptId, currentChapter, dictID, dispatch, isRevision],
  )

  return saveWordRecord
}

export function useDeleteWordRecord() {
  const deleteWordRecord = useCallback(async (word: string, dict: string) => {
    try {
      const deletedCount = await db.wordRecords.where({ word, dict }).delete()
      return deletedCount
    } catch (error) {
      console.error(`删除单词记录时出错：`, error)
    }
  }, [])

  return { deleteWordRecord }
}
