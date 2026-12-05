import type { DraftSet } from './drafts'
import { invalidWord } from './drafts'
import SidebarLayout from '@/components/SidebarLayout'
import type { Dictionary } from '@/typings'
import { maxLocalWordBookNameLength } from '@/utils/localWordBooks'
import { Pencil, X } from 'lucide-react'
import type { FormEvent, ReactNode } from 'react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'

const card = 'min-w-0 rounded-xl border border-[#e9e6f0] bg-white dark:border-slate-700 dark:bg-slate-900'
const muted = 'text-slate-600 dark:text-slate-300'
const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500'
const cellInput =
  'w-full min-w-0 rounded-md border border-transparent bg-transparent px-1.5 py-1.5 text-sm focus:border-indigo-400 focus:bg-white focus:outline-none dark:focus:bg-slate-800'

type CsvAppendWordsProps = {
  book: Dictionary
  bookUrl: string
  guideUrl: string
  drafts: (DraftSet & { invalid: boolean })[]
  activeDraft: DraftSet
  total: number
  busy: boolean
  isSaving: boolean
  canSave: boolean
  message: string
  onFiles: (files: File[]) => void
  onSelectDraft: (id: string) => void
  onRenameDraft: (name: string) => void
  onRemoveDraft: () => void
  onEditRow: (id: string, column: 'name' | 'translation', value: string) => void
  onRemoveRow: (id: string) => void
  onSave: (event: FormEvent<HTMLFormElement>) => void
}

export function CsvAppendLayout({ bookUrl, children }: { bookUrl?: string; children: ReactNode }) {
  return (
    <SidebarLayout className="[&>[data-task-sidebar]]:hidden lg:[&>[data-task-sidebar]]:flex">
      <div className="min-h-screen bg-[#f6f5fa] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <header className="border-b border-[#e9e6f0] bg-white/75 dark:border-slate-700 dark:bg-slate-900">
          <nav
            aria-label="当前位置"
            className={`mx-auto flex min-h-[3.5rem] max-w-[90rem] flex-wrap items-center gap-2 px-4 text-sm sm:px-8 lg:min-h-[4rem] lg:px-12 ${muted}`}
          >
            <Link className={`${focus} hover:underline`} to="/gallery">
              词库
            </Link>
            <span aria-hidden="true">›</span>
            <Link className={`${focus} hover:underline`} to={bookUrl ?? '/gallery?show=my-books'}>
              我的词库
            </Link>
            <span aria-hidden="true">›</span>
            <span aria-current="page" className="font-semibold text-slate-900 dark:text-slate-100">
              追加单词
            </span>
          </nav>
        </header>
        <main className="mx-auto max-w-[90rem] px-4 pb-12 pt-7 sm:px-8 lg:px-12 lg:pt-9">
          <h1 className="mb-2 text-3xl font-bold tracking-tight sm:text-[2.625rem] sm:leading-tight">追加单词</h1>
          {children}
        </main>
      </div>
    </SidebarLayout>
  )
}

export default function CsvAppendWords({
  book,
  bookUrl,
  guideUrl,
  drafts,
  activeDraft,
  total,
  busy,
  isSaving,
  canSave,
  message,
  onFiles,
  onSelectDraft,
  onRenameDraft,
  onRemoveDraft,
  onEditRow,
  onRemoveRow,
  onSave,
}: CsvAppendWordsProps) {
  const picker = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [renamingId, setRenamingId] = useState('')
  const hasDrafts = drafts.length > 0

  return (
    <CsvAppendLayout bookUrl={bookUrl}>
      <p className={`mb-5 text-sm ${muted}`}>选择 Agent 生成的 CSV，核对后加到这本词书。</p>
      <section className={`${card} mb-4 flex min-h-[4.25rem] items-center gap-3 px-4 py-2.5`} aria-label="目标词书">
        <span
          aria-hidden="true"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#eee9fa] font-serif text-xl font-bold text-[#5944ae] dark:bg-indigo-950 dark:text-indigo-200"
        >
          Aa
        </span>
        <div className="min-w-0">
          <p className={`text-xs ${muted}`}>追加到</p>
          <p className="break-words font-bold">{book.name}</p>
        </div>
        <span className={`ml-auto shrink-0 text-xs ${muted}`}>已有 {book.length} 条</span>
      </section>
      <div className="grid items-start gap-4 md:grid-cols-[minmax(12rem,15rem)_minmax(0,1fr)] xl:grid-cols-[minmax(15rem,18.25rem)_minmax(0,1fr)]">
        <section className={`${card} p-4`} aria-labelledby="csv-source">
          <h2 id="csv-source" className="mb-3 text-lg font-bold tracking-tight">
            选择词单
          </h2>
          <div
            className={`rounded-lg border border-dashed px-2.5 py-4 text-center dark:bg-slate-950 ${
              dragging ? 'border-[#5944ae] bg-[#eee9fa]' : 'border-[#c6bbeb] bg-[#f9f7fe] dark:border-indigo-700'
            }`}
            onDragOver={(event) => {
              if (!event.dataTransfer.types.includes('Files')) return
              event.preventDefault()
              event.dataTransfer.dropEffect = busy ? 'none' : 'copy'
              setDragging(!busy)
            }}
            onDragLeave={(event) => {
              if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false)
            }}
            onDrop={(event) => {
              event.preventDefault()
              setDragging(false)
              onFiles(Array.from(event.dataTransfer.files))
            }}
          >
            <div className="relative mx-auto mb-2 hidden h-14 w-16 md:block" aria-hidden="true">
              <span className="absolute left-3 top-1 h-11 w-9 -rotate-12 rounded border border-[#b3a4e1] bg-[#dfd6f7]" />
              <span className="absolute left-5 top-2 grid h-11 w-9 rotate-6 place-items-center rounded border border-[#b3a4e1] bg-white">
                <span className="rounded bg-[#5944ae] px-1 font-mono text-xs font-bold text-white">CSV</span>
              </span>
            </div>
            <p className="mb-2.5 text-sm font-semibold">把 CSV 文件拖到这里</p>
            <input
              ref={picker}
              type="file"
              accept=".csv,text/csv"
              aria-label="单词表 CSV"
              multiple
              hidden
              onChange={(event) => {
                const files = Array.from(event.target.files ?? [])
                event.target.value = ''
                onFiles(files)
              }}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => picker.current?.click()}
              className={`${focus} rounded-lg border border-[#d7ccf2] bg-white px-3 py-2 text-sm font-bold text-[#5944ae] hover:bg-[#eee9fa] disabled:opacity-50 dark:border-indigo-700 dark:bg-slate-900 dark:text-indigo-200`}
            >
              {busy && !isSaving ? '正在读取…' : '选择 CSV 文件'}
            </button>
            <p className={`mt-2.5 text-xs ${muted}`}>可同时选择多个文件</p>
          </div>
          <Link
            className={`${focus} mt-3 inline-block rounded px-0.5 py-1 text-base font-extrabold text-[#b42330] underline-offset-4 hover:underline dark:text-rose-300`}
            to={guideUrl}
          >
            怎么生成 CSV？
          </Link>
        </section>

        <form className={`${card} overflow-hidden`} aria-labelledby="csv-review" onSubmit={onSave}>
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <h2 id="csv-review" className="text-lg font-bold tracking-tight">
              核对词单
            </h2>
            {hasDrafts && <p className={`text-xs ${muted}`}>点词条可直接修改</p>}
          </div>
          {hasDrafts && (
            <div className="px-4 pb-3">
              <div className="flex items-start gap-2">
                <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto p-0.5" role="group" aria-label="已选文件">
                  {drafts.map((draft) => (
                    <button
                      type="button"
                      key={draft.id}
                      disabled={busy}
                      aria-pressed={draft.id === activeDraft.id}
                      onClick={() => {
                        onSelectDraft(draft.id)
                        setRenamingId('')
                      }}
                      className="flex max-w-full shrink-0 items-center gap-2 rounded-md border border-[#e9e6f0] bg-[#f9f7fe] px-2 py-1.5 text-xs font-semibold text-[#5944ae] focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 aria-pressed:border-[#dfd5f4] aria-pressed:bg-[#eee9fa] dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-200 dark:aria-pressed:bg-indigo-950"
                    >
                      <span className="rounded bg-white px-1 font-mono text-[0.65rem] dark:bg-slate-900" aria-hidden="true">
                        CSV
                      </span>
                      <span className="truncate">
                        {draft.name || '未命名词单'}.csv{draft.invalid ? '（待修正）' : ''}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className={`${focus} rounded p-2 ${muted} hover:bg-slate-100 dark:hover:bg-slate-800`}
                  aria-label="编辑词单名称"
                  title="编辑词单名称"
                  aria-expanded={renamingId === activeDraft.id}
                  disabled={busy}
                  onClick={() => setRenamingId(renamingId === activeDraft.id ? '' : activeDraft.id)}
                >
                  <Pencil size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={`${focus} rounded p-2 ${muted} hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950`}
                  aria-label="移除这份草稿"
                  title="移除这份草稿"
                  disabled={busy}
                  onClick={onRemoveDraft}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              {renamingId === activeDraft.id && (
                <label className="mt-2 flex items-center gap-2 text-sm">
                  <span className="shrink-0">词单名称</span>
                  <input
                    className={`${cellInput} rounded border-slate-300 dark:border-slate-600`}
                    maxLength={maxLocalWordBookNameLength}
                    value={activeDraft.name}
                    disabled={busy}
                    onChange={(event) => onRenameDraft(event.target.value)}
                  />
                </label>
              )}
            </div>
          )}
          {activeDraft.rows.length ? (
            <div className="max-h-[48rem] overflow-auto border-t border-[#e9e6f0] dark:border-slate-700">
              <table className="w-full table-fixed border-separate border-spacing-0 text-left text-sm" aria-label="词单预览">
                <thead className={`sticky top-0 bg-[#f9f8fc] text-xs dark:bg-slate-800 ${muted}`}>
                  <tr>
                    <th scope="col" className="w-8 py-2 pl-2.5 sm:w-11 sm:pl-4">
                      #
                    </th>
                    <th scope="col" className="w-[39%] py-2 pl-1.5">
                      英文
                    </th>
                    <th scope="col" className="py-2 pl-1.5">
                      中文释义
                    </th>
                    <th scope="col" className="w-9 sm:w-11">
                      <span className="sr-only">操作</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {activeDraft.rows.map((row, index) => (
                    <tr
                      key={row.id}
                      className="hover:bg-[#fcfbfe] dark:hover:bg-slate-800/40 [&>td]:border-t [&>td]:border-[#e9e6f0] dark:[&>td]:border-slate-700"
                    >
                      <td className={`py-1 pl-2.5 font-mono text-xs sm:pl-4 ${muted}`}>{index + 1}</td>
                      <td className="py-1">
                        <input
                          aria-label={`第 ${index + 1} 行英文`}
                          aria-invalid={invalidWord(row)}
                          className={`${cellInput} font-mono font-semibold aria-[invalid=true]:border-rose-500`}
                          value={row.name}
                          disabled={isSaving}
                          onChange={(event) => onEditRow(row.id, 'name', event.target.value)}
                        />
                      </td>
                      <td className="py-1">
                        <input
                          aria-label={`第 ${index + 1} 行中文释义`}
                          className={cellInput}
                          value={row.translation}
                          disabled={isSaving}
                          onChange={(event) => onEditRow(row.id, 'translation', event.target.value)}
                        />
                      </td>
                      <td className="text-center">
                        <button
                          type="button"
                          className={`${focus} rounded p-1.5 ${muted} hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950`}
                          aria-label={`删除第 ${index + 1} 行`}
                          disabled={isSaving}
                          onClick={() => onRemoveRow(row.id)}
                        >
                          <X size={15} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={`border-t border-[#e9e6f0] px-4 py-12 text-center text-sm dark:border-slate-700 ${muted}`}>
              {hasDrafts ? '这份词单已清空。' : '选择 CSV 后，在这里核对英文和中文释义。'}
            </p>
          )}
          <div className="border-t border-[#e9e6f0] bg-[#fcfbfe] px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
            {message && (
              <p role="alert" className="mb-2 break-words text-sm text-rose-700 dark:text-rose-300">
                {message}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className={`text-xs ${muted}`} role="status">
                <strong className="text-slate-900 dark:text-slate-100">{total} 条词</strong> · 重复词按原顺序保留
              </p>
              <button
                type="submit"
                className={`${focus} ml-auto rounded-lg bg-[#5944ae] px-4 py-2 font-bold text-white hover:bg-[#4e3a9c] disabled:cursor-default disabled:opacity-50`}
                disabled={!canSave}
              >
                {isSaving ? '正在保存…' : total ? `确认追加 ${total} 条单词` : '确认追加'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </CsvAppendLayout>
  )
}
