import CsvAppendWords, { CsvAppendLayout } from './CsvAppendWords'
import CsvImportGuide from './CsvImportGuide'
import WorkBuddyInbox from './WorkBuddyInbox'
import type { DraftRow, DraftSet } from './drafts'
import { invalidWord } from './drafts'
import type { DraftWord } from './vocabulary'
import { compileWordBook, isValidWordName, readPastedVocabulary, readVocabularyCsv } from './vocabulary'
import type { IncomingWordSet } from './workBuddyRelay'
import { acknowledgeWorkBuddyDrafts } from './workBuddyRelay'
import Footer from '@/components/Footer'
import { dictionaryMapAtom } from '@/store'
import {
  appendLocalWordSets,
  isLocalWordBook,
  listLocalWordBooks,
  maxLocalWordBookNameLength,
  saveLocalWordBook,
} from '@/utils/localWordBooks'
import { useAtomValue } from 'jotai'
import { ArrowLeft, BookOpen, FileSpreadsheet, Plus, Trash2 } from 'lucide-react'
import type { ChangeEvent, FormEvent } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useSWRConfig } from 'swr'

const manualSetId = 'manual'

const button =
  'rounded-lg px-4 py-2.5 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-50'
const primary = `${button} bg-indigo-600 text-white hover:bg-indigo-700`
const secondary = `${button} border border-slate-300 bg-white text-slate-700 hover:border-indigo-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200`
const field =
  'w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900'
const panel = 'rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'

function ImportFlow({ reviewing, legacyWorkBuddy }: { reviewing: boolean; legacyWorkBuddy: boolean }) {
  const preparation = legacyWorkBuddy
    ? [
        { title: '授权 WorkBuddy', detail: '首次使用' },
        { title: '安装 Skill', detail: '只需一次' },
        { title: '上传并解析', detail: '在 Agent 上传图片或文件' },
      ]
    : [{ title: '导入词单', detail: '选择 CSV 或粘贴词单' }]
  const activeStep = preparation.length + (reviewing ? 1 : 0)
  const steps = [...preparation, { title: '核对词条', detail: '回到本页检查' }, { title: '确认保存', detail: '创建一本新词书' }]

  return (
    <ol aria-label="单词导入流程" className={`mb-5 grid gap-2 ${legacyWorkBuddy ? 'sm:grid-cols-5' : 'sm:grid-cols-3'}`}>
      {steps.map((step, index) => {
        const number = index + 1
        const active = number === activeStep
        return (
          <li
            key={step.title}
            aria-current={active ? 'step' : undefined}
            className={`relative rounded-xl border px-3 py-3 ${
              active
                ? 'border-indigo-500 bg-indigo-100 text-indigo-950 dark:bg-indigo-950 dark:text-indigo-100'
                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  active ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                }`}
              >
                {number}
              </span>
              <span className="text-sm font-semibold">{step.title}</span>
            </div>
            <p className="mt-1.5 truncate text-xs text-slate-500 dark:text-slate-400" title={step.detail}>
              {step.detail}
            </p>
          </li>
        )
      })}
    </ol>
  )
}

export default function ImportWordsPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const targetBookId = params.get('book')
  const targetBook = useAtomValue(dictionaryMapAtom)[targetBookId ?? '']
  const existingBook = targetBook && isLocalWordBook(targetBook.url) ? targetBook : undefined
  const backUrl = existingBook ? `/gallery?show=my-books&book=${encodeURIComponent(existingBook.id)}` : '/gallery'
  const appendUrl = targetBookId ? `/import-words?book=${encodeURIComponent(targetBookId)}` : '/import-words'
  const guideUrl = `${appendUrl}${targetBookId ? '&' : '?'}csv-guide`
  const legacyWorkBuddy = params.get('source') === 'workbuddy'
  const { mutate } = useSWRConfig()
  const [selectedSource, setSource] = useState<'paste' | 'csv' | 'workbuddy'>(legacyWorkBuddy ? 'workbuddy' : 'csv')
  const source = !legacyWorkBuddy && selectedSource === 'workbuddy' ? 'csv' : selectedSource
  const creatingFromPaste = source === 'paste' && !targetBookId
  const [pastedText, setPastedText] = useState('')
  const [drafts, setDrafts] = useState<DraftSet[]>([{ id: manualSetId, name: '', rows: [] }])
  const [activeSetId, setActiveSetId] = useState(manualSetId)
  const [bookName, setBookName] = useState('')
  const [heldDrafts, setHeldDrafts] = useState<IncomingWordSet[]>([])
  const [isSaving, setIsSaving] = useState(false)
  const [isReadingText, setIsReadingText] = useState(false)
  const [message, setMessage] = useState('')
  const [bookNameError, setBookNameError] = useState(false)
  const bookNameInput = useRef<HTMLInputElement>(null)
  const csvPicker = useRef<HTMLInputElement>(null)
  const received = useRef(new Set<string>())

  useEffect(() => {
    if (!legacyWorkBuddy) return
    const showWorkBuddy = () => setSource('workbuddy')
    window.addEventListener('workbuddy-authorization', showWorkBuddy)
    return () => window.removeEventListener('workbuddy-authorization', showWorkBuddy)
  }, [legacyWorkBuddy])

  const compiled = useMemo(
    () =>
      drafts.map((draft) => {
        const words = compileWordBook(draft.rows, { preserveDuplicates: Boolean(existingBook) })
        const validCount = draft.rows.filter((row) => row.name.trim() && isValidWordName(row.name)).length
        const invalid = draft.rows.some(invalidWord)
        return { ...draft, words, duplicateCount: validCount - words.length, invalid }
      }),
    [drafts, existingBook],
  )
  const activeDraft = compiled.find((draft) => draft.id === activeSetId) ?? compiled[0]
  const visibleDrafts = compiled.filter((draft) => draft.id === activeSetId || draft.id !== manualSetId || draft.rows.length > 0)
  const { rows } = activeDraft
  const saveableDrafts = compiled.filter((draft) => draft.words.length > 0)
  const invalidRows = compiled.some((draft) => draft.invalid)
  const busy = isSaving || isReadingText
  const readyToSave = !busy && saveableDrafts.length > 0 && !invalidRows
  const hasNames = saveableDrafts.every((draft) => draft.id === manualSetId || Boolean(draft.name.trim()))
  const canSave = readyToSave && hasNames && Boolean(targetBookId ? existingBook : bookName.trim())
  const showBookNameError = creatingFromPaste && bookNameError && !bookName.trim()

  const processIncoming = useCallback((fresh: IncomingWordSet[]) => {
    void listLocalWordBooks()
      .then((books) => {
        const saved = new Set(books.flatMap((book) => book.wordSets?.map((set) => set.id) ?? []))
        const acknowledged = fresh.filter(({ id }) => saved.has(id))
        if (acknowledged.length) void acknowledgeWorkBuddyDrafts(acknowledged).catch(() => undefined)
        const additions = fresh
          .filter(({ id }) => !saved.has(id))
          .map(
            ({ id, connectionId, name, words }): DraftSet => ({
              id,
              receipt: { id, connectionId },
              name,
              rows: words.map(({ word, translation, note }) => ({ id: crypto.randomUUID(), name: word, translation, note })),
            }),
          )
        if (additions.length) {
          setDrafts((previous) => [...previous, ...additions])
          setActiveSetId((previous) => (previous === manualSetId ? additions[0].id : previous))
          setBookName((previous) => (previous.trim() ? previous : additions[0].name))
        }
      })
      .catch(() => {
        fresh.forEach(({ id }) => received.current.delete(id))
        setMessage('无法读取本地词书，请重新打开导入页。')
      })
  }, [])

  const receiveWorkBuddy = useCallback(
    (incoming: IncomingWordSet[], initial: boolean) => {
      const fresh = incoming.filter(({ id }) => !received.current.has(id))
      if (!fresh.length) return
      fresh.forEach(({ id }) => received.current.add(id))
      if (initial) {
        // 打开页面时发现的旧词单先不填入表单，由用户选择继续核对或丢弃。
        setHeldDrafts((previous) => [...previous.filter((draft) => !fresh.some((item) => item.id === draft.id)), ...fresh])
        return
      }
      processIncoming(fresh)
    },
    [processIncoming],
  )

  function resumeHeldDrafts() {
    const pending = heldDrafts
    setHeldDrafts([])
    processIncoming(pending)
  }

  async function discardHeldDrafts() {
    setMessage('')
    setIsSaving(true)
    try {
      await acknowledgeWorkBuddyDrafts(heldDrafts.map(({ id, connectionId }) => ({ id, connectionId })))
      setHeldDrafts([])
    } catch {
      setMessage('暂时无法丢弃这些词单，请重试。')
    } finally {
      setIsSaving(false)
    }
  }

  function appendWords(draftId: string, values: DraftWord[]) {
    const additions = values.map((word) => ({ ...word, id: crypto.randomUUID() }))
    setDrafts((previous) => previous.map((draft) => (draft.id === draftId ? { ...draft, rows: [...draft.rows, ...additions] } : draft)))
  }

  function editRows(update: (entries: DraftRow[]) => DraftRow[]) {
    setDrafts((previous) => previous.map((draft) => (draft.id === activeSetId ? { ...draft, rows: update(draft.rows) } : draft)))
  }

  async function loadCsv(files: File[]) {
    if (!files.length || busy) return
    setMessage('')
    setIsReadingText(true)
    try {
      const results = await Promise.allSettled(
        files.map((file) => {
          if (targetBookId && !/\.csv$/i.test(file.name) && file.type !== 'text/csv') return Promise.reject()
          return readVocabularyCsv(file)
        }),
      )
      const additions: DraftSet[] = []
      const skipped: string[] = []
      results.forEach((result, index) => {
        const fileName = files[index].name
        if (result.status === 'rejected' || !result.value.length) {
          skipped.push(fileName)
          return
        }
        const name = fileName
          .replace(/\.csv$/i, '')
          .trim()
          .slice(0, maxLocalWordBookNameLength)
          .trimEnd()
        additions.push({
          id: crypto.randomUUID(),
          name: name || '导入词单',
          rows: result.value.map((word) => ({ ...word, id: crypto.randomUUID(), source: fileName })),
        })
      })
      if (additions.length) {
        setDrafts((previous) => [...previous, ...additions])
        setActiveSetId(additions[0].id)
        setBookName((previous) => (previous.trim() ? previous : additions[0].name))
      }
      if (skipped.length) setMessage(`以下 CSV 无法读取或没有词条：${skipped.join('、')}`)
    } finally {
      setIsReadingText(false)
    }
  }

  async function loadPastedText() {
    if (!pastedText.trim() || busy) return
    setMessage('')
    setIsReadingText(true)
    try {
      const values = (await readPastedVocabulary(pastedText)).filter((word) => word.name || word.translation)
      if (!values.length) {
        setMessage('没有找到词条。试试每行粘贴一个英文词或短语。')
        return
      }
      const id = crypto.randomUUID()
      const rows = values.map((word) => ({ ...word, id: crypto.randomUUID() }))
      setDrafts((previous) => [...previous, { id, name: '粘贴词单', rows }])
      setActiveSetId(id)
      setPastedText('')
    } catch (error) {
      console.error(error)
      setMessage('无法读取这段文字。试试每行一个单词，或粘贴带表头的 CSV。')
    } finally {
      setIsReadingText(false)
    }
  }

  function editRow(id: string, column: 'name' | 'translation', value: string) {
    editRows((previous) => previous.map((row) => (row.id === id ? { ...row, [column]: value } : row)))
  }

  function removeRow(id: string) {
    editRows((previous) => previous.filter((row) => row.id !== id))
  }

  function renameDraft(name: string) {
    setDrafts((previous) => previous.map((draft) => (draft.id === activeDraft.id ? { ...draft, name } : draft)))
  }

  async function removeDraft() {
    if (activeDraft.receipt) {
      setIsSaving(true)
      try {
        await acknowledgeWorkBuddyDrafts([activeDraft.receipt])
      } catch {
        setMessage('暂时无法移除这份 WorkBuddy 词单，请重试。')
        return
      } finally {
        setIsSaving(false)
      }
    }
    setDrafts((previous) => previous.filter((draft) => draft.id !== activeDraft.id))
    setActiveSetId(visibleDrafts.find((draft) => draft.id !== activeDraft.id)?.id ?? manualSetId)
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (creatingFromPaste) {
      if (!bookName.trim()) {
        setBookNameError(true)
        bookNameInput.current?.focus()
        return
      }
      if (!busy && !invalidRows && !saveableDrafts.length) {
        setMessage('请先预览词单或添加词条，再保存。')
        return
      }
    }
    if (!canSave) return
    setIsSaving(true)
    setMessage('')
    try {
      const destinationName = existingBook?.name ?? bookName.trim()
      const wordSets = saveableDrafts.map((draft) => ({
        name: draft.name.trim() || destinationName,
        words: draft.words,
        inboxId: draft.receipt?.id,
      }))
      let bookId: string
      if (existingBook) {
        bookId = existingBook.id
        const allWords = await appendLocalWordSets(bookId, wordSets)
        void mutate(existingBook.url, allWords, { revalidate: false })
      } else {
        bookId = (await saveLocalWordBook(destinationName, wordSets)).id
      }
      const receipts = saveableDrafts.flatMap(({ receipt }) => (receipt ? [receipt] : []))
      if (receipts.length) void acknowledgeWorkBuddyDrafts(receipts).catch(() => undefined)
      navigate(`/gallery?show=my-books&book=${encodeURIComponent(bookId)}`, { replace: true })
    } catch (error) {
      console.error(error)
      setMessage('词书保存失败。请检查浏览器是否允许在本地保存数据，再重试。')
      setIsSaving(false)
    }
  }

  if (params.has('csv-guide')) return <CsvImportGuide returnTo={appendUrl} returnLabel={targetBookId ? '返回追加单词' : '返回新建词书'} />

  if (existingBook) {
    const validationMessage = invalidRows
      ? '请打开待修正的词单，修改标红的英文或删除这些行。'
      : readyToSave && !canSave
      ? '请填写词单名称后保存。'
      : ''
    return (
      <CsvAppendWords
        book={existingBook}
        bookUrl={backUrl}
        guideUrl={guideUrl}
        drafts={visibleDrafts.filter(({ id }) => id !== manualSetId)}
        activeDraft={activeDraft}
        total={saveableDrafts.reduce((total, draft) => total + draft.words.length, 0)}
        busy={busy}
        isSaving={isSaving}
        canSave={canSave}
        message={message || validationMessage}
        onFiles={loadCsv}
        onSelectDraft={setActiveSetId}
        onRenameDraft={renameDraft}
        onRemoveDraft={removeDraft}
        onEditRow={editRow}
        onRemoveRow={removeRow}
        onSave={handleSave}
      />
    )
  }

  if (targetBookId) {
    return (
      <CsvAppendLayout>
        <p role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">
          找不到要追加的词书，请从「我的词库」重新打开。
        </p>
      </CsvAppendLayout>
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-indigo-50/40 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-10 pt-7 sm:px-8 sm:pt-9">
        <header className="mb-7">
          <Link
            to={backUrl}
            className="inline-flex items-center gap-2 rounded-md text-sm font-medium text-indigo-700 hover:underline dark:text-indigo-300"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            返回词库
          </Link>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">新建词书</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">填写词书名称，解析并核对单词后创建一本新词书。</p>
        </header>

        <ImportFlow reviewing={saveableDrafts.length > 0} legacyWorkBuddy={legacyWorkBuddy} />

        {heldDrafts.length > 0 && (
          <div
            role="status"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-800 dark:bg-amber-950/40"
          >
            <p className="text-sm leading-relaxed text-amber-900 dark:text-amber-200">
              检测到 {heldDrafts.length} 份上次没有保存的词单（
              {heldDrafts.map((draft) => draft.name || '未命名词单').join('、')}
              ）。要先核对它们吗？
            </p>
            <div className="flex shrink-0 gap-2">
              <button type="button" className={secondary} disabled={isSaving} onClick={discardHeldDrafts}>
                丢弃
              </button>
              <button type="button" className={primary} disabled={isSaving} onClick={resumeHeldDrafts}>
                继续核对
              </button>
            </div>
          </div>
        )}

        <div className="grid items-start gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <section className={`${panel} p-4 sm:p-5`} aria-labelledby="import-source">
            <h2 id="import-source" className="text-lg font-semibold">
              导入方式
            </h2>
            <div className={`my-4 grid rounded-lg bg-slate-100 p-1 dark:bg-slate-800 ${legacyWorkBuddy ? 'grid-cols-3' : 'grid-cols-2'}`}>
              {(
                [
                  { id: 'workbuddy', label: 'WorkBuddy' },
                  { id: 'paste', label: '粘贴词单' },
                  { id: 'csv', label: 'CSV' },
                ] as const
              )
                .filter((tab) => legacyWorkBuddy || tab.id !== 'workbuddy')
                .map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={source === tab.id}
                    disabled={busy}
                    onClick={() => setSource(tab.id)}
                    className={`rounded-md px-1.5 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 ${
                      source === tab.id
                        ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-700 dark:text-indigo-200'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
            </div>

            {source === 'paste' ? (
              <>
                <label htmlFor="pasted-vocabulary" className="block text-sm font-medium">
                  词单内容
                </label>
                <textarea
                  id="pasted-vocabulary"
                  aria-describedby="paste-hint"
                  rows={7}
                  className={`${field} mt-1.5 resize-y`}
                  value={pastedText}
                  onChange={(event) => setPastedText(event.target.value)}
                  placeholder={'apple\ntake care of — 照顾'}
                  disabled={busy}
                />
                <p id="paste-hint" className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  每行一个词或短语。可以带中文释义、词性，也可以直接粘贴表格或 CSV 内容。已有中文也能先贴，保存前需要核对英文。
                </p>
                <button type="button" disabled={busy || !pastedText.trim()} className={`${primary} mt-3 w-full`} onClick={loadPastedText}>
                  {isReadingText ? '正在读取…' : '预览词单'}
                </button>
              </>
            ) : source === 'workbuddy' ? (
              <WorkBuddyInbox onDrafts={receiveWorkBuddy} />
            ) : (
              <>
                <input
                  ref={csvPicker}
                  type="file"
                  accept=".csv,text/csv"
                  multiple
                  hidden
                  aria-label="单词表 CSV"
                  onChange={(event: ChangeEvent<HTMLInputElement>) => {
                    const files = Array.from(event.target.files ?? [])
                    event.target.value = ''
                    void loadCsv(files)
                  }}
                />
                <button
                  type="button"
                  disabled={busy}
                  className={`${secondary} flex w-full items-center justify-center gap-2`}
                  onClick={() => csvPicker.current?.click()}
                >
                  <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                  {isReadingText ? '正在读取…' : '选择 CSV'}
                </button>
                <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  可以一次选择多个 CSV。第一列填英文，第二列填释义。
                </p>
                <Link
                  to={guideUrl}
                  className="mt-3 inline-block text-sm font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
                >
                  怎么生成 CSV？
                </Link>
              </>
            )}
          </section>

          <form className={`${panel} overflow-hidden`} onSubmit={handleSave} noValidate={creatingFromPaste} aria-labelledby="import-review">
            <div className="border-b border-slate-200 px-4 pb-4 pt-5 dark:border-slate-700 sm:px-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 id="import-review" className="text-lg font-semibold">
                  核对词条
                </h2>
                <div role="status" className="text-right text-sm tabular-nums text-slate-600 dark:text-slate-300">
                  <span>{activeDraft.words.length} 条单词记录</span>
                  {activeDraft.duplicateCount > 0 && (
                    <span className="ml-2 text-xs">合并本词单内 {activeDraft.duplicateCount} 条重复词</span>
                  )}
                </div>
              </div>
              <label className="block text-sm font-medium">
                词书名称
                <input
                  ref={bookNameInput}
                  className={`${field} mt-1.5 aria-[invalid=true]:border-rose-500`}
                  aria-invalid={showBookNameError || undefined}
                  aria-describedby={showBookNameError ? 'book-name-error' : undefined}
                  value={bookName}
                  onChange={(event) => {
                    setBookName(event.target.value)
                    if (event.target.value.trim()) setBookNameError(false)
                  }}
                  maxLength={maxLocalWordBookNameLength}
                  placeholder="例如：英语阅读"
                  disabled={isSaving}
                  required
                />
              </label>
              {showBookNameError && (
                <p id="book-name-error" role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">
                  词书名称为空，请填写词书名称再保存。
                </p>
              )}
              {visibleDrafts.length > 1 && (
                <label className="mt-3 block text-sm font-medium">
                  待核对的词单
                  <select
                    className={`${field} mt-1.5`}
                    value={activeDraft.id}
                    disabled={isSaving}
                    onChange={(event) => setActiveSetId(event.target.value)}
                  >
                    {visibleDrafts.map((draft) => (
                      <option key={draft.id} value={draft.id}>
                        {draft.name || '手动录入'}（{draft.invalid ? '有待修正词条' : `${draft.words.length} 词`}）
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {(activeDraft.id !== manualSetId || rows.length > 0) && (
                <div className="mt-3 flex items-end gap-2">
                  <label className="min-w-0 flex-1 text-sm font-medium">
                    词单名称
                    <input
                      className={`${field} mt-1.5`}
                      value={activeDraft.name}
                      onChange={(event) => renameDraft(event.target.value)}
                      maxLength={maxLocalWordBookNameLength}
                      placeholder={bookName || '例如：文章标题'}
                      disabled={isSaving}
                      required={activeDraft.id !== manualSetId && activeDraft.words.length > 0}
                    />
                  </label>
                  {activeDraft.id !== manualSetId && (
                    <button type="button" className={secondary} disabled={isSaving} onClick={removeDraft}>
                      移除这份草稿
                    </button>
                  )}
                </div>
              )}
            </div>

            {rows.length ? (
              <div className="max-h-[48rem] overflow-auto">
                <table className="w-full table-fixed text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-200">
                    <tr>
                      <th scope="col" className="w-[35%] px-3 py-2 sm:px-6">
                        英文
                      </th>
                      <th scope="col" className="px-3 py-2">
                        释义
                      </th>
                      <th scope="col" className="w-12">
                        <span className="sr-only">操作</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {rows.map((row, index) => (
                      <tr key={row.id} title={row.source} className="align-middle">
                        <td className="py-2 pl-3 pr-1 sm:pl-6">
                          <input
                            aria-label={`第 ${index + 1} 行英文`}
                            aria-invalid={invalidWord(row)}
                            className={`${field} font-mono aria-[invalid=true]:border-rose-500`}
                            value={row.name}
                            disabled={isSaving}
                            onChange={(event) => editRow(row.id, 'name', event.target.value)}
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            aria-label={`第 ${index + 1} 行释义`}
                            className={field}
                            value={row.translation}
                            disabled={isSaving}
                            onChange={(event) => editRow(row.id, 'translation', event.target.value)}
                            placeholder="可留空"
                          />
                          {row.note && <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">{row.note}</p>}
                        </td>
                        <td className="text-center">
                          <button
                            type="button"
                            aria-label={`删除第 ${index + 1} 行`}
                            disabled={isSaving}
                            className="rounded p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950"
                            onClick={() => removeRow(row.id)}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="min-h-28 flex items-center gap-2 px-4 text-sm text-slate-600 dark:text-slate-400 sm:px-6">
                <BookOpen className="h-5 w-5 text-indigo-400" aria-hidden="true" />
                收到的词条会出现在这里，也可以手动添加。
              </p>
            )}

            <div className="border-t border-slate-200 px-4 py-4 dark:border-slate-700 sm:px-6">
              {(message || invalidRows) && (
                <p role="alert" className="mb-3 text-sm text-rose-700 dark:text-rose-300">
                  {message || '请打开待修正的词单，修改标红的英文或删除这些行。'}
                </p>
              )}
              {readyToSave && (creatingFromPaste ? !hasNames : !canSave) && (
                <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
                  {creatingFromPaste ? '请填写词单名称后保存。' : '请填写词书和词单名称后保存。'}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  className={`${secondary} flex items-center gap-1.5`}
                  disabled={isSaving}
                  onClick={() => appendWords(activeDraft.id, [{ name: '', translation: '' }])}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  添加一行
                </button>
                <button type="submit" className={primary} disabled={!creatingFromPaste && !canSave}>
                  {isSaving ? '正在保存…' : '创建词书并保存'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </main>
      <Footer />
    </div>
  )
}
