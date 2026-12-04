import type { DailyPracticeMetrics } from '../../hooks/useDailyPlan'
import { beginIgnoringRepeatSpace } from '../../repeatSpace'
import { TypingContext, TypingStateActionType } from '../../store'
import ConclusionBar from './ConclusionBar'
import RemarkRing from './RemarkRing'
import WordChip from './WordChip'
import Tooltip from '@/components/Tooltip'
import {
  collectionReviewNameAtom,
  currentChapterAtom,
  currentDictInfoAtom,
  isReviewModeAtom,
  randomConfigAtom,
  reviewModeInfoAtom,
  wordDictationConfigAtom,
} from '@/store'
import { addAttemptMistakesToErrorBook } from '@/utils/db'
import { getChapterLocation, getChapterTitle } from '@/utils/dictionaryChapters'
import { Transition } from '@headlessui/react'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { useNavigate } from 'react-router-dom'
import IconX from '~icons/tabler/x'

const ResultScreen = ({ dailyMetrics }: { dailyMetrics: DailyPracticeMetrics }) => {
  // eslint-disable-next-line  @typescript-eslint/no-non-null-assertion
  const { state, dispatch } = useContext(TypingContext)!

  const setWordDictationConfig = useSetAtom(wordDictationConfigAtom)
  const currentDictInfo = useAtomValue(currentDictInfoAtom)
  const [currentChapter, setCurrentChapter] = useAtom(currentChapterAtom)
  const randomConfig = useAtomValue(randomConfigAtom)
  const navigate = useNavigate()

  const setReviewModeInfo = useSetAtom(reviewModeInfoAtom)
  const isReviewMode = useAtomValue(isReviewModeAtom)
  const collectionReviewName = useAtomValue(collectionReviewNameAtom)
  const chapterTitle = getChapterTitle(currentDictInfo, currentChapter)
  const nextLocation = currentDictInfo.wordSets && getChapterLocation(currentDictInfo, currentChapter + 1)
  const nextWordSet = nextLocation && nextLocation.chapterInGroup === 0 ? nextLocation.group : undefined
  const nextLabel = nextWordSet ? '下一份词单' : '下一章节'
  const [errorBookStatus, setErrorBookStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  useEffect(() => {
    // tick a zero timer to calc the stats
    dispatch({ type: TypingStateActionType.TICK_TIMER, addTime: 0 })
  }, [dispatch])

  const wrongWords = useMemo(() => {
    return state.chapterData.userInputLogs
      .filter((log) => log.wrongCount > 0)
      .map((log) => state.chapterData.words[log.index])
      .filter((word) => word !== undefined)
  }, [state.chapterData.userInputLogs, state.chapterData.words])

  async function addToErrorBook() {
    setErrorBookStatus('saving')
    try {
      await addAttemptMistakesToErrorBook(
        state.chapterData.attemptId,
        wrongWords.map(({ name }) => name),
      )
      setErrorBookStatus('saved')
    } catch (error) {
      console.error(error)
      setErrorBookStatus('error')
    }
  }

  const isLastChapter = useMemo(() => {
    return currentChapter >= currentDictInfo.chapterCount - 1
  }, [currentChapter, currentDictInfo])

  const correctRate = useMemo(() => {
    const chapterLength = state.chapterData.words.length
    const correctCount = chapterLength - wrongWords.length
    return Math.floor((correctCount / chapterLength) * 100)
  }, [state.chapterData.words.length, wrongWords.length])

  const mistakeLevel = useMemo(() => {
    if (correctRate >= 85) {
      return 0
    } else if (correctRate >= 70) {
      return 1
    } else {
      return 2
    }
  }, [correctRate])

  const repeatButtonHandler = useCallback(async () => {
    if (isReviewMode) {
      return
    }

    dispatch({ type: TypingStateActionType.REPEAT_CHAPTER, shouldShuffle: randomConfig.isOpen })
  }, [isReviewMode, dispatch, randomConfig.isOpen])

  const dictationButtonHandler = useCallback(async () => {
    if (isReviewMode) {
      return
    }

    setWordDictationConfig((old) => ({ ...old, isOpen: true }))
    dispatch({ type: TypingStateActionType.REPEAT_CHAPTER, shouldShuffle: randomConfig.isOpen })
  }, [isReviewMode, setWordDictationConfig, dispatch, randomConfig.isOpen])

  const nextButtonHandler = useCallback(() => {
    if (isReviewMode) {
      return
    }

    if (!isLastChapter) {
      setCurrentChapter((old) => old + 1)
      dispatch({ type: TypingStateActionType.NEXT_CHAPTER })
    }
  }, [dispatch, isLastChapter, isReviewMode, setCurrentChapter])

  const exitButtonHandler = useCallback(() => {
    if (isReviewMode) {
      if (!collectionReviewName) setCurrentChapter(0)
      setReviewModeInfo((old) => ({ ...old, isReviewMode: false }))
    } else {
      dispatch({ type: TypingStateActionType.REPEAT_CHAPTER, shouldShuffle: false })
    }
  }, [collectionReviewName, dispatch, isReviewMode, setCurrentChapter, setReviewModeInfo])

  const onNavigateToGallery = useCallback(() => {
    if (!collectionReviewName) setCurrentChapter(0)
    setReviewModeInfo((old) => ({ ...old, isReviewMode: false }))
    navigate('/gallery')
  }, [collectionReviewName, navigate, setCurrentChapter, setReviewModeInfo])

  useHotkeys(
    'enter',
    (event) => {
      if (event.target instanceof Element && event.target.closest('[data-add-error-words]')) return
      event.preventDefault()
      nextButtonHandler()
    },
    [nextButtonHandler],
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (event.key !== ' ' && event.code !== 'Space') return
      if (event.target instanceof Element && event.target.closest('[role="dialog"], [data-task-sidebar], [data-add-error-words]')) return

      // Capture runs before Firefox chooses a new focus target for this key.
      event.preventDefault()
      event.stopImmediatePropagation()
      beginIgnoringRepeatSpace()
      void repeatButtonHandler()
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [repeatButtonHandler])

  useHotkeys(
    'shift+enter',
    () => {
      dictationButtonHandler()
    },
    { preventDefault: true },
  )

  return (
    <div className="absolute inset-0 z-30 overflow-y-auto">
      <div className="absolute inset-0 bg-gray-300 opacity-80 dark:bg-gray-600"></div>
      <Transition
        show={true}
        enter="ease-in duration-300"
        enterFrom="opacity-0"
        enterTo="opacity-100"
        leave="ease-out duration-100"
        leaveFrom="opacity-100"
        leaveTo="opacity-0"
      >
        <div className="flex h-screen items-center justify-center">
          <div className="my-card relative flex w-[90%] max-w-5xl flex-col overflow-hidden rounded-3xl bg-white px-5 pb-14 pt-10 shadow-lg dark:bg-gray-800 sm:px-10 lg:w-4/5">
            <div className="text-center font-sans text-xl font-normal text-gray-900 dark:text-gray-400 md:text-2xl">
              {collectionReviewName ?? `${currentDictInfo.name} ${isReviewMode ? '错题复习' : chapterTitle}`}
            </div>
            <button type="button" aria-label="关闭章节结算" className="absolute right-7 top-5" onClick={exitButtonHandler}>
              <IconX className="text-gray-400" />
            </button>
            <div className="mt-10 flex flex-row gap-2 overflow-hidden">
              <div
                role="group"
                aria-label="章节结算指标"
                className="flex flex-shrink-0 flex-grow-0 flex-col gap-3 px-4 sm:px-1 md:px-2 lg:px-4"
              >
                <RemarkRing remark={`${state.timerData.accuracy}%`} caption="正确率" percentage={state.timerData.accuracy} />
                <RemarkRing remark={dailyMetrics.reading.text} caption="背诵" percentage={dailyMetrics.reading.percentage} />
                <RemarkRing remark={dailyMetrics.dictation.text} caption="默写" percentage={dailyMetrics.dictation.percentage} />
              </div>
              <div className="z-10 ml-6 flex-1 overflow-visible rounded-xl bg-indigo-50 dark:bg-gray-700">
                <div className="customized-scrollbar z-20 ml-8 mr-1 flex h-80 flex-row flex-wrap content-start gap-4 overflow-y-auto overflow-x-hidden pr-7 pt-9">
                  {wrongWords.map((word, index) => (
                    <WordChip key={`${index}-${word.name}`} word={word} />
                  ))}
                </div>
                <div className="align-center flex w-full flex-row justify-start rounded-b-xl bg-indigo-200 px-4 dark:bg-indigo-400">
                  <ConclusionBar mistakeLevel={mistakeLevel} mistakeCount={wrongWords.length} />
                </div>
              </div>
            </div>
            <div className="mt-10 flex w-full flex-wrap justify-center gap-5 px-5 text-xl">
              {wrongWords.length > 0 && (
                <button
                  type="button"
                  data-add-error-words
                  className="my-btn-primary h-12 border-2 border-indigo-200 bg-indigo-50 text-base text-indigo-700 hover:bg-indigo-100 disabled:opacity-60 dark:border-indigo-600 dark:bg-indigo-900 dark:text-indigo-100"
                  disabled={state.isSavingRecord || errorBookStatus === 'saving' || errorBookStatus === 'saved'}
                  onClick={addToErrorBook}
                >
                  {errorBookStatus === 'saved' ? '已加入错题本' : '加入错题本'}
                </button>
              )}
              {!isReviewMode && (
                <>
                  <Tooltip content="快捷键：shift + enter">
                    <button
                      className="my-btn-primary h-12 border-2 border-solid border-gray-300 bg-white text-base text-gray-700 dark:border-gray-700 dark:bg-gray-600 dark:text-white dark:hover:bg-gray-700"
                      type="button"
                      onClick={dictationButtonHandler}
                      title="默写本章节"
                    >
                      默写本章节
                    </button>
                  </Tooltip>
                  <Tooltip content="快捷键：space">
                    <button
                      className="my-btn-primary h-12 border-2 border-solid border-gray-300 bg-white text-base text-gray-700 dark:border-gray-700 dark:bg-gray-600 dark:text-white dark:hover:bg-gray-700"
                      type="button"
                      onClick={repeatButtonHandler}
                      title="重复本章节"
                    >
                      重复本章节
                    </button>
                  </Tooltip>
                </>
              )}
              {!isLastChapter && !isReviewMode && (
                <Tooltip content="快捷键：enter">
                  <button
                    className="my-btn-primary max-w-64 min-h-[3rem] px-3 text-base font-bold"
                    type="button"
                    onClick={nextButtonHandler}
                    title={nextLabel}
                  >
                    {nextLabel}
                    {nextWordSet && <span className="block break-words text-xs font-normal">{nextWordSet.name} · 第 1 章</span>}
                  </button>
                </Tooltip>
              )}

              {isReviewMode && (
                <button
                  className="my-btn-primary h-12 text-base font-bold"
                  type="button"
                  onClick={onNavigateToGallery}
                  title="练习其他章节"
                >
                  练习其他章节
                </button>
              )}
            </div>
            {errorBookStatus === 'error' && (
              <p className="mt-3 text-center text-sm text-red-700 dark:text-red-300" role="alert">
                错词加入失败，请重试。
              </p>
            )}
          </div>
        </div>
      </Transition>
    </div>
  )
}

export default ResultScreen
