import ErrorRow from './ErrorRow'
import ExportCSV from './ExportCSV'
import type { ISortType } from './HeadWrongNumber'
import HeadWrongNumber from './HeadWrongNumber'
import Pagination, { ITEM_PER_PAGE } from './Pagination'
import RowDetail from './RowDetail'
import { loadCollectionWords } from './review'
import { currentRowDetailAtom } from './store'
import type { groupedWordRecords } from './type'
import { dictionaryMapAtom, randomConfigAtom, reviewModeInfoAtom } from '@/store'
import { useAuth } from '@/store/auth'
import { db, useDeleteWordRecord } from '@/utils/db'
import { favoriteWordKey } from '@/utils/db/favorite-words'
import { ReviewRecord, type WordRecord } from '@/utils/db/record'
import shuffle from '@/utils/shuffle'
import * as ScrollArea from '@radix-ui/react-scroll-area'
import { useLiveQuery } from 'dexie-react-hooks'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { BookOpen, ListChecks, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

const getRecordKey = (record: Pick<groupedWordRecords, 'word' | 'dict'>) => JSON.stringify([record.dict, record.word])

export function ErrorBook() {
  return <WordCollection />
}

export function FavoriteWords() {
  return <WordCollection favorites />
}

function WordCollection({ favorites = false }: { favorites?: boolean }) {
  const { user } = useAuth()
  const userId = user?.id
  const noun = favorites ? '收藏' : '错题'
  const [errorRecords, setErrorRecords] = useState<groupedWordRecords[]>([])
  const favoriteRecords = useLiveQuery(
    async () => {
      if (!favorites || !userId) return []
      const saved = await db.favoriteWords.where('userId').equals(userId).toArray()
      return saved
        .sort((left, right) => right.addedAt - left.addedAt)
        .map((favorite) => ({ word: favorite.word.name, dict: favorite.dict, records: [], wrongCount: 0, favorite }))
    },
    [favorites, userId],
    [],
  )
  const groupedRecords = favorites ? favoriteRecords : errorRecords
  const [currentPage, setCurrentPage] = useState(1)
  const totalPages = useMemo(() => Math.ceil(groupedRecords.length / ITEM_PER_PAGE), [groupedRecords.length])
  const [sortType, setSortType] = useState<ISortType>('asc')
  const [isBatchMode, setIsBatchMode] = useState(false)
  const [selectedRecordKeys, setSelectedRecordKeys] = useState<Set<string>>(new Set())
  const [isBatchDeleting, setIsBatchDeleting] = useState(false)
  const [isStartingReview, setIsStartingReview] = useState(false)
  const [reviewFailed, setReviewFailed] = useState(false)
  const reviewRequest = useRef<AbortController>()
  const navigate = useNavigate()
  const dictionaryMap = useAtomValue(dictionaryMapAtom)
  const randomConfig = useAtomValue(randomConfigAtom)
  const setReviewModeInfo = useSetAtom(reviewModeInfoAtom)
  const [currentRowDetail, setCurrentRowDetail] = useAtom(currentRowDetailAtom)
  const { deleteWordRecord } = useDeleteWordRecord()

  useEffect(() => () => setCurrentRowDetail(null), [setCurrentRowDetail])
  useEffect(() => () => reviewRequest.current?.abort(), [favorites, userId])

  const setPage = useCallback(
    (page: number) => {
      if (page < 1 || page > totalPages) return
      setCurrentPage(page)
    },
    [totalPages],
  )

  const setSort = useCallback(
    (sortType: ISortType) => {
      setSortType(sortType)
      setPage(1)
    },
    [setPage],
  )

  const sortedRecords = useMemo(() => {
    if (favorites || sortType === 'none') return groupedRecords
    return [...groupedRecords].sort((a, b) => {
      if (sortType === 'asc') {
        return a.wrongCount - b.wrongCount
      } else {
        return b.wrongCount - a.wrongCount
      }
    })
  }, [favorites, groupedRecords, sortType])

  const startReview = async () => {
    const collection = favorites ? 'favorite-words' : 'error-book'
    const request = new AbortController()
    reviewRequest.current = request
    setIsStartingReview(true)
    setReviewFailed(false)
    try {
      const words = await loadCollectionWords(sortedRecords, dictionaryMap)
      if (request.signal.aborted) return
      const reviewRecord = new ReviewRecord(collection, randomConfig.isOpen ? shuffle(words) : words)
      setReviewModeInfo({ isReviewMode: true, reviewRecord, collection })
      navigate('/', { state: { startCollectionReview: true } })
    } catch (error) {
      if (request.signal.aborted) return
      console.error(error)
      setReviewFailed(true)
    } finally {
      if (reviewRequest.current === request) setIsStartingReview(false)
    }
  }

  const renderRecords = useMemo(() => {
    const start = (currentPage - 1) * ITEM_PER_PAGE
    const end = start + ITEM_PER_PAGE
    return sortedRecords.slice(start, end)
  }, [currentPage, sortedRecords])

  const allCurrentPageSelected = renderRecords.length > 0 && renderRecords.every((record) => selectedRecordKeys.has(getRecordKey(record)))

  useEffect(() => {
    if (totalPages === 0) {
      setCurrentPage(1)
      return
    }
    if (currentPage > totalPages) {
      setCurrentPage(totalPages)
    }
  }, [currentPage, totalPages])

  useEffect(() => {
    if (favorites) return
    db.wordRecords
      .where('wrongCount')
      .above(0)
      .and((record) => record.inErrorBook !== false)
      .toArray()
      .then((records) => {
        const groups: groupedWordRecords[] = []

        records.forEach((record) => {
          let group = groups.find((g) => g.word === record.word && g.dict === record.dict)
          if (!group) {
            group = { word: record.word, dict: record.dict, records: [], wrongCount: 0 }
            groups.push(group)
          }
          group.records.push(record as WordRecord)
        })

        groups.forEach((group) => {
          group.wrongCount = group.records.reduce((acc, cur) => {
            acc += cur.wrongCount
            return acc
          }, 0)
        })

        setErrorRecords(groups)
      })
  }, [favorites])

  const deleteRecord = async (record: groupedWordRecords) => {
    if (!record.favorite) return deleteWordRecord(record.word, record.dict)
    try {
      await db.favoriteWords.delete(favoriteWordKey(record.favorite))
      return 1
    } catch (error) {
      console.error(error)
      return 0
    }
  }

  const handleDelete = async (record: groupedWordRecords) => {
    const deletedCount = await deleteRecord(record)
    if (!deletedCount && favorites) window.alert('取消收藏失败，请重试。')
    if (!deletedCount) return

    if (!favorites) setErrorRecords((prev) => prev.filter((item) => getRecordKey(item) !== getRecordKey(record)))
  }

  const toggleBatchMode = () => {
    if (isBatchDeleting) return
    setIsBatchMode((current) => !current)
    setSelectedRecordKeys(new Set())
  }

  const toggleRecordSelection = (record: groupedWordRecords) => {
    const key = getRecordKey(record)
    setSelectedRecordKeys((current) => {
      const next = new Set(current)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }

  const toggleCurrentPageSelection = () => {
    setSelectedRecordKeys((current) => {
      const next = new Set(current)
      renderRecords.forEach((record) => {
        const key = getRecordKey(record)
        if (allCurrentPageSelected) {
          next.delete(key)
        } else {
          next.add(key)
        }
      })
      return next
    })
  }

  const handleBatchDelete = async () => {
    if (selectedRecordKeys.size === 0 || isBatchDeleting) return
    const confirmation = favorites
      ? `确定取消选中的 ${selectedRecordKeys.size} 条收藏吗？`
      : `确定删除选中的 ${selectedRecordKeys.size} 条错题吗？此操作不可撤销。`
    if (!window.confirm(confirmation)) return

    setIsBatchDeleting(true)
    try {
      const recordsToDelete = groupedRecords.filter((record) => selectedRecordKeys.has(getRecordKey(record)))
      const results = await Promise.all(
        recordsToDelete.map(async (record) => ({
          record,
          deletedCount: await deleteRecord(record),
        })),
      )
      const deletedKeys = new Set(results.filter(({ deletedCount }) => deletedCount).map(({ record }) => getRecordKey(record)))

      if (!favorites) setErrorRecords((current) => current.filter((record) => !deletedKeys.has(getRecordKey(record))))
      setSelectedRecordKeys(new Set())
      if (deletedKeys.size === recordsToDelete.length) {
        setIsBatchMode(false)
      } else {
        window.alert(favorites ? '部分收藏取消失败，请重试' : '部分错题删除失败，请重试')
      }
    } finally {
      setIsBatchDeleting(false)
    }
  }

  return (
    <>
      <div className={`relative h-screen w-full bg-gray-50 text-sm ease-in dark:bg-gray-900 ${currentRowDetail ? 'blur-sm' : ''}`}>
        <div className="mx-auto flex h-full w-full max-w-7xl flex-col px-6 py-4">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-100 bg-white px-4 py-3 shadow-sm dark:border-gray-700 dark:bg-gray-800">
            <div className="flex flex-wrap items-center gap-2">
              {favorites && <h1 className="mr-2 text-base font-semibold text-gray-900 dark:text-white">收藏单词</h1>}
              <button
                type="button"
                className={`flex h-9 items-center gap-2 rounded-lg px-3 text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-300 ${
                  isBatchMode
                    ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300'
                    : 'text-gray-600 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-700'
                }`}
                onClick={toggleBatchMode}
                aria-pressed={isBatchMode}
                disabled={isBatchDeleting}
              >
                <ListChecks className="h-4 w-4" aria-hidden />
                {favorites ? '批量取消收藏' : '批量删除'}
              </button>
              {isBatchMode && (
                <>
                  <button
                    type="button"
                    className="flex h-9 items-center gap-1.5 rounded-lg bg-rose-50 px-3 text-sm text-rose-600 transition-colors hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-rose-900/30 dark:text-rose-300"
                    onClick={handleBatchDelete}
                    disabled={selectedRecordKeys.size === 0 || isBatchDeleting}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                    {isBatchDeleting
                      ? `${favorites ? '取消' : '删除'}中...`
                      : `${favorites ? '取消所选收藏' : '删除所选'}${selectedRecordKeys.size > 0 ? ` (${selectedRecordKeys.size})` : ''}`}
                  </button>
                  <button
                    type="button"
                    className="h-9 rounded-lg px-2 text-sm text-gray-500 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-700"
                    onClick={toggleBatchMode}
                    disabled={isBatchDeleting}
                  >
                    取消
                  </button>
                </>
              )}
            </div>

            <span className="ml-3 hidden text-xs text-gray-400 dark:text-gray-500 lg:inline">
              {isBatchMode ? `已选择 ${selectedRecordKeys.size} 条${noun}` : '点击单词查看详细信息'}
            </span>

            <div className="ml-auto flex items-center gap-2">
              <ExportCSV renderRecords={sortedRecords} favorites={favorites} />
              <button
                type="button"
                className="flex h-9 items-center gap-2 rounded-lg bg-indigo-500 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-300 disabled:cursor-not-allowed disabled:opacity-50"
                onClick={startReview}
                disabled={isStartingReview || isBatchDeleting || sortedRecords.length === 0}
              >
                <BookOpen className="h-4 w-4" aria-hidden />
                {isStartingReview ? '正在加载…' : favorites ? '复习收藏' : '复习错题'}
              </button>
            </div>
          </div>
          {reviewFailed && (
            <p role="alert" className="mt-2 text-right text-rose-600 dark:text-rose-300">
              复习词表加载失败，请重试。
            </p>
          )}

          <div className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
            <div className="grid grid-cols-[2rem_minmax(6rem,2fr)_minmax(0,6fr)_7rem_7rem_3rem] items-center gap-4 border-b border-gray-100 bg-gray-50 px-5 py-3 text-xs font-medium text-gray-500 dark:border-gray-700 dark:bg-gray-800/80 dark:text-gray-400">
              <span className="flex items-center justify-center">
                {isBatchMode && (
                  <input
                    type="checkbox"
                    className="h-4 w-4 cursor-pointer rounded border-gray-300 text-indigo-500 focus:ring-indigo-400"
                    checked={allCurrentPageSelected}
                    onChange={toggleCurrentPageSelection}
                    aria-label={`选择本页全部${noun}`}
                    disabled={renderRecords.length === 0 || isBatchDeleting}
                  />
                )}
              </span>
              <span>单词</span>
              <span>释义</span>
              {favorites ? <span>收藏时间</span> : <HeadWrongNumber sortType={sortType} setSortType={setSort} />}
              <span>词典</span>
              <span className="text-center">操作</span>
            </div>

            <ScrollArea.Root className="min-h-0 flex-1 overflow-hidden">
              <ScrollArea.Viewport className="h-full w-full">
                <ul className="divide-y divide-gray-100 dark:divide-gray-700">
                  {renderRecords.map((record) => (
                    <ErrorRow
                      key={getRecordKey(record)}
                      record={record}
                      onDelete={() => handleDelete(record)}
                      isBatchMode={isBatchMode}
                      isSelected={selectedRecordKeys.has(getRecordKey(record))}
                      onToggleSelect={() => toggleRecordSelection(record)}
                    />
                  ))}
                  {renderRecords.length === 0 && <li className="px-5 py-16 text-center text-sm text-gray-400">暂无{noun}</li>}
                </ul>
              </ScrollArea.Viewport>
              <ScrollArea.Scrollbar className="flex w-2 touch-none select-none bg-transparent p-0.5" orientation="vertical">
                <ScrollArea.Thumb className="flex-1 rounded-full bg-gray-300 dark:bg-gray-600" />
              </ScrollArea.Scrollbar>
            </ScrollArea.Root>
          </div>

          {totalPages > 0 && (
            <Pagination className="justify-center pt-3 text-xs" page={currentPage} setPage={setPage} totalPages={totalPages} />
          )}
        </div>
      </div>
      {currentRowDetail && <RowDetail currentRowDetail={currentRowDetail} allRecords={sortedRecords} />}
    </>
  )
}
