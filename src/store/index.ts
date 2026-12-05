import atomForConfig from './atomForConfig'
import { reviewInfoAtom } from './reviewInfoAtom'
import {
  DISMISS_START_CARD_DATE_KEY,
  MAX_TRANSLATION_FONT_SIZE,
  MIN_TRANSLATION_FONT_SIZE,
  TRANSLATION_FONT_SIZE_STEP,
  defaultFontSizeConfig,
} from '@/constants'
import { dictionaries, idDictionaryMap } from '@/resources/dictionary'
import { correctSoundResources, keySoundResources, wrongSoundResources } from '@/resources/soundResource'
import type { Dictionary, InfoPanelState, LoopWordTimesOption, PhoneticType, PronunciationType, WordDictationType } from '@/typings'
import type { ReviewRecord } from '@/utils/db/record'
import { listLocalWordBooks } from '@/utils/localWordBooks'
import { liveQuery } from 'dexie'
import { atom } from 'jotai'
import { atomWithObservable, atomWithStorage } from 'jotai/utils'

export const currentDictIdAtom = atomWithStorage('currentDict', 'cet4')
const localWordBooksAtom = atomWithObservable(() => liveQuery(listLocalWordBooks))
export const dictionaryListAtom = atom(async (get) => [...(await get(localWordBooksAtom)), ...dictionaries])
export const dictionaryMapAtom = atom(async (get) => {
  const books = await get(dictionaryListAtom)
  return Object.fromEntries(books.map((book) => [book.id, book])) as Record<string, Dictionary>
})
export const currentDictInfoAtom = atom(async (get) => {
  const id = get(currentDictIdAtom)
  return (await get(dictionaryMapAtom))[id] ?? idDictionaryMap.cet4
})

export const currentChapterAtom = atomWithStorage('currentChapter', 0)

export const loopWordConfigAtom = atomForConfig<{ times: LoopWordTimesOption }>('loopWordConfig', {
  times: 1,
})

export const keySoundsConfigAtom = atomForConfig('keySoundsConfig', {
  isOpen: true,
  isOpenClickSound: true,
  volume: 1,
  resource: keySoundResources[0],
})

export const hintSoundsConfigAtom = atomForConfig('hintSoundsConfig', {
  isOpen: true,
  volume: 1,
  isOpenWrongSound: true,
  isOpenCorrectSound: true,
  wrongResource: wrongSoundResources[0],
  correctResource: correctSoundResources[0],
})

export const pronunciationConfigAtom = atomForConfig('pronunciation', {
  isOpen: true,
  volume: 1,
  type: 'us' as PronunciationType,
  name: '美音',
  isLoop: false,
  isTransRead: false,
  transVolume: 1,
  rate: 1,
})

export const fontSizeConfigAtom = atomForConfig('fontsize', defaultFontSizeConfig, (config) => {
  if (config.translationFontVersion === defaultFontSizeConfig.translationFontVersion) return config
  const reduction = config.translationFontVersion === 1 ? 2 * TRANSLATION_FONT_SIZE_STEP : 0
  return {
    ...config,
    translateFont: Number.isFinite(config.translateFont)
      ? Math.max(MIN_TRANSLATION_FONT_SIZE, Math.min(config.translateFont - reduction, MAX_TRANSLATION_FONT_SIZE))
      : defaultFontSizeConfig.translateFont,
    translationFontVersion: defaultFontSizeConfig.translationFontVersion,
  }
})

export const pronunciationIsOpenAtom = atom((get) => get(pronunciationConfigAtom).isOpen)

export const pronunciationIsTransReadAtom = atom((get) => get(pronunciationConfigAtom).isTransRead)

export const randomConfigAtom = atomForConfig('randomConfig', {
  isOpen: false,
})

export const isShowPrevAndNextWordAtom = atomWithStorage('isShowPrevAndNextWord', true)

export const isReferenceWordAboveInputAtom = atomWithStorage('isReferenceWordAboveInput', false)

export const isIgnoreCaseAtom = atomWithStorage('isIgnoreCase', true)

export const typingDelayMsAtom = atomWithStorage('typingDelayMs', 1000)

export const isShowAnswerOnHoverAtom = atomWithStorage('isShowAnswerOnHover', true)

export const isTextSelectableAtom = atomWithStorage('isTextSelectable', false)

export const reviewModeInfoAtom = reviewInfoAtom({
  isReviewMode: false,
  reviewRecord: undefined as ReviewRecord | undefined,
})
export const isReviewModeAtom = atom((get) => get(reviewModeInfoAtom).isReviewMode)
export const collectionReviewNameAtom = atom((get) => {
  const collection = get(reviewModeInfoAtom).collection
  if (collection) return collection === 'favorite-words' ? '收藏单词' : '错题本'
})

export const phoneticConfigAtom = atomForConfig('phoneticConfig', {
  isOpen: true,
  type: 'us' as PhoneticType,
})

export const isOpenDarkModeAtom = atomWithStorage('isOpenDarkModeAtom', window.matchMedia('(prefers-color-scheme: dark)').matches)

export const isShowSkipAtom = atom(false)

export const isInDevModeAtom = atom(false)

export const infoPanelStateAtom = atom<InfoPanelState>({
  donate: false,
  vsc: false,
  community: false,
  redBook: false,
})

export const wordDictationConfigAtom = atomForConfig('wordDictationConfig', {
  isOpen: false,
  type: 'hideAll' as WordDictationType,
})

export const dismissStartCardDateAtom = atomWithStorage<Date | null>(DISMISS_START_CARD_DATE_KEY, null)

// Enhanced version promotion popup state
export const hasSeenEnhancedPromotionAtom = atomWithStorage('hasSeenEnhancedPromotion', false)

// for dev test
//   dismissStartCardDateAtom = atom<Date | null>(new Date())
