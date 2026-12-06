import DictDetail from './DictDetail'
import { useDictStats } from './hooks/useDictStats'
import bookCover from '@/assets/book-cover.png'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import useIntersectionObserver from '@/hooks/useIntersectionObserver'
import { currentChapterAtom, currentDictIdAtom, reviewModeInfoAtom } from '@/store'
import type { Dictionary } from '@/typings'
import { deleteLocalWordBook } from '@/utils/deleteLocalWordBook'
import { isLocalWordBook } from '@/utils/localWordBooks'
import * as Progress from '@radix-ui/react-progress'
import { useAtom, useSetAtom } from 'jotai'
import { AlertTriangle } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

interface Props {
  dictionary: Dictionary
  isPicked: boolean
  onSelect: () => void
  onDeselect: () => void
}

export default function DictionaryComponent({ dictionary, isPicked, onSelect, onDeselect }: Props) {
  const [currentDictID, setCurrentDictID] = useAtom(currentDictIdAtom)
  const setCurrentChapter = useSetAtom(currentChapterAtom)
  const setReviewModeInfo = useSetAtom(reviewModeInfoAtom)
  const [params, setParams] = useSearchParams()
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const divRef = useRef<HTMLDivElement>(null)
  const entry = useIntersectionObserver(divRef, {})
  const isVisible = !!entry?.isIntersecting
  const dictStats = useDictStats(dictionary.id, isVisible)
  const { chapterCount } = dictionary
  const isSelected = currentDictID === dictionary.id
  const isLocal = isLocalWordBook(dictionary.url)
  const highlighted = isSelected
  const open = params.get('book') === dictionary.id
  const progress = useMemo(
    () => (dictStats ? Math.ceil((dictStats.exercisedChapterCount / chapterCount) * 100) : 0),
    [dictStats, chapterCount],
  )

  const openLocalBook = () => {
    const next = new URLSearchParams(params)
    next.set('show', 'my-books')
    next.set('book', dictionary.id)
    setParams(next)
  }

  const handleDelete = async () => {
    if (deleting) return
    setDeleting(true)
    setDeleteError('')
    try {
      await deleteLocalWordBook(dictionary.id)
      if (isSelected) {
        setCurrentDictID('cet4')
        setCurrentChapter(0)
        setReviewModeInfo((old) => ({ ...old, isReviewMode: false, reviewRecord: undefined }))
      }
      if (open) {
        const next = new URLSearchParams(params)
        next.delete('book')
        setParams(next, { replace: true })
      }
      onDeselect()
      setDeleteDialogOpen(false)
    } catch {
      setDeleteError('删除失败，请重试。')
    } finally {
      setDeleting(false)
    }
  }

  const card = (
    <div
      ref={divRef}
      className={`group relative flex h-36 w-full cursor-pointer items-center justify-center overflow-hidden rounded-lg p-4 text-left shadow-lg focus:outline-none ${
        highlighted ? 'bg-indigo-400' : 'bg-zinc-50 hover:bg-white dark:bg-gray-800 dark:hover:bg-gray-700'
      } ${isLocal && isPicked ? 'ring-4 ring-indigo-300 dark:ring-indigo-600' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={isLocal ? `选择词书 ${dictionary.name}` : undefined}
      aria-pressed={isLocal ? isPicked : undefined}
      onClick={isLocal ? openLocalBook : undefined}
      onMouseEnter={isLocal ? onSelect : undefined}
      onMouseLeave={isLocal ? onDeselect : undefined}
      onFocus={isLocal ? onSelect : undefined}
      onBlur={
        isLocal
          ? (event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onDeselect()
            }
          : undefined
      }
      onKeyDown={
        isLocal
          ? (event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return
              if (event.target !== event.currentTarget) return
              event.preventDefault()
              event.stopPropagation()
            }
          : undefined
      }
    >
      <div className="relative ml-1 mt-2 flex h-full w-full flex-col items-start justify-start">
        <h1
          className={`mb-1.5 text-xl font-normal ${
            highlighted ? 'text-white' : 'text-gray-800 group-hover:text-indigo-400 dark:text-gray-200'
          }`}
        >
          {dictionary.name}
        </h1>
        <TooltipProvider>
          <Tooltip delayDuration={400}>
            <TooltipTrigger asChild>
              <p className={`mb-1 max-w-full truncate ${highlighted ? 'text-white' : 'text-gray-600 dark:text-gray-200'} whitespace-nowrap`}>
                {dictionary.description}
              </p>
            </TooltipTrigger>
            <TooltipContent>
              <p>{`${dictionary.description}`}</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <p className={`mb-0.5 font-bold ${highlighted ? 'text-white' : 'text-gray-600 dark:text-gray-200'}`}>{dictionary.length} 词</p>
        <div className="flex w-full items-center pt-2">
          {progress > 0 && (
            <Progress.Root
              value={progress}
              max={100}
              className={`mr-4 h-2 w-full rounded-full border bg-white ${highlighted ? 'border-indigo-600' : 'border-indigo-400'}`}
            >
              <Progress.Indicator
                className={`h-full rounded-full pl-0 ${highlighted ? 'bg-indigo-600' : 'bg-indigo-400'}`}
                style={{ width: `calc(${progress}% )` }}
              />
            </Progress.Root>
          )}
          <img src={bookCover} className={`absolute right-3 top-3 w-16 ${highlighted ? 'opacity-50' : 'opacity-20'}`} />
        </div>
        {isLocal && isPicked && (
          <>
            <div className="absolute right-2 top-2 flex gap-2">
              <button
                type="button"
                className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow hover:bg-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
                onClick={(event) => {
                  event.stopPropagation()
                  openLocalBook()
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.stopPropagation()
                }}
              >
                进入
              </button>
              <Link
                to={`/import-words?book=${encodeURIComponent(dictionary.id)}`}
                className="rounded-md border border-indigo-300 bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 shadow hover:border-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-indigo-700 dark:bg-gray-800 dark:text-indigo-300"
                onClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.stopPropagation()
                }}
              >
                追加单词
              </Link>
            </div>
            <button
              type="button"
              className="absolute -bottom-1 right-2 flex items-center gap-1 rounded-md border border-red-200 bg-white px-1.5 py-1.5 text-[10px] font-medium leading-none text-red-600 shadow-sm hover:border-red-400 hover:bg-red-50 hover:text-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 dark:border-red-900 dark:bg-gray-800 dark:text-red-400 dark:hover:bg-red-950"
              onClick={(event) => {
                event.stopPropagation()
                setDeleteError('')
                setDeleteDialogOpen(true)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.stopPropagation()
              }}
            >
              <AlertTriangle className="h-2.5 w-2.5" aria-hidden />
              删除此词书
            </button>
          </>
        )}
      </div>
    </div>
  )

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          const next = new URLSearchParams(params)
          if (nextOpen) next.set('book', dictionary.id)
          else next.delete('book')
          setParams(next, { replace: true })
        }}
      >
        {isLocal ? card : <DialogTrigger asChild>{card}</DialogTrigger>}
        <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[60rem] max-w-[calc(100vw-1.5rem)] overflow-y-auto !rounded-[20px]">
          <DictDetail dictionary={dictionary} />
        </DialogContent>
      </Dialog>
      <Dialog
        open={deleteDialogOpen}
        onOpenChange={(nextOpen) => {
          if (!deleting) setDeleteDialogOpen(nextOpen)
        }}
      >
        <DialogContent
          className="max-w-md"
          onEscapeKeyDown={(event) => {
            if (deleting) event.preventDefault()
          }}
          onPointerDownOutside={(event) => {
            if (deleting) event.preventDefault()
          }}
        >
          <DialogHeader>
            <DialogTitle>删除“{dictionary.name}”？</DialogTitle>
            <DialogDescription className="leading-6">
              删除后，这本词书及其中的全部词单和单词都会被移除，该词书产生的所有背诵记录（包括章节记录、单词记录、错题、复习记录和单词计划进度）也会一并永久删除。此操作无法撤销，其他词书的数据不受影响。
            </DialogDescription>
          </DialogHeader>
          {deleteError && <p role="alert" className="text-sm text-red-600">{deleteError}</p>}
          <DialogFooter>
            <button
              type="button"
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              disabled={deleting}
              onClick={() => setDeleteDialogOpen(false)}
            >
              取消
            </button>
            <button
              type="button"
              className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 disabled:opacity-50"
              disabled={deleting}
              onClick={handleDelete}
            >
              {deleting ? '正在删除…' : '确认删除'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
