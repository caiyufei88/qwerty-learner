import { resetBookPracticeRecords } from '@/utils/db'
import Dexie from 'dexie'
import type { Table } from 'dexie'

export const foodIds = ['fish', 'chicken', 'tin', 'shrimp', 'salmon', 'freezeDried', 'biscuits'] as const
export type FoodId = (typeof foodIds)[number]
export type PracticeMode = 'reading' | 'dictation'
export type GoalSettings = { reading: number; dictation: number; estimateBookId?: string }
export const defaultGoal: GoalSettings = { reading: 20, dictation: 20 }
export const adultWeight = 100
export const slimStartWeight = 200
export const slimTargetWeight = 120
export const weightLossPerCoin = 2
type StoredGoal = { id: 'active'; reading: number; dictation?: number; estimateBookId?: string }
type LegacyTarget = { id: 'active'; target: number }
type LegacyGoal = LegacyTarget & { mode: PracticeMode; bookId?: string }
type LegacyReward = { day: string; goal: LegacyGoal; fed: boolean }
type LegacyCompletion = { word: string; reading: boolean; dictation: boolean }
type LegacyDay = { day: string; fed: number; words: Record<PracticeMode, string[]>; reward?: LegacyGoal }
type SeenWord = { bookId: string; word: string; read?: boolean; dictated?: boolean; correct?: boolean }
type LegacyMeal = { food: FoodId; grew: boolean }
type Meal = { id: string; food: FoodId }
type PetMeal = Meal & { day: string }
type PetProgress = {
  weight: number
  phase: 'growing' | 'slimming'
  coins: number
  slimmingCoins: number
  meals: PetMeal[]
}
type Pet = { id: 'cat'; lastFood?: FoodId; progress?: PetProgress }
type GlobalPet = Pet & { progress: PetProgress }
type PracticedWords = Record<PracticeMode, string[]>
type BookPractice = { bookId: string; words: PracticedWords; correctDictation?: number }
type PracticeDay = {
  day: string
  fed: number
  completed: boolean
  practiced: PracticedWords
  dailyPractice?: { words: PracticedWords; incomplete: boolean; byBook?: BookPractice[]; correctDictation?: number }
  reward?: LegacyMeal
  activeMealId?: string
  earnedCoins?: number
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
export { db as dailyPlanDb }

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

function mergePractice(entries: PracticedWords[]): PracticedWords {
  return {
    reading: Array.from(new Set(entries.flatMap(({ reading }) => reading))),
    dictation: Array.from(new Set(entries.flatMap(({ dictation }) => dictation))),
  }
}

// 今日统计按次数累计：每打完一遍计一次，重复的词不去重。
function sumPractice(entries: PracticedWords[]): PracticedWords {
  return {
    reading: entries.flatMap(({ reading }) => reading),
    dictation: entries.flatMap(({ dictation }) => dictation),
  }
}

async function activeBookPractice(progress: PracticeDay): Promise<BookPractice[]> {
  const daily = retainDailyPractice(progress)
  if (daily.byBook) return daily.byBook

  const remaining = { reading: new Set(daily.words.reading), dictation: new Set(daily.words.dictation) }
  if (!remaining.reading.size && !remaining.dictation.size) return (daily.byBook = [])

  // Earlier versions kept one daily list without recording which book supplied each word.
  const byBook = new Map<string, PracticedWords>()
  const legacyBooks = await db.bookDays.filter(({ day }) => day === progress.day).toArray()
  for (const { bookId, today, practiced } of legacyBooks) {
    const recorded = today ?? practiced
    const words = {
      reading: recorded.reading.filter((word) => daily.words.reading.includes(word)),
      dictation: recorded.dictation.filter((word) => daily.words.dictation.includes(word)),
    }
    byBook.set(bookId, words)
    words.reading.forEach((word) => remaining.reading.delete(word))
    words.dictation.forEach((word) => remaining.dictation.delete(word))
  }

  // Preserve possible matches across books, and drop entries orphaned by older resets.
  if (remaining.reading.size || remaining.dictation.size) {
    await db.words.each(({ bookId, word, read, dictated }) => {
      const reading = read !== false && remaining.reading.has(word)
      const dictation = dictated && remaining.dictation.has(word)
      if (!reading && !dictation) return
      const words = byBook.get(bookId) ?? emptyPractice()
      if (reading) words.reading.push(word)
      if (dictation) words.dictation.push(word)
      byBook.set(bookId, words)
    })
  }

  return (daily.byBook = Array.from(byBook, ([bookId, words]) => ({ bookId, words })))
}

async function loadGlobalPet(day: string): Promise<{ pet: GlobalPet; migratedHistory?: PracticeDay[] }> {
  const stored = await db.pet.get('cat')
  if (stored?.progress) return { pet: { ...stored, progress: stored.progress } }

  // Run the same conversion for existing browsers and restored older backups.
  const [legacyDays, bookDays] = await Promise.all([db.days.toArray(), db.bookDays.toArray()])
  const history = new Map(legacyDays.map((entry) => [entry.day, entry]))
  const booksByDate = new Map<string, BookDay[]>()
  const meals: PetMeal[] = []
  for (const bookDay of bookDays) {
    const entries = booksByDate.get(bookDay.day) ?? []
    entries.push(bookDay)
    booksByDate.set(bookDay.day, entries)
    if (bookDay.reward) meals.push({ ...bookDay.reward, day: bookDay.day })
  }

  for (const [date, entries] of Array.from(booksByDate)) {
    const previous = history.get(date) ?? newDay(date)
    const fed = Math.max(
      previous.fed,
      entries.reduce((total, entry) => total + entry.fed, 0),
    )
    const pending = entries.flatMap(({ reward }) => (reward ? [reward] : []))
    const words = mergePractice([
      previous.dailyPractice?.words ?? previous.practiced,
      ...entries.map(({ today, practiced }) => today ?? practiced),
    ])
    const round = entries.filter(({ reward }) => !reward).map(({ practiced }) => practiced)
    history.set(date, {
      ...previous,
      fed,
      completed: previous.completed || fed > 0 || pending.length > 0,
      activeMealId: pending[pending.length - 1]?.id,
      earnedCoins: fed + pending.length,
      dailyPractice: { ...previous.dailyPractice, words, incomplete: false },
      practiced: date === day ? mergePractice(round) : previous.practiced,
    })
  }

  if (bookDays.length === 0) {
    for (const entry of legacyDays) {
      if (entry.reward) {
        const meal = { id: `legacy-${entry.day}`, day: entry.day, food: entry.reward.food }
        meals.push(meal)
        entry.activeMealId = meal.id
      }
      entry.earnedCoins = entry.fed + Number(Boolean(entry.reward))
    }
  }

  const migratedHistory = Array.from(history.values())
  const fed = migratedHistory.reduce((total, entry) => total + entry.fed, 0)
  const pet: GlobalPet = {
    id: 'cat',
    lastFood: stored?.lastFood,
    progress: {
      weight: Math.min(fed, slimStartWeight),
      phase: fed >= slimStartWeight ? 'slimming' : 'growing',
      coins: fed + meals.length,
      slimmingCoins: 0,
      meals: meals.sort((left, right) => left.day.localeCompare(right.day)),
    },
  }
  return { pet, migratedHistory }
}

async function getGlobalPetForUpdate(day: string) {
  const { pet, migratedHistory } = await loadGlobalPet(day)
  if (migratedHistory) {
    await db.days.bulkPut(migratedHistory)
    await db.pet.put(pet)
  }
  return pet
}

export async function preserveGlobalPet() {
  await db.transaction('rw', [db.pet, db.days, db.bookDays], () => getGlobalPetForUpdate(localDay()))
}

export async function readBookProgress(bookId: string) {
  return { bookId, words: await db.words.where('bookId').equals(bookId).toArray() }
}

export async function resetBookAndDailyPractice(bookId: string) {
  const day = localDay()
  await db.transaction('rw', [db.words, db.days, db.bookDays, db.pet], async () => {
    await getGlobalPetForUpdate(day)
    const progress = await db.days.get(day)
    if (progress) {
      const entries = await activeBookPractice(progress)
      const daily = retainDailyPractice(progress)
      daily.byBook = entries.filter((entry) => entry.bookId !== bookId)
      daily.correctDictation = daily.byBook.reduce((total, entry) => total + (entry.correctDictation ?? 0), 0)
      await db.days.put(progress)
    }
    await db.words.where('bookId').equals(bookId).delete()
    await db.bookDays.where('bookId').equals(bookId).delete()
    await Dexie.waitFor(() => resetBookPracticeRecords(bookId))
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

function hasZeroGoals(plan?: GoalSettings) {
  return plan?.reading === 0 && plan.dictation === 0
}

export async function readDailyPlan(day: string) {
  return db.transaction('r', [db.goals, db.days, db.bookDays, db.words, db.pet], async () => {
    const [saved, { pet, migratedHistory }] = await Promise.all([db.goals.get('active'), loadGlobalPet(day)])
    const history = migratedHistory ?? (await db.days.toArray())
    const progress = history.find((entry) => entry.day === day)
    const today = progress ? sumPractice((await activeBookPractice(progress)).map(({ words }) => words)) : emptyPractice()
    const plan = saved && goalSettings(saved)
    const reward = pet.progress.meals[0]
    return {
      day,
      plan,
      reward,
      canFeed: Boolean(reward) || hasZeroGoals(plan),
      todayReadCount: today.reading.length,
      todayWrittenCount: today.dictation.length,
      todayCorrectCount: progress?.dailyPractice?.correctDictation ?? 0,
      ...getPracticeHistory(history),
      gardenDays: history.filter((entry) => entry.completed).length,
      petWeight: pet.progress.weight,
      petPhase: pet.progress.phase,
      coins: pet.progress.coins,
      slimmingCoins: pet.progress.slimmingCoins,
      rewardsToday: progress?.earnedCoins ?? 0,
      fedToday: progress?.fed ?? 0,
      fedDays: history.filter((entry) => entry.fed > 0).length,
    }
  })
}

export async function saveDailyGoal(goal: GoalSettings) {
  if (![goal.reading, goal.dictation].every((target) => Number.isSafeInteger(target) && target >= 0)) {
    throw new Error('每天的词数目标必须为非负整数。')
  }
  const day = localDay()
  return db.transaction('rw', [db.goals, db.days, db.bookDays, db.pet], async () => {
    const pet = await getGlobalPetForUpdate(day)
    const saved = await db.goals.get('active')
    await db.goals.put({ ...saved, id: 'active', ...goal })
    const dayProgress = (await db.days.get(day)) ?? newDay(day)
    if (unlockMeal(dayProgress, goal, pet)) {
      await db.days.put(dayProgress)
      await db.pet.put(pet)
    }
  })
}

function unlockMeal(progress: PracticeDay, goal: GoalSettings, pet: GlobalPet) {
  if (progress.activeMealId || progress.practiced.reading.length < goal.reading || progress.practiced.dictation.length < goal.dictation) {
    return false
  }
  const lastMeal = pet.progress.meals[pet.progress.meals.length - 1]
  const meal = { id: crypto.randomUUID(), day: progress.day, food: pickFood(lastMeal?.food ?? pet.lastFood) }
  progress.activeMealId = meal.id
  progress.completed = true
  progress.earnedCoins = (progress.earnedCoins ?? 0) + 1
  pet.progress.meals.push(meal)
  pet.progress.coins += 1
  if (pet.progress.phase === 'slimming') pet.progress.slimmingCoins += 1
  return true
}

function pickFood(lastFood?: FoodId): FoodId {
  const options = foodIds.filter((food) => food !== lastFood)
  return options[Math.floor(Math.random() * options.length)]
}

export async function prepareMeal() {
  const day = localDay()
  return db.transaction('rw', [db.goals, db.days, db.bookDays, db.pet], async () => {
    const pet = await getGlobalPetForUpdate(day)
    const { progress } = pet

    if (!progress.meals.length) {
      const saved = await db.goals.get('active')
      const plan = saved && goalSettings(saved)
      if (!plan || !hasZeroGoals(plan)) return undefined

      const today = (await db.days.get(day)) ?? newDay(day)
      if (!unlockMeal(today, plan, pet)) return undefined
      await db.days.put(today)
      await db.pet.put(pet)
    }

    return { reward: progress.meals[0], weight: progress.weight, phase: progress.phase }
  })
}

export async function recordDailyWord(name: string, bookId: string, mode?: PracticeMode, correct = true, clean = false) {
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

    const pet = await getGlobalPetForUpdate(day)
    const dayProgress = (await db.days.get(day)) ?? newDay(day)
    const daily = retainDailyPractice(dayProgress)
    const entries = await activeBookPractice(dayProgress)
    let book = entries.find((entry) => entry.bookId === bookId)
    if (!book) {
      book = { bookId, words: emptyPractice() }
      entries.push(book)
    }
    // 每完整打完一遍就计一次：今日统计和开饭进度都按次数累计，同一个词重复练习也重复计数。
    book.words[mode].push(key)
    daily.words[mode].push(key)
    if (mode === 'dictation' && clean) {
      // 「今日默写正确数」：默写模式下没偷看且第一遍就拼对，每打完一遍计一次，只按默写统计。
      book.correctDictation = (book.correctDictation ?? 0) + 1
      daily.correctDictation = (daily.correctDictation ?? 0) + 1
    }
    const roundOpen = !dayProgress.activeMealId
    if (roundOpen) dayProgress.practiced[mode].push(key)
    const unlocked = roundOpen && plan && unlockMeal(dayProgress, goalSettings(plan), pet)
    if (unlocked) await db.pet.put(pet)
    await db.days.put(dayProgress)
  })
}

export async function claimMeal(rewardId: string) {
  const day = localDay()
  return db.transaction('rw', [db.pet, db.days, db.bookDays], async () => {
    const pet = await getGlobalPetForUpdate(day)
    const { progress } = pet
    const meal = progress.meals[0]
    if (!meal || meal.id !== rewardId) return undefined

    const today = (await db.days.get(day)) ?? newDay(day)
    retainDailyPractice(today)
    today.fed += 1
    if (today.activeMealId === rewardId) {
      today.practiced = emptyPractice()
      delete today.activeMealId
    }

    pet.lastFood = meal.food
    progress.meals.shift()
    if (progress.phase === 'growing') {
      progress.weight = Math.min(slimStartWeight, progress.weight + 1)
      if (progress.weight === slimStartWeight) progress.phase = 'slimming'
    }
    await db.days.put(today)
    await db.pet.put(pet)
    return { weight: progress.weight, phase: progress.phase }
  })
}

export async function spendSlimmingCoin() {
  const day = localDay()
  return db.transaction('rw', [db.pet, db.days, db.bookDays], async () => {
    const pet = await getGlobalPetForUpdate(day)
    const { progress } = pet
    if (progress.phase !== 'slimming' || progress.slimmingCoins < 1) return undefined

    progress.slimmingCoins -= 1
    progress.coins -= 1
    progress.weight = Math.max(slimTargetWeight, progress.weight - weightLossPerCoin)
    if (progress.weight === slimTargetWeight) progress.phase = 'growing'
    await db.pet.put(pet)
    return { weight: progress.weight, phase: progress.phase }
  })
}
