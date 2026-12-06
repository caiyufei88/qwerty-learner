import type { DailyPlanDashboard } from '../../hooks/useDailyPlan'
import { TypingContext, TypingStateActionType } from '../../store'
import PracticeHeatmap from './PracticeHeatmap'
import styles from './dailyPlan.module.css'
import { defaultGoal, readBookProgress, resetBookAndDailyPractice, saveDailyGoal, wordKey } from './progress'
import { currentChapterAtom, currentDictIdAtom, dictionaryListAtom, reviewModeInfoAtom } from '@/store'
import { wordListFetcher } from '@/utils/wordListFetcher'
import { Dialog } from '@headlessui/react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { atomWithStorage } from 'jotai/utils'
import { ArrowLeft, PencilLine, RotateCcw } from 'lucide-react'
import type { FormEvent } from 'react'
import { useContext, useMemo, useRef, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import useSWR from 'swr'

type Draft = { reading: string; dictation: string }
const estimateBookAtom = atomWithStorage<string | null>('dailyPlanEstimateBookId', null)

function isValidTarget(value: number) {
  return Number.isSafeInteger(value) && value >= 0
}

function EstimateField({
  id,
  label,
  completedLabel,
  total,
  remaining,
  value,
}: {
  id: string
  label: string
  completedLabel: string
  total?: number
  remaining?: number
  value: string
}) {
  const count = Number(value)
  const days = remaining !== undefined && isValidTarget(count) && count > 0 ? Math.ceil(remaining / count) : undefined

  return (
    <div className={styles.planField}>
      <span id={`${id}-estimate-label`}>{label}</span>
      <output className={styles.estimate} htmlFor={id} aria-labelledby={`${id}-estimate-label`}>
        {days === undefined ? '—' : `${days} 天`}
      </output>
      {total !== undefined && remaining !== undefined && (
        <div className={styles.bookProgress}>
          <span>
            {completedLabel} {total - remaining} 词
          </span>
          <span>剩余 {remaining} 词</span>
        </div>
      )}
    </div>
  )
}

export function BackToPractice() {
  return (
    <Link to="/" className={styles.back}>
      <ArrowLeft size={16} aria-hidden />
      返回练习
    </Link>
  )
}

export default function WordPlanPage() {
  const dashboard = useOutletContext<DailyPlanDashboard | undefined>()
  const books = useAtomValue(dictionaryListAtom)
  const currentDictId = useAtomValue(currentDictIdAtom)
  const setCurrentChapter = useSetAtom(currentChapterAtom)
  const setReviewModeInfo = useSetAtom(reviewModeInfoAtom)
  const typing = useContext(TypingContext)
  const savedGoal = dashboard?.plan
  const [draft, setDraft] = useState<Draft>()
  const [estimateBookId, setEstimateBookId] = useAtom(estimateBookAtom)
  const [saving, setSaving] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [bookToClear, setBookToClear] = useState<{ id: string; name: string }>()
  const [message, setMessage] = useState('')
  const cancelClearRef = useRef<HTMLButtonElement>(null)
  const editing = draft !== undefined || !savedGoal
  const fields = draft ?? {
    reading: String(savedGoal?.reading ?? defaultGoal.reading),
    dictation: String(savedGoal?.dictation ?? defaultGoal.dictation),
  }
  const book = books.find(({ id }) => id === (estimateBookId ?? savedGoal?.estimateBookId))
  const { data: bookWords, error: bookError } = useSWR(book?.url, wordListFetcher)
  const progress = useLiveQuery(() => (book ? readBookProgress(book.id) : undefined), [book?.id])
  const counts = useMemo(() => {
    if (!book || !bookWords || !progress || progress.bookId !== book.id) return undefined
    const seen = new Map(progress.words.map((word) => [word.word, word]))
    const keys = new Set(bookWords.map(({ name }) => wordKey(name)).filter(Boolean))
    const remaining = { reading: 0, dictation: 0 }
    keys.forEach((key) => {
      const record = seen.get(key)
      if (!record || record.read === false) remaining.reading += 1
      if (!record?.dictated) remaining.dictation += 1
    })
    return { total: keys.size, remaining }
  }, [book, bookWords, progress])

  function editPlan() {
    setMessage('')
    setDraft(fields)
  }

  function closeClearDialog() {
    if (clearing) return
    setBookToClear(undefined)
    setMessage('')
  }

  async function clearReadingProgress() {
    if (clearing || !bookToClear) return
    setClearing(true)
    setMessage('')
    try {
      await resetBookAndDailyPractice(bookToClear.id)
      if (currentDictId === bookToClear.id) {
        setCurrentChapter(0)
        setReviewModeInfo({ isReviewMode: false, reviewRecord: undefined })
        typing?.dispatch({
          type: TypingStateActionType.SETUP_CHAPTER,
          payload: { words: typing.state.chapterData.words, shouldShuffle: false },
        })
      }
      setBookToClear(undefined)
    } catch {
      setMessage('清空背诵记录失败，请重试。')
    } finally {
      setClearing(false)
    }
  }

  async function submitPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || !editing) return
    const reading = Number(fields.reading)
    const dictation = Number(fields.dictation)
    if (!isValidTarget(reading) || !isValidTarget(dictation)) {
      setMessage('请输入大于或等于零的整数目标。')
      return
    }

    setSaving(true)
    setMessage('')
    try {
      await saveDailyGoal({ reading, dictation })
      setDraft(undefined)
    } catch {
      setMessage('计划保存失败，请重试。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={`${styles.page} ${styles.wordPlan}`} aria-labelledby="word-plan-title">
      <header className={styles.header}>
        <h1 id="word-plan-title" className={styles.title}>
          单词计划
        </h1>
        {!editing && (
          <div className={styles.headerActions}>
            <button type="button" className={styles.secondary} onClick={editPlan} disabled={clearing}>
              <PencilLine size={16} aria-hidden />
              修改
            </button>
          </div>
        )}
      </header>
      {dashboard ? (
        <>
          <form className={styles.form} onSubmit={submitPlan} aria-labelledby="daily-target-title">
            <h2 id="daily-target-title" className={styles.sectionTitle}>
              每日任务量
            </h2>
            <div className={styles.planFields}>
              <label className={styles.planField}>
                每天背词数
                <input
                  id="daily-reading-target"
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={fields.reading}
                  disabled={!editing || saving}
                  onChange={(event) => setDraft({ ...fields, reading: event.target.value })}
                />
              </label>
              <label className={styles.planField}>
                每天默写词数
                <input
                  id="daily-dictation-target"
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={fields.dictation}
                  disabled={!editing || saving}
                  onChange={(event) => setDraft({ ...fields, dictation: event.target.value })}
                />
              </label>
            </div>
            <p className={styles.savedNote}>所有词书共用这一组任务量。背词和默写分别累计，达标就能给毛球开饭。</p>
            {message && !bookToClear && (
              <p className={styles.error} role="alert">
                {message}
              </p>
            )}
            {editing ? (
              <div className={styles.formActions}>
                {savedGoal && (
                  <button
                    type="button"
                    className={styles.secondary}
                    disabled={saving}
                    onClick={() => {
                      setDraft(undefined)
                      setMessage('')
                    }}
                  >
                    取消
                  </button>
                )}
                <button type="submit" className={styles.primary} disabled={saving}>
                  {saving ? '正在保存…' : '保存单词计划'}
                </button>
              </div>
            ) : (
              <p className={styles.savedState} role="status">
                已保存
              </p>
            )}
          </form>
          <section className={`${styles.form} ${styles.estimateSection}`} aria-labelledby="book-estimate-title">
            <header className={styles.estimateHeader}>
              <h2 id="book-estimate-title" className={styles.sectionTitle}>
                词书进度估算
              </h2>
              {book && (
                <button
                  type="button"
                  className={`${styles.secondary} ${styles.clearReading}`}
                  aria-haspopup="dialog"
                  disabled={clearing}
                  onClick={() => {
                    setMessage('')
                    setBookToClear(book)
                  }}
                >
                  清空本词书的背诵记录
                </button>
              )}
            </header>
            <label className={styles.planField}>
              词书
              <select title={book?.name} value={book?.id ?? ''} onChange={(event) => setEstimateBookId(event.target.value)}>
                <option value="">请选择词书</option>
                {books.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {book && book.name.length > 20 && (
              <p className={styles.selectedBook} aria-hidden>
                {book.name}
              </p>
            )}
            {bookError && (
              <p className={styles.error} role="alert">
                词书读取失败，暂时无法估算天数。
              </p>
            )}
            <div className={styles.planFields}>
              <EstimateField
                id="daily-reading-target"
                label="背完这套词书需要多少天？"
                completedLabel="已背"
                total={counts?.total}
                remaining={counts?.remaining.reading}
                value={fields.reading}
              />
              <EstimateField
                id="daily-dictation-target"
                label="默完这套词书需要多少天？"
                completedLabel="已默写"
                total={counts?.total}
                remaining={counts?.remaining.dictation}
                value={fields.dictation}
              />
            </div>
          </section>
        </>
      ) : (
        <p role="status">正在读取单词计划…</p>
      )}
      {dashboard && (
        <div className={styles.heatmaps}>
          <PracticeHeatmap mode="reading" today={dashboard.day} history={dashboard.readingHistory} />
          <PracticeHeatmap mode="dictation" today={dashboard.day} history={dashboard.dictationHistory} />
        </div>
      )}
      <div className={styles.pageActions}>
        <BackToPractice />
      </div>
      {bookToClear && (
        <Dialog open initialFocus={cancelClearRef} onClose={closeClearDialog} className={styles.clearDialog}>
          <div className={styles.dialogBackdrop} aria-hidden="true" />
          <div className={styles.dialogPosition}>
            <Dialog.Panel className={styles.dialogPanel}>
              <div className={styles.dialogIcon} aria-hidden="true">
                <RotateCcw size={20} />
              </div>
              <Dialog.Title className={styles.dialogTitle}>清空本词书的背诵记录</Dialog.Title>
              <p className={styles.dialogBook}>{bookToClear.name}</p>
              <Dialog.Description as="div" className={styles.dialogDescription}>
                <p>清空后，本词书已背诵的单词记录将会被清零，请谨慎操作。</p>
                <p>本词书的默写和章节进度也会重置，首页的今日背诵和今日默写会按其他词书的练习重新统计。毛球的成长和金币会保留。</p>
              </Dialog.Description>
              {message && (
                <p className={styles.error} role="alert">
                  {message}
                </p>
              )}
              <div className={styles.dialogActions}>
                <button type="button" ref={cancelClearRef} className={styles.secondary} onClick={closeClearDialog} disabled={clearing}>
                  取消
                </button>
                <button type="button" className={styles.confirmClear} onClick={() => void clearReadingProgress()} disabled={clearing}>
                  {clearing ? '正在清空…' : '确认清空'}
                </button>
              </div>
            </Dialog.Panel>
          </div>
        </Dialog>
      )}
    </section>
  )
}
