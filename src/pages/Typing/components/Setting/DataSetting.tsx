import SettingScroll from './SettingScroll'
import styles from './index.module.css'
import { exportDatabase, importDatabase } from '@/utils/db/data-export'
import * as Progress from '@radix-ui/react-progress'
import type { ChangeEvent } from 'react'
import { useRef, useState } from 'react'

export default function DataSetting() {
  const [operation, setOperation] = useState<'export' | 'import'>()
  const [exportProgress, setExportProgress] = useState(0)
  const [importProgress, setImportProgress] = useState(0)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  async function onClickExport() {
    setOperation('export')
    setExportProgress(0)
    setMessage('')
    setError('')
    try {
      await exportDatabase(setExportProgress)
      setMessage('备份已导出。')
    } catch {
      setError('导出备份失败，请重试。')
    } finally {
      setOperation(undefined)
    }
  }

  async function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setOperation('import')
    setImportProgress(0)
    setMessage('')
    setError('')
    try {
      await importDatabase(file, setImportProgress)
      setMessage('备份已恢复。')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '导入备份失败，请重试。')
    } finally {
      setOperation(undefined)
    }
  }

  return (
    <SettingScroll>
      <div className={styles.tabContent}>
        <div className={styles.section}>
          <span className={styles.sectionLabel}>数据导出</span>
          <span className={styles.sectionDescription}>
            下载一份备份文件，包含练习记录、每日计划和进度、宠物喂养记录，以及「我的词书」里的词书和词单。
          </span>
          <span className="pl-4 text-left text-sm font-bold leading-tight text-red-500">为了您的数据安全，请不要修改导出的数据文件。</span>
          <div className="flex h-3 w-full items-center justify-start px-5">
            <Progress.Root
              className="translate-z-0 relative h-2 w-11/12 transform  overflow-hidden rounded-full bg-gray-200"
              value={exportProgress}
            >
              <Progress.Indicator
                className="cubic-bezier(0.65, 0, 0.35, 1) h-full w-full bg-indigo-400 transition-transform duration-500 ease-out"
                style={{ transform: `translateX(-${100 - exportProgress}%)` }}
              />
            </Progress.Root>
            <span className="ml-4 w-10 text-xs font-normal text-gray-600">{`${exportProgress}%`}</span>
          </div>

          <button
            className="my-btn-primary ml-4 disabled:bg-gray-300"
            type="button"
            onClick={onClickExport}
            disabled={Boolean(operation)}
            title="导出数据"
          >
            导出数据
          </button>
        </div>
        <div className={styles.section}>
          <span className={styles.sectionLabel}>数据导入</span>
          <span className={styles.sectionDescription}>
            导入会<strong className="text-sm font-bold text-red-500">覆盖本浏览器中对应的数据</strong>。旧版备份只恢复练习记录。
          </span>

          <div className="flex h-3 w-full items-center justify-start px-5">
            <Progress.Root
              className="translate-z-0 relative h-2 w-11/12 transform  overflow-hidden rounded-full bg-gray-200"
              value={importProgress}
            >
              <Progress.Indicator
                className="cubic-bezier(0.65, 0, 0.35, 1) h-full w-full bg-indigo-400 transition-transform duration-500 ease-out"
                style={{ transform: `translateX(-${100 - importProgress}%)` }}
              />
            </Progress.Root>
            <span className="ml-4 w-10 text-xs font-normal text-gray-600">{`${importProgress}%`}</span>
          </div>

          <button
            className="my-btn-primary ml-4 disabled:bg-gray-300"
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={Boolean(operation)}
            title="导入数据"
          >
            导入数据
          </button>
          <input ref={inputRef} type="file" accept=".gz,application/gzip" onChange={onFileChange} hidden />
        </div>
        {message && (
          <p role="status" className="px-4 text-sm text-emerald-700 dark:text-emerald-300">
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className="px-4 text-sm text-red-600 dark:text-red-300">
            {error}
          </p>
        )}
      </div>
    </SettingScroll>
  )
}
