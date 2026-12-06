import Layout from '../../components/Layout'
import { localDay } from './components/DailyPlan/progress'
import { enablePetAudio, petEffectsAtom, playPetSound, setPetEffectsEnabled } from './components/DailyPlan/sound'
import { DictChapterButton } from './components/DictChapterButton'
import Progress from './components/Progress'
import PronunciationSwitcher from './components/PronunciationSwitcher'
import PronunciationToggles from './components/PronunciationToggles'
import ResultScreen from './components/ResultScreen'
import Speed from './components/Speed'
import StartButton from './components/StartButton'
import Switcher from './components/Switcher'
import TaskSidebar from './components/TaskSidebar'
import WordList from './components/WordList'
import WordPanel from './components/WordPanel'
import { useConfetti } from './hooks/useConfetti'
import { useDailyPlan } from './hooks/useDailyPlan'
import { useWordList } from './hooks/useWordList'
import { TypingContext, TypingStateActionType, initialState, typingReducer } from './store'
import Header from '@/components/Header'
import Tooltip from '@/components/Tooltip'
import { currentChapterAtom, currentDictIdAtom, dictionaryMapAtom, isReviewModeAtom, randomConfigAtom, reviewModeInfoAtom } from '@/store'
import { IsDesktop, isLegal } from '@/utils'
import { recordDailyPracticeSecond, useSaveChapterRecord } from '@/utils/db'
import { useMixPanelChapterLogUploader } from '@/utils/mixpanel'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import type React from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useMatch } from 'react-router-dom'
import { useImmerReducer } from 'use-immer'

const PRACTICE_IDLE_TIMEOUT_MS = 5 * 60 * 1000

const App: React.FC = () => {
  const [state, dispatch] = useImmerReducer(typingReducer, structuredClone(initialState))
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isPracticeFocused, setIsPracticeFocused] = useState(() => !document.hidden && document.hasFocus())
  const { words } = useWordList()
  const { dashboard, metrics } = useDailyPlan()
  const isPracticePage = Boolean(useMatch('/'))
  const isPetPage = Boolean(useMatch('/my-pet'))
  const location = useLocation()
  const pendingCollectionStart = useRef(location.state?.startCollectionReview === true)
  const rewardKey = dashboard?.reward?.id
  const announcedReward = useRef<string>()
  const idleTimer = useRef<number>()

  const [currentDictId, setCurrentDictId] = useAtom(currentDictIdAtom)
  const dictionaryMap = useAtomValue(dictionaryMapAtom)
  const setCurrentChapter = useSetAtom(currentChapterAtom)
  const randomConfig = useAtomValue(randomConfigAtom)
  const petEffects = useAtomValue(petEffectsAtom)
  const chapterLogUploader = useMixPanelChapterLogUploader(state)
  const saveChapterRecord = useSaveChapterRecord()

  const reviewModeInfo = useAtomValue(reviewModeInfoAtom)
  const isReviewMode = useAtomValue(isReviewModeAtom)

  const resetIdleTimer = useCallback(() => {
    window.clearTimeout(idleTimer.current)
    idleTimer.current = window.setTimeout(() => {
      dispatch({ type: TypingStateActionType.SET_IS_TYPING, payload: false })
    }, PRACTICE_IDLE_TIMEOUT_MS)
  }, [dispatch])

  useEffect(() => {
    if (!isPracticePage || isLoading || !state.isTyping || state.isFinished) return

    resetIdleTimer()
    return () => window.clearTimeout(idleTimer.current)
  }, [isPracticePage, isLoading, state.isTyping, state.isFinished, state.chapterData.attemptId, resetIdleTimer])

  useEffect(() => {
    if (!isPracticePage) dispatch({ type: TypingStateActionType.SET_IS_TYPING, payload: false })
  }, [dispatch, isPracticePage])

  useEffect(() => {
    window.addEventListener('pointerdown', enablePetAudio)
    window.addEventListener('keydown', enablePetAudio)
    return () => {
      window.removeEventListener('pointerdown', enablePetAudio)
      window.removeEventListener('keydown', enablePetAudio)
    }
  }, [])

  useEffect(() => {
    setPetEffectsEnabled(petEffects)
  }, [petEffects])

  useEffect(() => {
    if (rewardKey && announcedReward.current !== rewardKey) playPetSound('pop')
    announcedReward.current = rewardKey
  }, [rewardKey])

  useEffect(() => {
    // 检测用户设备
    if (!IsDesktop()) {
      setTimeout(() => {
        alert('每天背会儿单词建议在桌面浏览器中使用。平板电脑可以连接外接键盘练习。')
      }, 500)
    }
  }, [])

  // 在组件挂载和currentDictId改变时，检查当前字典是否存在，如果不存在，则将其重置为默认值
  useEffect(() => {
    const id = currentDictId
    if (!Object.hasOwn(dictionaryMap, id)) {
      setCurrentDictId('cet4')
      setCurrentChapter(0)
      return
    }
  }, [currentDictId, dictionaryMap, setCurrentChapter, setCurrentDictId])

  const skipWord = useCallback(() => {
    dispatch({ type: TypingStateActionType.SKIP_WORD })
  }, [dispatch])

  useEffect(() => {
    if (!isPracticePage) return

    // Focus changes stop the practice timer without changing the user's Start/Pause state.
    const onFocus = () => setIsPracticeFocused(!document.hidden)
    const onBlur = () => setIsPracticeFocused(false)
    const onVisibilityChange = () => setIsPracticeFocused(!document.hidden && document.hasFocus())
    onVisibilityChange()
    window.addEventListener('focus', onFocus)
    window.addEventListener('blur', onBlur)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [isPracticePage])

  useEffect(() => {
    state.chapterData.words?.length > 0 ? setIsLoading(false) : setIsLoading(true)
  }, [state.chapterData.words])

  useEffect(() => {
    // The result screen owns Enter and Space. A letter there must not resume the timer.
    if (!isPracticePage || state.isTyping || state.isFinished) return

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return
      if (e.target instanceof Element) {
        const control = e.target.closest(
          '[role="dialog"], [role="menu"], [role="listbox"], [role="option"], [role="switch"], [data-task-sidebar], [aria-expanded="true"], [aria-haspopup], input, textarea, select, [contenteditable="true"]',
        )
        // A focused popover button would otherwise turn Space into a click.
        if (control) return
      }
      if (!isLoading && e.key !== 'Enter' && (isLegal(e.key) || e.key === ' ') && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault()
        e.stopPropagation()
        dispatch({ type: TypingStateActionType.SET_IS_TYPING, payload: true })
      }
    }
    window.addEventListener('keydown', onKeyDown, true)

    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [state.isTyping, state.isFinished, isLoading, dispatch, isPracticePage])

  useEffect(() => {
    if (words !== undefined) {
      const initialIndex = isReviewMode && reviewModeInfo.reviewRecord?.index ? reviewModeInfo.reviewRecord.index : 0

      dispatch({
        type: TypingStateActionType.SETUP_CHAPTER,
        payload: { words, shouldShuffle: randomConfig.isOpen && !reviewModeInfo.collection, initialIndex },
      })
      if (pendingCollectionStart.current && reviewModeInfo.collection && words.length > 0) {
        pendingCollectionStart.current = false
        dispatch({ type: TypingStateActionType.SET_IS_TYPING, payload: true })
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words])

  useEffect(() => {
    // 当用户完成章节后且完成 word Record 数据保存，记录 chapter Record 数据,
    if (state.isFinished && !state.isSavingRecord) {
      chapterLogUploader()
      saveChapterRecord(state)
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.isFinished, state.isSavingRecord])

  useEffect(() => {
    // 启动计时器
    let intervalId: number
    if (isPracticePage && isPracticeFocused && state.isTyping && !state.isFinished) {
      intervalId = window.setInterval(() => {
        dispatch({ type: TypingStateActionType.TICK_TIMER })
        void recordDailyPracticeSecond(localDay()).catch(console.error)
      }, 1000)
    }
    return () => clearInterval(intervalId)
  }, [isPracticePage, isPracticeFocused, state.isTyping, state.isFinished, dispatch])

  useConfetti(state.isFinished)

  return (
    <TypingContext.Provider value={{ state: state, dispatch }}>
      <div className="flex min-h-screen">
        <TaskSidebar canFeed={Boolean(dashboard?.canFeed)} />
        <div className="relative min-w-0 flex-1">
          {isPracticePage ? (
            <>
              {state.isFinished && <ResultScreen dailyMetrics={metrics} />}
              <Layout className="pb-1">
                <Header>
                  <DictChapterButton />
                  <PronunciationSwitcher />
                  <PronunciationToggles />
                  <Switcher />
                  <StartButton isLoading={isLoading} />
                  {state.isShowSkip && (
                    <Tooltip content="跳过该词" className="shrink-0">
                      <button type="button" className="my-btn-primary whitespace-nowrap bg-orange-400" onClick={skipWord}>
                        下一词
                      </button>
                    </Tooltip>
                  )}
                </Header>
                <div className="container mx-auto flex h-full flex-1 flex-col items-center justify-center pb-1">
                  <div className="container relative mx-auto flex h-full flex-col items-center">
                    <div className="container flex flex-grow items-center justify-center">
                      {isLoading ? (
                        <div className="flex flex-col items-center justify-center ">
                          <div
                            className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid  border-indigo-400 border-r-transparent align-[-0.125em] motion-reduce:animate-[spin_1.5s_linear_infinite]"
                            role="status"
                          ></div>
                        </div>
                      ) : (
                        !state.isFinished && <WordPanel isPracticeFocused={isPracticeFocused} onPracticeInput={resetIdleTimer} />
                      )}
                    </div>
                    {!isLoading && !state.isFinished && (
                      <div className="flex w-full flex-col items-center gap-3 px-4">
                        <Progress dailyMetrics={metrics} />
                        <Speed bookId={reviewModeInfo.collection ?? currentDictId} day={localDay()} dailyMetrics={metrics} />
                      </div>
                    )}
                  </div>
                </div>
              </Layout>
              <WordList />
            </>
          ) : isPetPage ? (
            <main>
              <Outlet context={dashboard} />
            </main>
          ) : (
            <Layout>
              <Outlet context={dashboard} />
            </Layout>
          )}
        </div>
      </div>
    </TypingContext.Provider>
  )
}

export default App
