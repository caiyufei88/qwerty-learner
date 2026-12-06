import type { WordUpdateAction } from '../InputHandler'
import InputHandler from '../InputHandler'
import Letter from './Letter'
import Notation from './Notation'
import { TipAlert } from './TipAlert'
import style from './index.module.css'
import { initialWordState } from './type'
import type { WordState } from './type'
import Tooltip from '@/components/Tooltip'
import type { PronunciationFollowUp, WordPronunciationIconRef } from '@/components/WordPronunciationIcon'
import { WordPronunciationIcon } from '@/components/WordPronunciationIcon'
import { EXPLICIT_SPACE } from '@/constants'
import useKeySounds from '@/hooks/useKeySounds'
import { recordDailyWord } from '@/pages/Typing/components/DailyPlan/progress'
import { isRepeatSpacePending } from '@/pages/Typing/repeatSpace'
import { TypingContext, TypingStateActionType } from '@/pages/Typing/store'
import {
  currentChapterAtom,
  currentDictInfoAtom,
  fontSizeConfigAtom,
  isIgnoreCaseAtom,
  isReferenceWordAboveInputAtom,
  isShowAnswerOnHoverAtom,
  isTextSelectableAtom,
  pronunciationIsOpenAtom,
  typingDelayMsAtom,
  wordDictationConfigAtom,
} from '@/store'
import type { PracticeWord, Word } from '@/typings'
import { CTRL, getUtcStringForMixpanel, isImeText, straightenQuotes } from '@/utils'
import { useSaveWordRecord } from '@/utils/db'
import { useAtomValue } from 'jotai'
import type { Ref } from 'react'
import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { useImmer } from 'use-immer'

const vowelLetters = ['A', 'E', 'I', 'O', 'U']

export default function WordComponent({
  word,
  inputRowRef,
  onFinish,
  onPracticeInput,
  isPracticeFocused,
  pronunciationFollowUp,
}: {
  word: PracticeWord
  inputRowRef: Ref<HTMLDivElement>
  onFinish: (skipRepeats?: boolean) => void
  onPracticeInput: () => void
  isPracticeFocused: boolean
  pronunciationFollowUp?: PronunciationFollowUp
}) {
  // eslint-disable-next-line  @typescript-eslint/no-non-null-assertion
  const { state, dispatch } = useContext(TypingContext)!
  const [wordState, setWordState] = useImmer<WordState>(structuredClone(initialWordState))

  const wordDictationConfig = useAtomValue(wordDictationConfigAtom)
  const { foreignFont } = useAtomValue(fontSizeConfigAtom)
  const isReferenceWordAboveInput = useAtomValue(isReferenceWordAboveInputAtom)
  const isTextSelectable = useAtomValue(isTextSelectableAtom)
  const isIgnoreCase = useAtomValue(isIgnoreCaseAtom)
  const typingDelayMs = useAtomValue(typingDelayMsAtom)
  const isShowAnswerOnHover = useAtomValue(isShowAnswerOnHoverAtom)
  // const wordLogUploader = useMixPanelWordLogUploader(state)
  const [playKeySound, playBeepSound, playHintSound] = useKeySounds()
  const pronunciationIsOpen = useAtomValue(pronunciationIsOpenAtom)
  const [isHoveringWord, setIsHoveringWord] = useState(false)
  const currentDictionary = useAtomValue(currentDictInfoAtom)
  const { id: bookId, language: currentLanguage, languageCategory: currentLanguageCategory } = word.sourceDictionary ?? currentDictionary
  const saveWordRecord = useSaveWordRecord(bookId)
  const currentChapter = useAtomValue(currentChapterAtom)

  const [showTipAlert, setShowTipAlert] = useState(false)
  const [showImeTip, setShowImeTip] = useState(false)
  const imeTipTimerRef = useRef<number>()
  const completedWordRef = useRef<Word>()
  const dictationEligible = useRef(true)
  const wrongDictationRecorded = useRef(false)
  // These languages are typed in Latin or ASCII. A CJK IME character is noise
  // unless the word itself asks for that character. Chinese and Japanese answers are not in this set.
  const guardImeNoise = currentLanguage === 'en' || currentLanguage === 'de' || currentLanguage === 'romaji' || currentLanguage === 'code'

  const showImeTipForAWhile = useCallback(() => {
    setShowImeTip(true)
    window.clearTimeout(imeTipTimerRef.current)
    imeTipTimerRef.current = window.setTimeout(() => setShowImeTip(false), 4000)
  }, [])

  useEffect(() => {
    return () => window.clearTimeout(imeTipTimerRef.current)
  }, [])
  const wordPronunciationIconRef = useRef<WordPronunciationIconRef>(null)
  const pendingRecordRef = useRef({
    word: word.name,
    wrongCount: 0,
    letterTimeArray: [] as number[],
    letterMistake: {} as WordState['letterMistake'],
    saved: false,
  })
  const savePendingRecord = useCallback(() => {
    const pending = pendingRecordRef.current
    if (pending.saved || pending.wrongCount <= 0) return
    pending.saved = true
    void saveWordRecord({
      word: pending.word,
      wrongCount: pending.wrongCount,
      letterTimeArray: pending.letterTimeArray.slice(),
      letterMistake: structuredClone(pending.letterMistake),
    })
  }, [saveWordRecord])

  useEffect(() => {
    const pending = pendingRecordRef.current
    if (pending.word !== word.name) {
      pendingRecordRef.current = {
        word: word.name,
        wrongCount: 0,
        letterTimeArray: [],
        letterMistake: {},
        saved: false,
      }
      return
    }

    pendingRecordRef.current = {
      word: word.name,
      wrongCount: wordState.wrongCount,
      letterTimeArray: wordState.letterTimeArray,
      letterMistake: wordState.letterMistake,
      saved: pending.saved,
    }
  })

  useEffect(() => savePendingRecord, [savePendingRecord, state.chapterData.index, word.name])

  useEffect(() => {
    // Skipping the last word finishes the chapter without changing its name.
    if (!state.isFinished) return
    savePendingRecord()
  }, [savePendingRecord, state.isFinished])

  useEffect(() => {
    // run only when word changes
    dictationEligible.current = true
    wrongDictationRecorded.current = false
    let headword = ''
    try {
      headword = word.name.replace(new RegExp(' ', 'g'), EXPLICIT_SPACE)
      headword = headword.replace(new RegExp('…', 'g'), '..')
    } catch (e) {
      console.error('word.name is not a string', word)
      headword = ''
    }

    const newWordState = structuredClone(initialWordState)
    newWordState.displayWord = headword
    newWordState.letterStates = new Array(headword.length).fill('normal')
    newWordState.startTime = getUtcStringForMixpanel()
    newWordState.randomLetterVisible = headword.split('').map(() => Math.random() > 0.4)
    setWordState(newWordState)
  }, [word, setWordState])

  const updateInput = useCallback(
    (updateAction: WordUpdateAction) => {
      switch (updateAction.type) {
        case 'add':
          if (updateAction.value === ' ') {
            updateAction.event.preventDefault()
            // The key that restarted the chapter is not the first letter.
            if (isRepeatSpacePending()) return
          }

          if (wordState.hasWrong || wordState.isFinished) return

          onPracticeInput()
          setWordState((state) => {
            state.inputWord += updateAction.value === ' ' ? EXPLICIT_SPACE : updateAction.value
          })
          break

        default:
          console.warn('unknown update type', updateAction)
      }
    },
    [wordState.hasWrong, wordState.isFinished, onPracticeInput, setWordState],
  )

  const handleUpdateInput = useCallback(
    (action: WordUpdateAction) => {
      if (action.type !== 'add' || !guardImeNoise) {
        updateInput(action)
        return
      }

      // Curly quotes still complete don't / it's. Other IME text is not a mistake.
      const value = straightenQuotes(action.value)
      if (isImeText(value)) {
        const start = wordState.inputWord.length
        const expected = wordState.displayWord.slice(start, start + value.length)
        const same = isIgnoreCase ? expected.toLowerCase() === value.toLowerCase() : expected === value
        if (!same) {
          showImeTipForAWhile()
          return
        }
      }

      setShowImeTip(false)
      updateInput(value === action.value ? action : { ...action, value })
    },
    [guardImeNoise, isIgnoreCase, showImeTipForAWhile, updateInput, wordState.displayWord, wordState.inputWord.length],
  )

  const handleHoverWord = useCallback(
    (checked: boolean) => {
      if (checked && state.isTyping && wordDictationConfig.isOpen && isShowAnswerOnHover) dictationEligible.current = false
      setIsHoveringWord(checked)
    },
    [isShowAnswerOnHover, state.isTyping, wordDictationConfig.isOpen],
  )

  useHotkeys(
    'tab',
    () => {
      handleHoverWord(true)
    },
    { enableOnFormTags: true, preventDefault: true },
    [handleHoverWord],
  )

  useHotkeys(
    'tab',
    () => {
      handleHoverWord(false)
    },
    { enableOnFormTags: true, keyup: true, preventDefault: true },
    [handleHoverWord],
  )
  useHotkeys(
    'ctrl+j',
    () => {
      if (state.isTyping) {
        wordPronunciationIconRef.current?.play()
      }
    },
    [state.isTyping],
    { enableOnFormTags: true, preventDefault: true },
  )

  const getLetterVisible = useCallback(
    (index: number) => {
      if (wordState.letterStates[index] === 'correct' || (isShowAnswerOnHover && isHoveringWord)) return true

      if (wordDictationConfig.isOpen) {
        if (wordDictationConfig.type === 'hideAll') return false

        const letter = wordState.displayWord[index]
        if (wordDictationConfig.type === 'hideVowel') {
          return vowelLetters.includes(letter.toUpperCase()) ? false : true
        }
        if (wordDictationConfig.type === 'hideConsonant') {
          return vowelLetters.includes(letter.toUpperCase()) ? true : false
        }
        if (wordDictationConfig.type === 'randomHide') {
          return wordState.randomLetterVisible[index]
        }
      }
      return true
    },
    [
      isHoveringWord,
      isShowAnswerOnHover,
      wordDictationConfig.isOpen,
      wordDictationConfig.type,
      wordState.displayWord,
      wordState.letterStates,
      wordState.randomLetterVisible,
    ],
  )

  useEffect(() => {
    const inputLength = wordState.inputWord.length
    /**
     * TODO: 当用户输入错误时，会报错
     * Cannot update a component (`App`) while rendering a different component (`WordComponent`). To locate the bad setState() call inside `WordComponent`, follow the stack trace as described in https://reactjs.org/link/setstate-in-render
     * 目前不影响生产环境，猜测是因为开发环境下 react 会两次调用 useEffect 从而展示了这个 warning
     * 但这终究是一个 bug，需要修复
     */
    if (wordState.hasWrong || wordState.isFinished || inputLength === 0 || wordState.displayWord.length === 0) {
      return
    }

    const inputChar = wordState.inputWord[inputLength - 1]
    const correctChar = wordState.displayWord[inputLength - 1]
    let isEqual = false
    if (inputChar != undefined && correctChar != undefined) {
      isEqual = isIgnoreCase ? inputChar.toLowerCase() === correctChar.toLowerCase() : inputChar === correctChar
    }

    if (!wordDictationConfig.isOpen || (isShowAnswerOnHover && isHoveringWord)) dictationEligible.current = false
    const isDictating = wordDictationConfig.isOpen && dictationEligible.current
    if (isEqual) {
      // 输入正确时
      setWordState((state) => {
        state.letterTimeArray.push(Date.now())
        state.correctCount += 1
      })

      if (inputLength >= wordState.displayWord.length) {
        // 完成输入时
        completedWordRef.current = word
        const mode = !wordDictationConfig.isOpen ? 'reading' : isDictating ? 'dictation' : undefined
        void recordDailyWord(word.name, bookId, mode).catch(console.error)
        setWordState((state) => {
          state.letterStates[inputLength - 1] = 'correct'
          state.isFinished = true
          state.endTime = getUtcStringForMixpanel()
        })
        playHintSound()
      } else {
        setWordState((state) => {
          state.letterStates[inputLength - 1] = 'correct'
        })
        playKeySound()
      }

      dispatch({ type: TypingStateActionType.REPORT_CORRECT_WORD })
    } else {
      if (isDictating && !wrongDictationRecorded.current) {
        wrongDictationRecorded.current = true
        void recordDailyWord(word.name, bookId, 'dictation', false).catch(console.error)
      }
      // 出错时
      playBeepSound()
      setWordState((state) => {
        state.letterStates[inputLength - 1] = 'wrong'
        state.hasWrong = true
        state.hasMadeInputWrong = true
        state.wrongCount += 1
        state.letterTimeArray = []

        if (state.letterMistake[inputLength - 1]) {
          state.letterMistake[inputLength - 1].push(inputChar)
        } else {
          state.letterMistake[inputLength - 1] = [inputChar]
        }

        const currentState = JSON.parse(JSON.stringify(state))
        dispatch({ type: TypingStateActionType.REPORT_WRONG_WORD, payload: { letterMistake: currentState.letterMistake } })
      })

      if (currentChapter === 0 && state.chapterData.index === 0 && wordState.wrongCount >= 3) {
        setShowTipAlert(true)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wordState.inputWord])

  useEffect(() => {
    if (wordState.hasWrong) {
      const timer = setTimeout(() => {
        setWordState((state) => {
          state.inputWord = ''
          state.letterStates = new Array(state.letterStates.length).fill('normal')
          state.hasWrong = false
        })
      }, 300)

      return () => {
        clearTimeout(timer)
      }
    }
  }, [wordState.hasWrong, setWordState])

  useEffect(() => {
    if (!wordState.isFinished) return

    dispatch({ type: TypingStateActionType.SET_IS_SAVING_RECORD, payload: true })
    const pending = pendingRecordRef.current
    if (!pending.saved) {
      pending.saved = true
      saveWordRecord({
        word: word.name,
        wrongCount: wordState.wrongCount,
        letterTimeArray: wordState.letterTimeArray,
        letterMistake: wordState.letterMistake,
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wordState.isFinished])

  useEffect(() => {
    if (!state.isTyping || !isPracticeFocused) return
    const isComplete = wordState.isFinished && completedWordRef.current === word

    if (isComplete && typingDelayMs === 0) {
      onFinish()
      return
    }

    let advanced = false
    const advance = (skipRepeats = false) => {
      if (advanced) return
      advanced = true
      if (isComplete) {
        onFinish(skipRepeats)
      } else {
        dispatch({ type: TypingStateActionType.SKIP_WORD })
      }
    }

    const onEnter = (event: KeyboardEvent) => {
      if (
        event.key !== 'Enter' ||
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === 229 ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return
      if (
        event.target instanceof Element &&
        event.target.closest(
          'input, select, [contenteditable="true"], [data-favorite-word], [data-task-sidebar], [role="dialog"], [role="menu"], [role="listbox"], [role="switch"], [aria-haspopup="dialog"]',
        )
      )
        return

      // Use Enter for the word transition, including when a toolbar button still has focus.
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) advance(true)
    }

    const timer = isComplete ? window.setTimeout(() => advance(), typingDelayMs) : undefined
    window.addEventListener('keydown', onEnter, true)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onEnter, true)
    }
  }, [dispatch, onFinish, state.isTyping, isPracticeFocused, typingDelayMs, word, wordState.isFinished])

  useEffect(() => {
    if (wordState.wrongCount >= (wordDictationConfig.isOpen ? 1 : 4)) {
      dispatch({ type: TypingStateActionType.SET_IS_SKIP, payload: true })
    }
  }, [wordState.wrongCount, wordDictationConfig.isOpen, dispatch])

  const letterCount = wordState.displayWord.length
  const enteredCount = wordState.letterStates.filter((letterState) => letterState === 'correct').length
  const inputProgress = letterCount ? (enteredCount / letterCount) * 100 : 0
  const fitEnglishWord = currentLanguage === 'en' && letterCount > 0 && window.CSS?.supports('font-size', '1cqw')
  // The prompt has fixed letter spacing and speaker space. The input has proportional tracking.
  const promptSpacing = letterCount * 0.32 + (pronunciationIsOpen ? 3.5 : 0)
  const promptFit = `calc((100cqw - ${promptSpacing}rem) / ${letterCount * 0.61})`
  const inputFit = `calc((100cqw - 0.25rem) / ${letterCount * 0.71})`
  const fittedFontSize = fitEnglishWord ? `clamp(16px, min(${promptFit}, ${inputFit}), ${foreignFont}px)` : undefined

  return (
    <>
      <InputHandler updateInput={handleUpdateInput} onImeText={showImeTipForAWhile} language={currentLanguage} />
      <div
        lang={currentLanguageCategory !== 'code' ? currentLanguageCategory : 'en'}
        className={`grid w-full grid-cols-[minmax(0,1fr)_minmax(0,max-content)_minmax(0,1fr)] items-center gap-y-5 pt-6 ${
          fitEnglishWord ? '[container-type:inline-size]' : ''
        }`}
      >
        <div
          ref={inputRowRef}
          role="group"
          aria-label="单词输入"
          className={`col-start-2 min-w-0 break-all font-mono leading-tight tracking-[0.18em] ${
            wordState.hasWrong ? 'text-red-600 dark:text-red-400' : 'text-gray-900 dark:text-gray-100'
          } ${isReferenceWordAboveInput ? 'order-last' : ''}`}
          style={{ fontSize: fittedFontSize ? `calc(${fittedFontSize} * 0.9)` : foreignFont * 0.9 }}
        >
          <span className="whitespace-pre-wrap">{wordState.inputWord.replaceAll(EXPLICIT_SPACE, ' ')}</span>
          <span aria-hidden="true" className="inline-block h-[.95em] w-px bg-current align-[-.08em]" />
        </div>
        <div
          role="progressbar"
          aria-label="当前单词输入进度"
          aria-valuenow={enteredCount}
          aria-valuemax={letterCount || undefined}
          aria-valuetext={`${enteredCount} / ${letterCount}`}
          className="col-span-full h-1 w-full max-w-md justify-self-center overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700"
        >
          <div className="h-full rounded-full bg-[#597ac2] dark:bg-blue-400" style={{ width: `${inputProgress}%` }} />
        </div>
        {['romaji', 'hapin'].includes(currentLanguage) && word.notation && (
          <div className={`col-span-full justify-self-center ${isReferenceWordAboveInput ? 'order-first' : ''}`}>
            <Notation notation={word.notation} />
          </div>
        )}
        <div
          className={`tooltip-info relative col-start-2 flex min-w-0 items-center gap-2 bg-transparent p-0 leading-normal shadow-none dark:bg-transparent sm:gap-6 ${
            wordDictationConfig.isOpen ? 'tooltip' : ''
          } ${isReferenceWordAboveInput ? 'order-first' : ''}`}
          data-tip="按 Tab 快捷键显示完整单词"
        >
          <div
            data-practice-word
            onMouseEnter={() => handleHoverWord(true)}
            onMouseLeave={() => handleHoverWord(false)}
            className={`flex min-w-0 flex-wrap items-center tracking-[0.12em] ${isTextSelectable && 'select-all'} ${
              wordState.hasWrong ? style.wrong : ''
            }`}
          >
            {wordState.displayWord.split('').map((t, index) => {
              return (
                <Letter
                  key={`${index}-${t}`}
                  letter={t}
                  visible={getLetterVisible(index)}
                  state={wordState.letterStates[index]}
                  fontSize={fittedFontSize}
                />
              )
            })}
          </div>
          {pronunciationIsOpen && (
            <div className="h-8 w-8 shrink-0">
              <Tooltip content={`快捷键${CTRL} + J`}>
                <WordPronunciationIcon
                  word={word}
                  lang={currentLanguage}
                  autoPlay={state.isTyping}
                  followUp={pronunciationFollowUp}
                  ref={wordPronunciationIconRef}
                  className="h-full w-full"
                />
              </Tooltip>
            </div>
          )}
        </div>
      </div>
      <TipAlert className="fixed bottom-10 right-3" show={showTipAlert} setShow={setShowTipAlert} />
      <TipAlert
        className="fixed bottom-10 left-4"
        show={showImeTip}
        setShow={setShowImeTip}
        title="请关闭输入法"
        description="这次输入已忽略，不计错，练习也不会暂停。"
      />
    </>
  )
}
