import { TypingContext, TypingStateActionType } from '../../store'
import type { TypingState } from '../../store/type'
import PrevAndNextWord from '../PrevAndNextWord'
import Phonetic from './components/Phonetic'
import Translation from './components/Translation'
import WordComponent from './components/Word'
import { usePrefetchPronunciationSound } from '@/hooks/usePronunciation'
import useSpeech from '@/hooks/useSpeech'
import {
  isReferenceWordAboveInputAtom,
  isReviewModeAtom,
  isShowPrevAndNextWordAtom,
  isTextSelectableAtom,
  loopWordConfigAtom,
  phoneticConfigAtom,
  pronunciationConfigAtom,
  reviewModeInfoAtom,
  wordDictationConfigAtom,
} from '@/store'
import type { Word } from '@/typings'
import { splitWordDetails } from '@/utils/wordDetails'
import { useAtomValue, useSetAtom } from 'jotai'
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'

export default function WordPanel({ isPracticeFocused, onPracticeInput }: { isPracticeFocused: boolean; onPracticeInput: () => void }) {
  // eslint-disable-next-line  @typescript-eslint/no-non-null-assertion
  const { state, dispatch } = useContext(TypingContext)!
  const phoneticConfig = useAtomValue(phoneticConfigAtom)
  const wordDictationConfig = useAtomValue(wordDictationConfigAtom)
  const isReferenceWordAboveInput = useAtomValue(isReferenceWordAboveInputAtom)
  const isTextSelectable = useAtomValue(isTextSelectableAtom)
  const isShowPrevAndNextWord = useAtomValue(isShowPrevAndNextWordAtom)
  const practiceAreaRef = useRef<HTMLDivElement>(null)
  const practiceGroupRef = useRef<HTMLDivElement>(null)
  const inputRowRef = useRef<HTMLDivElement>(null)
  const [wordComponentKey, setWordComponentKey] = useState(0)
  const [currentWordExerciseCount, setCurrentWordExerciseCount] = useState(0)
  const { times: loopWordTimes } = useAtomValue(loopWordConfigAtom)
  // Looping the same word keeps this index. Skip, previous, and a new chapter do not.
  useEffect(() => {
    setCurrentWordExerciseCount(0)
  }, [state.chapterData.index, state.chapterData.words])
  const currentWord = state.chapterData.words[state.chapterData.index]
  const { meanings, forms } = useMemo(() => splitWordDetails(currentWord), [currentWord])
  const nextWord = state.chapterData.words[state.chapterData.index + 1] as Word | undefined
  const { isOpen: readWord, isTransRead, transVolume } = useAtomValue(pronunciationConfigAtom)
  const meaningToRead = useMemo(() => meanings.replace(/【[^】]+】/g, '').trim(), [meanings])
  const canReadMeaning = isTransRead && !!meaningToRead && !!window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined'
  const speechOptions = useMemo(() => ({ volume: transVolume }), [transVolume])
  const { speak, cancel, speaking } = useSpeech(meaningToRead, speechOptions)
  const meaningPronunciation = useMemo(() => ({ play: (onEnd?: () => void) => speak(true, onEnd), cancel }), [speak, cancel])
  const currentAttempt = `${state.chapterData.attemptId}-${state.chapterData.index}-${wordComponentKey}`

  useLayoutEffect(() => {
    const area = practiceAreaRef.current
    const group = practiceGroupRef.current
    const input = inputRowRef.current
    if (!isReferenceWordAboveInput || !area || !group || !input) return

    const centerInputRow = () => {
      // Measure the normal position each time so the offset does not accumulate.
      group.style.top = ''
      const areaBounds = area.getBoundingClientRect()
      const groupBounds = group.getBoundingClientRect()
      const inputBounds = input.getBoundingClientRect()
      const desiredOffset = window.innerHeight / 2 - (inputBounds.top + inputBounds.height / 2)

      // The toolbar has 24px of bottom padding. Keep 8px clear on shorter windows.
      const minimumOffset = areaBounds.top - 16 - groupBounds.top
      const maximumOffset = areaBounds.bottom - groupBounds.bottom
      group.style.top = `${Math.max(minimumOffset, Math.min(desiredOffset, maximumOffset))}px`
    }

    centerInputRow()
    const observer = new ResizeObserver(centerInputRow)
    observer.observe(area)
    observer.observe(group)
    observer.observe(input)
    window.addEventListener('resize', centerInputRow)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', centerInputRow)
      group.style.top = ''
    }
  }, [currentAttempt, currentWord, isReferenceWordAboveInput])

  useEffect(() => {
    if (state.isTyping && canReadMeaning && !readWord) {
      meaningPronunciation.play()
      return meaningPronunciation.cancel
    }
  }, [state.isTyping, canReadMeaning, readWord, currentAttempt, currentWord, meaningPronunciation])

  const setReviewModeInfo = useSetAtom(reviewModeInfoAtom)
  const isReviewMode = useAtomValue(isReviewModeAtom)

  usePrefetchPronunciationSound(nextWord?.name)

  const reloadCurrentWordComponent = useCallback(() => {
    setWordComponentKey((old) => old + 1)
  }, [])

  const updateReviewRecord = useCallback(
    (state: TypingState) => {
      setReviewModeInfo((old) => ({
        ...old,
        reviewRecord: old.reviewRecord ? { ...old.reviewRecord, index: state.chapterData.index } : undefined,
      }))
    },
    [setReviewModeInfo],
  )

  const onFinish = useCallback(
    (skipRepeats = false) => {
      if (!skipRepeats && currentWordExerciseCount < loopWordTimes - 1) {
        setCurrentWordExerciseCount((old) => old + 1)
        dispatch({ type: TypingStateActionType.LOOP_CURRENT_WORD })
        reloadCurrentWordComponent()
        return
      }

      if (state.chapterData.index < state.chapterData.words.length - 1) {
        setCurrentWordExerciseCount(0)
        if (isReviewMode) {
          dispatch({
            type: TypingStateActionType.NEXT_WORD,
            payload: {
              updateReviewRecord,
            },
          })
        } else {
          dispatch({ type: TypingStateActionType.NEXT_WORD })
        }
        return
      }

      // 用户完成当前章节
      dispatch({ type: TypingStateActionType.FINISH_CHAPTER })
      if (isReviewMode) {
        setReviewModeInfo((old) => ({ ...old, reviewRecord: old.reviewRecord ? { ...old.reviewRecord, isFinished: true } : undefined }))
      }
    },
    [
      state.chapterData.index,
      state.chapterData.words.length,
      currentWordExerciseCount,
      loopWordTimes,
      dispatch,
      reloadCurrentWordComponent,
      isReviewMode,
      updateReviewRecord,
      setReviewModeInfo,
    ],
  )

  const onSkipWord = useCallback(
    (type: 'prev' | 'next') => {
      dispatch({ type: TypingStateActionType.STEP_WORD, direction: type })
    },
    [dispatch],
  )

  useHotkeys(
    'Ctrl + Shift + ArrowLeft',
    (e) => {
      e.preventDefault()
      onSkipWord('prev')
    },
    { preventDefault: true },
  )

  useHotkeys(
    'Ctrl + Shift + ArrowRight',
    (e) => {
      e.preventDefault()
      onSkipWord('next')
    },
    { preventDefault: true },
  )
  const [isShowTranslation, setIsHoveringTranslation] = useState(false)

  const handleShowTranslation = useCallback((checked: boolean) => {
    setIsHoveringTranslation(checked)
  }, [])

  useHotkeys(
    'tab',
    () => {
      handleShowTranslation(true)
    },
    { enableOnFormTags: true, preventDefault: true },
    [],
  )

  useHotkeys(
    'tab',
    () => {
      handleShowTranslation(false)
    },
    { enableOnFormTags: true, keyup: true, preventDefault: true },
    [],
  )

  const shouldShowTranslation = useMemo(() => {
    return isShowTranslation || state.isTransVisible
  }, [isShowTranslation, state.isTransVisible])

  return (
    <div ref={practiceAreaRef} className="relative flex h-full w-full flex-col items-center justify-center">
      {isShowPrevAndNextWord && state.isTyping && (
        <div className="absolute inset-x-0 top-2 hidden justify-between px-6 lg:flex">
          <PrevAndNextWord type="prev" />
          <PrevAndNextWord type="next" />
        </div>
      )}
      <div className="flex w-full flex-grow flex-col items-center justify-center pb-[4.5rem] pt-6">
        {currentWord && (
          <div ref={practiceGroupRef} className="relative flex w-full justify-center">
            {!state.isTyping && (
              <div className="absolute flex h-full w-full justify-center">
                <div className="z-10 flex w-full items-center backdrop-blur-sm">
                  <p className="w-full select-none text-center text-xl text-gray-600 dark:text-gray-50">
                    按任意键{state.timerData.time ? '继续' : '开始'}
                  </p>
                </div>
              </div>
            )}
            <div className="flex w-full min-w-0 max-w-3xl flex-col items-center px-4">
              <Translation
                trans={meanings}
                showTrans={shouldShowTranslation}
                speaking={speaking}
                onRead={canReadMeaning ? meaningPronunciation.play : undefined}
                onMouseEnter={() => handleShowTranslation(true)}
                onMouseLeave={() => handleShowTranslation(false)}
              />
              <WordComponent
                word={currentWord}
                inputRowRef={inputRowRef}
                onFinish={onFinish}
                onPracticeInput={onPracticeInput}
                isPracticeFocused={isPracticeFocused}
                pronunciationFollowUp={canReadMeaning ? meaningPronunciation : undefined}
                key={currentAttempt}
              />
              {phoneticConfig.isOpen && <Phonetic word={currentWord} />}
              {forms.length > 0 && !wordDictationConfig.isOpen && (
                <ul
                  aria-label="词形变化"
                  className={`mt-8 flex flex-wrap justify-center gap-x-7 gap-y-2 text-center text-lg text-gray-600 dark:text-gray-400 ${
                    shouldShowTranslation ? '' : 'invisible'
                  } ${isTextSelectable ? 'select-text' : ''}`}
                >
                  {forms.map((form) => (
                    <li key={form}>{form}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
