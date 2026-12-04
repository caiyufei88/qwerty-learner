import { useDeleteWordRecord } from '../../../utils/db'
import Chapter from '../Chapter'
import { ErrorTable } from '../ErrorTable'
import { getRowsFromErrorWordData } from '../ErrorTable/columns'
import { ReviewDetail } from '../ReviewDetail'
import useErrorWordData from '../hooks/useErrorWords'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { currentChapterAtom, currentDictIdAtom, reviewModeInfoAtom } from '@/store'
import type { Dictionary } from '@/typings'
import { getChapterGroups } from '@/utils/dictionaryChapters'
import { isLocalWordBook, maxLocalWordBookNameLength, renameLocalWordBook, renameLocalWordSet } from '@/utils/localWordBooks'
import range from '@/utils/range'
import { useAtom, useSetAtom } from 'jotai'
import { Pencil, Plus } from 'lucide-react'
import type { FormEvent } from 'react'
import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import IcOutlineCollectionsBookmark from '~icons/ic/outline-collections-bookmark'
import MajesticonsPaperFoldTextLine from '~icons/majesticons/paper-fold-text-line'
import PajamasReviewList from '~icons/pajamas/review-list'

enum Tab {
  Chapters = 'chapters',
  Errors = 'errors',
  Review = 'review',
}

function WordSetHeading({ bookId, wordSet }: { bookId: string; wordSet: ReturnType<typeof getChapterGroups>[number] }) {
  const [draftName, setDraftName] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = draftName?.trim()
    if (!name || saving) return
    setSaving(true)
    setError('')
    try {
      await renameLocalWordSet(bookId, wordSet.id, name)
      setDraftName(undefined)
    } catch {
      setError('词单名称保存失败，请重试。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      {draftName === undefined ? (
        <>
          <h4 className="min-w-0 break-words font-semibold">{wordSet.name}</h4>
          <span className="text-xs text-slate-600 dark:text-slate-400">
            {wordSet.length} 词 · {wordSet.chapterCount} 章
          </span>
          <button
            type="button"
            aria-label={`重命名词单 ${wordSet.name}`}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            onClick={() => setDraftName(wordSet.name)}
          >
            <Pencil size={14} aria-hidden />
          </button>
        </>
      ) : (
        <form className="flex flex-wrap items-center gap-2" onSubmit={saveName} onKeyDown={(event) => event.stopPropagation()}>
          <input
            aria-label="词单名称"
            autoFocus
            className="min-w-0 rounded-md border border-slate-300 px-3 py-1.5 dark:border-slate-600 dark:bg-gray-800"
            value={draftName}
            maxLength={maxLocalWordBookNameLength}
            required
            disabled={saving}
            onChange={(event) => setDraftName(event.target.value)}
          />
          <button
            type="submit"
            className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm text-white disabled:opacity-50"
            disabled={saving || !draftName.trim()}
          >
            保存词单名称
          </button>
          <button
            type="button"
            className="rounded-md px-2 py-1.5 text-sm"
            disabled={saving}
            onClick={() => {
              setDraftName(undefined)
              setError('')
            }}
          >
            取消
          </button>
          {error && (
            <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  )
}

export default function DictDetail({ dictionary: dict }: { dictionary: Dictionary }) {
  const [currentChapter, setCurrentChapter] = useAtom(currentChapterAtom)
  const [currentDictId, setCurrentDictId] = useAtom(currentDictIdAtom)
  const [curTab, setCurTab] = useState<Tab>(Tab.Chapters)
  const setReviewModeInfo = useSetAtom(reviewModeInfoAtom)
  const navigate = useNavigate()
  const { deleteWordRecord } = useDeleteWordRecord()
  const [reload, setReload] = useState(false)
  const [draftName, setDraftName] = useState<string>()
  const [savingName, setSavingName] = useState(false)
  const [renameError, setRenameError] = useState('')
  const canRename = isLocalWordBook(dict.url)
  const chapterGroups = getChapterGroups(dict)
  const newName = draftName?.trim()

  const chapter = useMemo(() => (dict.id === currentDictId ? currentChapter : 0), [currentChapter, currentDictId, dict.id])
  const { errorWordData, isLoading, error } = useErrorWordData(dict, reload)

  const tableData = useMemo(() => {
    return getRowsFromErrorWordData(errorWordData)
  }, [errorWordData])

  const onDelete = useCallback(
    async (word: string) => {
      await deleteWordRecord(word, dict.id)
      setReload((old) => !old)
    },
    [deleteWordRecord, dict.id],
  )

  const onChangeChapter = useCallback(
    (index: number) => {
      setCurrentDictId(dict.id)
      setCurrentChapter(index)
      setReviewModeInfo((old) => ({ ...old, isReviewMode: false }))
      navigate('/')
    },
    [dict.id, navigate, setCurrentChapter, setCurrentDictId, setReviewModeInfo],
  )

  const handleTabChange = useCallback(
    (value: Tab) => {
      if (value !== curTab) {
        setCurTab(value)
      }
    },
    [curTab],
  )

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canRename || !newName || newName === dict.name || savingName) return
    setSavingName(true)
    setRenameError('')
    try {
      await renameLocalWordBook(dict.id, newName)
      setDraftName(undefined)
    } catch {
      setRenameError('名称保存失败，请重试。')
    } finally {
      setSavingName(false)
    }
  }

  return (
    <div className="flex flex-col rounded-[4rem] px-4 py-3 pl-5 text-gray-800 dark:text-gray-300">
      <div className="text mb-3 flex min-h-[9rem] flex-col gap-2">
        {draftName === undefined ? (
          <div className="flex items-start gap-3">
            <h3 className="min-w-0 break-words text-2xl font-semibold">{dict.name}</h3>
            {canRename && (
              <button
                type="button"
                className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-sm hover:border-indigo-500 hover:text-indigo-600 dark:border-slate-600 dark:hover:text-indigo-300"
                onClick={() => setDraftName(dict.name)}
              >
                <Pencil size={14} aria-hidden />
                修改词书名称
              </button>
            )}
          </div>
        ) : (
          <form
            className="max-w-lg"
            onSubmit={saveName}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.stopPropagation()
            }}
          >
            <div className="flex items-center gap-2">
              <input
                aria-label="词书名称"
                autoFocus
                className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-1.5 dark:border-slate-600 dark:bg-gray-800"
                value={draftName}
                maxLength={maxLocalWordBookNameLength}
                required
                disabled={savingName}
                onChange={(event) => {
                  setDraftName(event.target.value)
                  setRenameError('')
                }}
              />
              <button
                type="submit"
                className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm text-white disabled:opacity-50"
                disabled={!newName || newName === dict.name || savingName}
              >
                保存
              </button>
              <button
                type="button"
                className="rounded-md px-2 py-1.5 text-sm hover:bg-slate-100 dark:hover:bg-gray-700"
                disabled={savingName}
                onClick={() => {
                  setDraftName(undefined)
                  setRenameError('')
                }}
              >
                取消
              </button>
            </div>
            {renameError && (
              <p role="alert" className="mt-1 text-sm text-rose-600 dark:text-rose-400">
                {renameError}
              </p>
            )}
          </form>
        )}
        <p className="mt-1">
          {canRename && `${chapterGroups.length} 份词单 · `}
          {dict.chapterCount} 章节
        </p>
        <p>共 {dict.length} 词</p>
        {canRename ? (
          <Link
            to={`/import-words?book=${encodeURIComponent(dict.id)}`}
            className="inline-flex w-fit items-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.stopPropagation()
            }}
          >
            <Plus size={16} aria-hidden />
            追加单词
          </Link>
        ) : (
          <p>{dict.description}</p>
        )}
        <div className="self-end">
          <ToggleGroup type="single" value={curTab} onValueChange={handleTabChange}>
            <ToggleGroupItem
              value={Tab.Chapters}
              disabled={curTab === Tab.Chapters}
              className={`${curTab === Tab.Chapters ? 'text-primary-foreground bg-primary' : ''} disabled:opacity-100`}
            >
              <MajesticonsPaperFoldTextLine className="mr-1.5 text-gray-500" />
              {canRename ? '词单与章节' : '章节选择'}
            </ToggleGroupItem>
            {errorWordData.length > 0 && (
              <>
                <ToggleGroupItem
                  value={Tab.Errors}
                  disabled={curTab === Tab.Errors}
                  className={`${curTab === Tab.Errors ? 'text-primary-foreground bg-primary' : ''} disabled:opacity-100`}
                >
                  <IcOutlineCollectionsBookmark className="mr-1.5 text-gray-500" />
                  查看错题
                </ToggleGroupItem>
                <ToggleGroupItem
                  value={Tab.Review}
                  disabled={curTab === Tab.Review}
                  className={`${curTab === Tab.Review ? 'text-primary-foreground bg-primary' : ''} disabled:opacity-100`}
                >
                  <PajamasReviewList className="mr-1.5 text-gray-500" />
                  错题回顾
                </ToggleGroupItem>
              </>
            )}
          </ToggleGroup>
        </div>
      </div>
      <div className="flex pl-0">
        <Tabs value={curTab} className="h-[30rem] w-full ">
          <TabsContent value={Tab.Chapters} className="h-full ">
            <ScrollArea className="h-[30rem] ">
              <div className="space-y-5">
                {chapterGroups.map((group) => (
                  <section
                    key={group.id}
                    aria-label={canRename ? group.name : undefined}
                    className={canRename ? 'rounded-xl border border-slate-200 p-3 dark:border-slate-700' : ''}
                  >
                    {canRename && <WordSetHeading bookId={dict.id} wordSet={group} />}
                    <div className="flex w-full flex-wrap gap-3">
                      {range(0, group.chapterCount, 1).map((index) => (
                        <Chapter
                          key={index}
                          index={group.firstChapter + index}
                          displayIndex={index}
                          checked={chapter === group.firstChapter + index}
                          dictID={dict.id}
                          onChange={onChangeChapter}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </ScrollArea>
          </TabsContent>
          <TabsContent value={Tab.Errors} className="h-full">
            <ErrorTable data={tableData} isLoading={isLoading} error={error} onDelete={onDelete} />
          </TabsContent>
          <TabsContent value={Tab.Review} className="h-full">
            <ReviewDetail errorData={errorWordData} dict={dict} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
