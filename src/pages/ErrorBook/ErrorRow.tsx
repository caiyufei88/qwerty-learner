import { LoadingWordUI } from './LoadingWordUI'
import useGetWord from './hooks/useGetWord'
import { currentRowDetailAtom } from './store'
import type { groupedWordRecords } from './type'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { dictionaryMapAtom } from '@/store'
import { recordErrorBookAction } from '@/utils'
import { useAtomValue, useSetAtom } from 'jotai'
import { Trash2 } from 'lucide-react'
import type { FC } from 'react'
import { useCallback } from 'react'

type IErrorRowProps = {
  record: groupedWordRecords
  onDelete: () => void
  isBatchMode: boolean
  isSelected: boolean
  onToggleSelect: () => void
}

const ErrorRow: FC<IErrorRowProps> = ({ record, onDelete, isBatchMode, isSelected, onToggleSelect }) => {
  const setCurrentRowDetail = useSetAtom(currentRowDetailAtom)
  const dictInfo = useAtomValue(dictionaryMapAtom)[record.dict]
  const { favorite } = record
  const { word: dictionaryWord, isLoading, hasError } = useGetWord(record.word, favorite ? undefined : dictInfo)
  const word = favorite?.word ?? dictionaryWord

  const onClick = useCallback(() => {
    if (isBatchMode) {
      onToggleSelect()
      return
    }
    setCurrentRowDetail(record)
    if (!favorite) recordErrorBookAction('detail')
  }, [favorite, isBatchMode, onToggleSelect, record, setCurrentRowDetail])

  return (
    <li
      className={`grid w-full cursor-pointer select-text grid-cols-[2rem_minmax(6rem,2fr)_minmax(0,6fr)_7rem_7rem_3rem] items-center gap-4 px-5 py-3.5 text-sm transition-colors ${
        isSelected ? 'bg-indigo-50/70 dark:bg-indigo-900/20' : 'bg-white hover:bg-gray-50 dark:bg-gray-800 dark:hover:bg-gray-700/60'
      } text-gray-700 dark:text-gray-200`}
      onClick={onClick}
    >
      <span className="flex items-center justify-center">
        {isBatchMode && (
          <input
            type="checkbox"
            className="h-4 w-4 cursor-pointer rounded border-gray-300 text-indigo-500 focus:ring-indigo-400"
            checked={isSelected}
            onChange={onToggleSelect}
            onClick={(event) => event.stopPropagation()}
            aria-label={`选择 ${record.word}`}
          />
        )}
      </span>
      <span className="break-words font-medium text-gray-900 dark:text-white">{record.word}</span>
      <span className="break-words leading-5 text-gray-500 dark:text-gray-300">
        {word ? word.trans.join('；') : <LoadingWordUI isLoading={isLoading} hasError={hasError} />}
      </span>
      <span>
        <span className="min-w-6 inline-flex items-center justify-center rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500 dark:bg-gray-700 dark:text-gray-300">
          {favorite ? new Date(favorite.addedAt).toLocaleDateString('zh-CN') : record.wrongCount}
        </span>
      </span>
      <span className="break-words text-xs text-gray-500 dark:text-gray-400">{dictInfo?.name ?? favorite?.dictName ?? record.dict}</span>
      <span className="flex justify-center">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-400 transition-colors hover:bg-rose-50 hover:text-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-200 dark:hover:bg-rose-900/30"
                onClick={(event) => {
                  event.stopPropagation()
                  onDelete()
                }}
                aria-label={`${favorite ? '取消收藏' : '删除'} ${record.word}`}
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              <p>{favorite ? '取消收藏' : '删除错题'}</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </span>
    </li>
  )
}

export default ErrorRow
