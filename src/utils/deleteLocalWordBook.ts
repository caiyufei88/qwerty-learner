import { dailyPlanDb, localDay, preserveGlobalPet } from '@/pages/Typing/components/DailyPlan/progress'
import { db } from '@/utils/db'
import { isLocalWordBook, localWordBooksDb } from '@/utils/localWordBooks'

export async function deleteLocalWordBook(bookId: string) {
  const book = await localWordBooksDb.books.get(bookId)
  if (!book || !isLocalWordBook(book.url)) throw new Error('找不到这本词书')
  await preserveGlobalPet()

  await db.transaction('rw', [db.wordRecords, db.chapterRecords, db.reviewRecords, db.practiceTimes], async () => {
    const chapters = await db.chapterRecords.where('dict').equals(bookId).toArray()
    const deletedSeconds = new Map<string, number>()
    for (const chapter of chapters) {
      const day = localDay(new Date(chapter.timeStamp * 1000))
      deletedSeconds.set(day, (deletedSeconds.get(day) ?? 0) + chapter.time)
    }

    await Promise.all([
      db.wordRecords.where('dict').equals(bookId).delete(),
      db.chapterRecords.where('dict').equals(bookId).delete(),
      db.reviewRecords.where('dict').equals(bookId).delete(),
    ])

    for (const [day, seconds] of Array.from(deletedSeconds)) {
      const saved = await db.practiceTimes.get(day)
      if (saved) await db.practiceTimes.put({ day, seconds: Math.max(0, saved.seconds - seconds) })
    }
  })

  await dailyPlanDb.transaction('rw', [dailyPlanDb.words, dailyPlanDb.bookDays, dailyPlanDb.goals], async () => {
    await Promise.all([
      dailyPlanDb.words.where('bookId').equals(bookId).delete(),
      dailyPlanDb.bookDays.where('bookId').equals(bookId).delete(),
    ])
    const goal = await dailyPlanDb.goals.get('active')
    if (goal?.estimateBookId === bookId) {
      delete goal.estimateBookId
      await dailyPlanDb.goals.put(goal)
    }
  })

  await localWordBooksDb.transaction('rw', [localWordBooksDb.books, localWordBooksDb.wordLists], async () => {
    await Promise.all([localWordBooksDb.books.delete(bookId), localWordBooksDb.wordLists.delete(bookId)])
  })
}
