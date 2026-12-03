import { resetBookPracticeRecords } from '@/utils/db'
import Dexie from 'dexie'
import type { Table } from 'dexie'

export const foodIds = ['fish', 'chicken', 'tin', 'shrimp', 'salmon', 'freezeDried', 'biscuits'] as const
export type FoodId = (typeof foodIds)[number]
export type PracticeMode = 'reading' | 'dictation'
export type GoalSettings = { reading: number; dictation: number; estimateBookId?: string }
export const defaultGoal: GoalSettings = { reading: 20, dictation: 20 }
export const adultMealCount = 5
type StoredGoal = { id: 'active'; reading: number; dictation?: number; estimateBookId?: string }
type LegacyTarget = { id: 'active'; target: number }
type LegacyGoal = LegacyTarget & { mode: PracticeMode; bookId?: string }
type LegacyReward = { day: string; goal: LegacyGoal; fed: boolean }
type LegacyCompletion = { word: string; reading: boolean; dictation: boolean }
type LegacyDay = { day: string; fed: number; words: Record<PracticeMode, string[]>; reward?: LegacyGoal }
type SeenWord = { bookId: string; word: string; read?: boolean; dictated?: boolean; correct?: boolean }
type Pet = { id: 'cat'; lastFood?: FoodId }
type LegacyMeal = { food: FoodId; grew: boolean }
type Meal = { id: string; food: FoodId }
type PracticedWords = Record<PracticeMode, string[]>
type PracticeDay = {
  day: string
  fed: number
  completed: boolean
  practiced: PracticedWords
  dailyPractice?: { words: PracticedWords; incomplete: boolean }
  reward?: LegacyMeal
}
type BookDay = { bookId: string; day: string; fed: number; practiced: PracticedWords; today: PracticedWords; reward?: Meal }
type LegacyRound = Pick<PracticeDay, 'day' | 'fed' | 'completed'> & {
  read: { name: string }[]
  written: string[]
  reward?: LegacyMeal
}

function emptyPractice(): PracticedWords {
  return { reading: [], dictation: [] }
}

function newDay(day: string): PracticeDay {
  return { day, fed: 0, completed: false, practiced: emptyPractice() }
}

function newBookDay(bookId: string, day: string): BookDay {
  return { bookId, day, fed: 0, practiced: emptyPractice(), today: emptyPractice() }
}

function retainDailyPractice(progress: PracticeDay) {
  return (progress.dailyPractice ??= {
    words: { reading: [...progress.practiced.reading], dictation: [...progress.practiced.dictation] },
    incomplete: progress.fed > 0,
  })
}

class DailyPlanDB extends Dexie {
  goals!: Table<StoredGoal, 'active'>
  days!: Table<PracticeDay, string>
  words!: Table<SeenWord, [string, string]>
  pet!: Table<Pet, 'cat'>
  bookDays!: Table<BookDay, [string, string]>

  constructor() {
    super('DailyVocabularyPlan')
    this.version(1).stores({
      goals: 'id',
      completions: '[day+bookId+word],[day+bookId]',
      words: '[bookId+word],bookId',
      rewards: 'day',
    })
    this.version(2).stores({ pet: 'id' })
    this.version(3)
      .stores({ days: 'day' })
      .upgrade(async (tx) => {
        const previousPlan = await tx.table<LegacyGoal, 'active'>('goals').get('active')
        const rewards = await tx.table<LegacyReward>('rewards').toArray()
        const today = localDay()
        const previousReward = rewards.find((reward) => reward.day === today)
        const days = tx.table<LegacyDay, string>('days')
        const restored = rewards.filter((reward) => reward.fed).map(({ day }) => ({ day, fed: 1, words: { reading: [], dictation: [] } }))
        if (restored.length) await days.bulkPut(restored)
        if (previousReward?.fed) return

        const previousGoal = previousReward?.goal ?? previousPlan
        if (!previousGoal?.bookId) return
        const completions = await tx
          .table<LegacyCompletion>('completions')
          .where('[day+bookId]')
          .equals([today, previousGoal.bookId])
          .toArray()
        const reading = Array.from(new Set(completions.filter((record) => record.reading).map(({ word }) => word)))
        await days.put({ day: today, fed: 0, words: { reading, dictation: [] }, reward: previousReward?.goal })
      })
    this.version(4)
      .stores({})
      .upgrade(async (tx) => {
        const goals = tx.table<LegacyGoal, 'active'>('goals')
        const plan = await goals.get('active')
        const days = tx.table<LegacyDay>('days')
        const previous = await days.toArray()
        const today = localDay()
        const updated = previous.map((entry) => {
          const target = entry.reward?.target ?? plan?.target ?? 0
          const reading = entry.day === today && plan ? Array.from(new Set(entry.words.reading.map(wordKey))).filter(Boolean) : []
          return {
            day: entry.day,
            fed: entry.fed,
            completed: entry.fed > 0,
            read: reading.slice(0, target).map((name) => ({ name })),
            written: [],
          } satisfies LegacyRound
        })
        if (updated.length) await tx.table<LegacyRound>('days').bulkPut(updated)
        if (plan) await tx.table<LegacyTarget>('goals').put({ id: 'active', target: plan.target })
      })
    this.version(5)
      .stores({})
      .upgrade(async (tx) => {
        const plan = await tx.table<LegacyTarget, 'active'>('goals').get('active')
        const days = await tx.table<LegacyRound, string>('days').toArray()
        const targets = plan && { reading: plan.target, dictation: plan.target }
        if (targets) await tx.table<StoredGoal>('goals').put({ id: 'active', ...targets })

        const migrated = days.map(
          ({ day, fed, completed, read, written, reward }): PracticeDay => ({
            day,
            fed,
            completed,
            practiced: {
              reading: Array.from(new Set(read.map(({ name }) => wordKey(name)))).filter(Boolean),
              dictation: Array.from(new Set(written.map(wordKey))).filter(Boolean),
            },
            reward,
          }),
        )
        const today = localDay()
        const current = migrated.find((entry) => entry.day === today)
        if (
          current &&
          !current.reward &&
          targets &&
          current.practiced.reading.length >= targets.reading &&
          current.practiced.dictation.length >= targets.dictation
        ) {
          const pet = await tx.table<Pet, 'cat'>('pet').get('cat')
          current.reward = { food: pickFood(pet?.lastFood), grew: !current.completed }
          current.completed = true
        }
        if (migrated.length) await tx.table<PracticeDay>('days').bulkPut(migrated)
      })
    this.version(6)
      .stores({ bookDays: '[bookId+day],bookId' })
      .upgrade(async (tx) => {
        const goal = await tx.table<StoredGoal>('goals').get('active')
        const bookId = goal?.estimateBookId || legacyPracticeBookId()
        const today = localDay()
        const days = await tx.table<PracticeDay>('days').toArray()
        // Old balances were shared. Carry them into one book and keep the source history.
        const migrated = days
          .filter((entry) => entry.fed || entry.reward || entry.day === today)
          .map(
            ({ day, fed, practiced, dailyPractice, reward }): BookDay => ({
              bookId,
              day,
              fed,
              practiced: day === today ? practiced : emptyPractice(),
              today: day === today ? dailyPractice?.words ?? practiced : emptyPractice(),
              reward: reward && { id: `legacy-${day}`, food: reward.food },
            }),
          )
        if (migrated.length) await tx.table<BookDay>('bookDays').bulkPut(migrated)
      })
  }
}

const db = new DailyPlanDB()

function legacyPracticeBookId() {
  try {
    const selected: unknown = JSON.parse(window.localStorage.getItem('currentDict') ?? 'null')
    if (typeof selected === 'string' && selected) return selected
  } catch {
    // Fall back to the default book when the saved selection is unavailable.
  }
  return 'cet4'
}

export function localDay(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function wordKey(word: string) {
  return word.normalize('NFKC').trim().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').toLocaleLowerCase('en-US')
}

function goalSettings(saved: StoredGoal): GoalSettings {
  return { reading: saved.reading, dictation: saved.dictation ?? saved.reading, estimateBookId: saved.estimateBookId }
}

export async function readBookProgress(bookId: string) {
  return { bookId, words: await db.words.where('bookId').equals(bookId).toArray() }
}

export async function resetBookAndDailyPractice(bookId: string) {
  const day = localDay()
  await db.transaction('rw', [db.words, db.days, db.bookDays], async () => {
    await db.words.where('bookId').equals(bookId).delete()
    await db.bookDays.where('bookId').equals(bookId).delete()
    await db.days.delete(day)
    await Dexie.waitFor(() => resetBookPracticeRecords(bookId, day))
  })
}

function getPracticeHistory(history: PracticeDay[]) {
  return {
    readingHistory: history.map(({ day, dailyPractice, practiced }) => ({
      day,
      count: (dailyPractice?.words ?? practiced).reading.length,
    })),
    dictationHistory: history.map(({ day, dailyPractice, practiced }) => ({
      day,
      count: (dailyPractice?.words ?? practiced).dictation.length,
    })),
  }
}

export async function readPracticeHistory() {
  return getPracticeHistory(await db.days.toArray())
}

export async function readDailyPlan(day: string, currentBookId: string) {
  return db.transaction('r', [db.goals, db.days, db.bookDays], async () => {
    const [saved, history, bookHistory] = await Promise.all([
      db.goals.get('active'),
      db.days.toArray(),
      db.bookDays.where('bookId').equals(currentBookId).toArray(),
    ])
    const progress = bookHistory.find((entry) => entry.day === day)
    const petWeight = bookHistory.reduce((total, entry) => total + entry.fed, 0)
    return {
      day,
      currentBookId,
      plan: saved && goalSettings(saved),
      reward: progress?.reward,
      todayReadCount: progress?.today.reading.length ?? 0,
      todayWrittenCount: progress?.today.dictation.length ?? 0,
      ...getPracticeHistory(history),
      gardenDays: history.filter((entry) => entry.completed).length,
      petWeight,
      earnedCoins: petWeight + bookHistory.filter((entry) => entry.reward).length,
      fedToday: progress?.fed ?? 0,
      fedDays: bookHistory.filter((entry) => entry.fed > 0).length,
    }
  })
}

export async function saveDailyGoal(goal: GoalSettings, currentBookId: string) {
  if (![goal.reading, goal.dictation].every((target) => Number.isSafeInteger(target) && target >= 0)) {
    throw new Error('每天的词数目标必须为非负整数。')
  }
  const day = localDay()
  return db.transaction('rw', [db.goals, db.days, db.bookDays, db.pet], async () => {
    await db.goals.put({ id: 'active', ...goal })
    const bookDay = (await db.bookDays.get([currentBookId, day])) ?? newBookDay(currentBookId, day)
    if (await unlockMeal(bookDay, goal)) {
      const dayProgress = (await db.days.get(day)) ?? newDay(day)
      dayProgress.completed = true
      await db.days.put(dayProgress)
      await db.bookDays.put(bookDay)
    }
  })
}

async function unlockMeal(progress: BookDay, goal: GoalSettings) {
  if (progress.reward || progress.practiced.reading.length < goal.reading || progress.practiced.dictation.length < goal.dictation) {
    return false
  }
  const pet = await db.pet.get('cat')
  progress.reward = { id: crypto.randomUUID(), food: pickFood(pet?.lastFood) }
  return true
}

function pickFood(lastFood?: FoodId): FoodId {
  const options = foodIds.filter((food) => food !== lastFood)
  return options[Math.floor(Math.random() * options.length)]
}

export async function recordDailyWord(name: string, bookId: string, mode?: PracticeMode, correct = true) {
  const key = wordKey(name)
  if (!key) return
  const day = localDay()

  await db.transaction('rw', [db.goals, db.days, db.bookDays, db.words, db.pet], async () => {
    const plan = await db.goals.get('active')
    if (plan || mode) {
      const seen = await db.words.get([bookId, key])
      if (
        !seen ||
        (mode === 'reading' && seen.read !== true) ||
        (mode === 'dictation' && !seen.dictated) ||
        (correct && seen.correct === false)
      ) {
        await db.words.put({
          bookId,
          word: key,
          read: mode === 'reading' ? true : seen ? seen.read : false,
          dictated: mode === 'dictation' || seen?.dictated,
          correct: correct || (seen !== undefined && seen.correct !== false),
        })
      }
    }
    if (!mode) return

    const bookDay = (await db.bookDays.get([bookId, day])) ?? newBookDay(bookId, day)
    const newForBookToday = !bookDay.today[mode].includes(key)
    if (newForBookToday) bookDay.today[mode].push(key)
    const newForRound = plan && !bookDay.reward && !bookDay.practiced[mode].includes(key)
    let unlocked = false
    if (newForRound) {
      bookDay.practiced[mode].push(key)
      unlocked = await unlockMeal(bookDay, goalSettings(plan))
    }
    if (newForBookToday || newForRound) await db.bookDays.put(bookDay)

    const dayProgress = (await db.days.get(day)) ?? newDay(day)
    const today = retainDailyPractice(dayProgress).words[mode]
    const newForDay = !today.includes(key)
    if (newForDay) today.push(key)
    if (unlocked) dayProgress.completed = true
    if (newForDay || unlocked) await db.days.put(dayProgress)
  })
}

export async function claimMeal(bookId: string, day: string, rewardId: string) {
  return db.transaction('rw', db.bookDays, db.pet, async () => {
    const bookDay = await db.bookDays.get([bookId, day])
    if (!bookDay?.reward || bookDay.reward.id !== rewardId) return undefined
    await db.pet.put({ id: 'cat', lastFood: bookDay.reward.food })
    bookDay.fed += 1
    bookDay.practiced = emptyPractice()
    delete bookDay.reward
    await db.bookDays.put(bookDay)
    const history = await db.bookDays.where('bookId').equals(bookId).toArray()
    return history.reduce((total, entry) => total + entry.fed, 0)
  })
}
