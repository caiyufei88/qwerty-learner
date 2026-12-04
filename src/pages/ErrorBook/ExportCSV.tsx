import type { groupedWordRecords } from './type'
import { dictionaryMapAtom } from '@/store'
import { wordListFetcher } from '@/utils/wordListFetcher'
import { saveAs } from 'file-saver'
import { useAtomValue } from 'jotai'
import { Download } from 'lucide-react'
import type { FC } from 'react'
import { useState } from 'react'
import * as XLSX from 'xlsx'

type ExportCSVProps = {
  renderRecords: groupedWordRecords[]
  favorites?: boolean
}

const formatTimestamp = (date: Date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')

  return `${year}-${month}-${day} ${hours}-${minutes}-${seconds}`
}

const ExportCSV: FC<ExportCSVProps> = ({ renderRecords, favorites = false }) => {
  const [isExporting, setIsExporting] = useState(false)
  const dictionaryMap = useAtomValue(dictionaryMapAtom)

  const handleExport = async () => {
    setIsExporting(true)

    try {
      const dictUrls: string[] = []
      renderRecords.forEach((item) => {
        if (item.favorite) return
        const dictInfo = dictionaryMap[item.dict]
        if (dictInfo?.url && !dictUrls.includes(dictInfo.url)) {
          dictUrls.push(dictInfo.url)
        }
      })

      const dictDataPromises = dictUrls.map(async (url) => {
        try {
          const data = await wordListFetcher(url)
          return { url, data }
        } catch (error) {
          console.error(`Failed to fetch dictionary data from ${url}:`, error)
          return { url, data: [] }
        }
      })

      const dictDataResults = await Promise.all(dictDataPromises)
      const dictDataMap = new Map(dictDataResults.map((result) => [result.url, result.data]))
      const exportData = renderRecords.map((item) => {
        const dictInfo = dictionaryMap[item.dict]
        if (item.favorite) {
          return {
            单词: item.word,
            释义: item.favorite.word.trans.join('；'),
            收藏时间: new Date(item.favorite.addedAt).toLocaleDateString('zh-CN'),
            词典: dictInfo?.name ?? item.favorite.dictName,
          }
        }
        let translation = ''

        if (dictInfo?.url && dictDataMap.has(dictInfo.url)) {
          const wordList = dictDataMap.get(dictInfo.url) || []
          const word = wordList.find((entry) => entry.name === item.word)
          translation = word ? word.trans.join('；') : ''
        }

        return {
          单词: item.word,
          释义: translation,
          错误次数: item.wrongCount,
          词典: dictInfo?.name || item.dict,
        }
      })

      const worksheet = XLSX.utils.json_to_sheet(exportData)
      const csv = XLSX.utils.sheet_to_csv(worksheet)
      const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' })
      saveAs(blob, `${favorites ? 'FavoriteWords' : 'ErrorBook'}_${formatTimestamp(new Date())}.csv`)
    } catch (error) {
      console.error('Export failed:', error)
      window.alert('导出失败，请重试')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <button
      type="button"
      className="flex h-9 items-center gap-2 rounded-lg bg-indigo-50 px-4 text-sm font-medium text-indigo-600 transition-colors hover:bg-indigo-100 focus:outline-none focus:ring-2 focus:ring-indigo-300 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-900/40 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
      onClick={handleExport}
      disabled={isExporting || renderRecords.length === 0}
    >
      <Download className="h-4 w-4" aria-hidden />
      {isExporting ? '导出中...' : '导出 CSV'}
    </button>
  )
}

export default ExportCSV
