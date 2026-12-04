import CsvImportGuide from './CsvImportGuide'
import type { DraftWord } from './vocabulary'
import { compileWordBook, isValidWordName, readVocabularyCsv } from './vocabulary'
import Footer from '@/components/Footer'
import { dictionaryMapAtom } from '@/store'
import { appendLocalWordSets, isLocalWordBook, maxLocalWordBookNameLength, saveLocalWordBook } from '@/utils/localWordBooks'
import { useAtomValue } from 'jotai'
import { ArrowLeft, BookOpen, FileSpreadsheet, ImagePlus, Plus, Trash2, X } from 'lucide-react'
import type { ChangeEvent, FormEvent } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useSWRConfig } from 'swr'

type Photo = { id: string; file: File; status: 'pending' | 'reading' | 'complete' | 'unreadable'; count?: number }
type DraftRow = DraftWord & { id: string; source?: string }
type DraftSet = { id: string; name: string; rows: DraftRow[] }
const manualSetId = 'manual'

const button =
  'rounded-lg px-4 py-2.5 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-50'
const primary = `${button} bg-indigo-600 text-white hover:bg-indigo-700`
const secondary = `${button} border border-slate-300 bg-white text-slate-700 hover:border-indigo-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200`
const field =
  'w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900'
const panel = 'rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'

function PhotoPreview({ file }: { file: File }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const nextUrl = URL.createObjectURL(file)
    setUrl(nextUrl)
    return () => URL.revokeObjectURL(nextUrl)
  }, [file])

  return url ? (
    <a href={url} target="_blank" rel="noreferrer" className="block rounded-lg bg-slate-100 dark:bg-slate-800" title="在新标签页查看原图">
      <img src={url} alt={file.name} className="h-36 w-full rounded-lg object-contain" />
    </a>
  ) : null
}

export default function ImportWordsPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const targetBookId = params.get('book')
  const targetBook = useAtomValue(dictionaryMapAtom)[targetBookId ?? '']
  const existingBook = targetBook && isLocalWordBook(targetBook.url) ? targetBook : undefined
  const backUrl = existingBook ? `/gallery?show=my-books&book=${encodeURIComponent(existingBook.id)}` : '/gallery'
  const importUrl = targetBookId ? `/import-words?book=${encodeURIComponent(targetBookId)}` : '/import-words'
  const guideUrl = `${importUrl}${targetBookId ? '&' : '?'}csv-guide`
  const { mutate } = useSWRConfig()
  const [source, setSource] = useState<'images' | 'csv'>('csv')
  const [photos, setPhotos] = useState<Photo[]>([])
  const [previewId, setPreviewId] = useState('')
  const [drafts, setDrafts] = useState<DraftSet[]>([{ id: manualSetId, name: '', rows: [] }])
  const [activeSetId, setActiveSetId] = useState(manualSetId)
  const [bookName, setBookName] = useState('')
  const [progress, setProgress] = useState<number>()
  const [isSaving, setIsSaving] = useState(false)
  const [isReadingCsv, setIsReadingCsv] = useState(false)
  const [message, setMessage] = useState('')
  const [isDragging, setIsDragging] = useState(false)
  const imagePicker = useRef<HTMLInputElement>(null)
  const csvPicker = useRef<HTMLInputElement>(null)
  const jobController = useRef<AbortController>()
  useEffect(() => () => jobController.current?.abort(), [])

  const compiled = useMemo(
    () =>
      drafts.map((draft) => {
        const words = compileWordBook(draft.rows)
        const validCount = draft.rows.filter((row) => row.name.trim() && isValidWordName(row.name)).length
        const invalid = draft.rows.some((row) => (row.name.trim() || row.translation.trim()) && !isValidWordName(row.name))
        return { ...draft, words, duplicateCount: validCount - words.length, invalid }
      }),
    [drafts],
  )
  const activeDraft = compiled.find((draft) => draft.id === activeSetId) ?? compiled[0]
  const visibleDrafts = compiled.filter((draft) => draft.id === activeSetId || draft.id !== manualSetId || draft.rows.length > 0)
  const { rows } = activeDraft
  const saveableDrafts = compiled.filter((draft) => draft.words.length > 0)
  const invalidRows = compiled.some((draft) => draft.invalid)
  const preview = photos.find((photo) => photo.id === previewId) ?? photos[0]
  const pending = photos.filter((photo) => photo.status === 'pending' || photo.status === 'unreadable')
  const busy = progress !== undefined || isSaving || isReadingCsv
  const readyToSave = !busy && saveableDrafts.length > 0 && !invalidRows
  const hasNames = saveableDrafts.every((draft) => draft.id === manualSetId || Boolean(draft.name.trim()))
  const canSave = readyToSave && hasNames && Boolean(targetBookId ? existingBook : bookName.trim())

  function appendWords(draftId: string, values: DraftWord[], filename?: string) {
    const additions = values.map((word) => ({ ...word, id: crypto.randomUUID(), source: filename }))
    setDrafts((previous) => previous.map((draft) => (draft.id === draftId ? { ...draft, rows: [...draft.rows, ...additions] } : draft)))
  }

  function editRows(update: (entries: DraftRow[]) => DraftRow[]) {
    setDrafts((previous) => previous.map((draft) => (draft.id === activeSetId ? { ...draft, rows: update(draft.rows) } : draft)))
  }

  function addImages(files: FileList | File[]) {
    if (busy) return
    const valid = Array.from(files).filter((file) => /^image\/(png|jpeg|webp)$/.test(file.type) || /\.(png|jpe?g|webp)$/i.test(file.name))
    const additions = valid.map((file): Photo => ({ id: crypto.randomUUID(), file, status: 'pending' }))
    setPhotos((previous) => [...previous, ...additions])
    setMessage(valid.length === files.length ? '' : '图片支持 JPG、PNG 和 WebP。')
  }

  function handleImageSelection(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files) addImages(event.target.files)
    event.target.value = ''
  }

  async function startRecognition() {
    if (!pending.length || busy) return
    setActiveSetId(manualSetId)
    const controller = new AbortController()
    jobController.current = controller
    setMessage('')
    setProgress(0)

    try {
      const { recogniseImages } = await import('./recogniseImages')
      await recogniseImages(
        pending,
        controller.signal,
        (id) => {
          setProgress(0)
          setPhotos((previous) => previous.map((photo) => (photo.id === id ? { ...photo, status: 'reading' } : photo)))
        },
        setProgress,
        ({ id, words }) => {
          setPhotos((previous) =>
            previous.map((photo) =>
              photo.id === id ? { ...photo, status: words.length ? 'complete' : 'unreadable', count: words.length } : photo,
            ),
          )
          if (words.length) appendWords(manualSetId, words, pending.find((photo) => photo.id === id)?.file.name)
        },
      )
    } catch (error) {
      console.error(error)
      if (!controller.signal.aborted) {
        setMessage('识别工具未能启动。请重试，或用 CSV 导入。')
        setPhotos((previous) => previous.map((photo) => (photo.status === 'reading' ? { ...photo, status: 'pending' } : photo)))
      }
    } finally {
      if (!controller.signal.aborted) setProgress(undefined)
      jobController.current = undefined
    }
  }

  async function loadCsv(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!files.length || busy) return
    setMessage('')
    setIsReadingCsv(true)
    try {
      const results = await Promise.allSettled(files.map(readVocabularyCsv))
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
      setIsReadingCsv(false)
    }
  }

  function editRow(id: string, column: 'name' | 'translation', value: string) {
    editRows((previous) => previous.map((row) => (row.id === id ? { ...row, [column]: value } : row)))
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSave) return
    setIsSaving(true)
    setMessage('')
    try {
      const destinationName = existingBook?.name ?? bookName.trim()
      const wordSets = saveableDrafts.map((draft) => ({ name: draft.name.trim() || destinationName, words: draft.words }))
      let bookId: string
      if (existingBook) {
        bookId = existingBook.id
        const allWords = await appendLocalWordSets(bookId, wordSets)
        void mutate(existingBook.url, allWords, { revalidate: false })
      } else {
        bookId = (await saveLocalWordBook(destinationName, wordSets)).id
      }
      navigate(`/gallery?show=my-books&book=${encodeURIComponent(bookId)}`, { replace: true })
    } catch (error) {
      console.error(error)
      setMessage('词书保存失败。请检查浏览器是否允许在本地保存数据，再重试。')
      setIsSaving(false)
    }
  }

  if (params.has('csv-guide')) return <CsvImportGuide returnTo={importUrl} returnLabel={targetBookId ? '返回追加词单' : '返回导入单词'} />

  return (
    <div className="flex min-h-screen flex-col bg-indigo-50/40 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-10 pt-7 sm:px-8 sm:pt-9">
        <header className="mb-7">
          <Link
            to={backUrl}
            className="inline-flex items-center gap-2 rounded-md text-sm font-medium text-indigo-700 hover:underline dark:text-indigo-300"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {existingBook ? '返回词书' : '返回词库'}
          </Link>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">{existingBook ? '追加词单' : '导入单词'}</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {existingBook ? `将新词单添加到「${existingBook.name}」。` : '上传词表照片或 CSV，核对后保存为一本词书。'} 每份 CSV
            对应一份词单。
          </p>
          {targetBookId && !existingBook && (
            <p role="alert" className="mt-2 text-sm text-rose-700">
              找不到要追加的词书，请从「我的词书」重新打开。
            </p>
          )}
        </header>

        <div className="grid items-start gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <section className={`${panel} p-4 sm:p-5`} aria-labelledby="import-source">
            <h2 id="import-source" className="text-lg font-semibold">
              选择文件
            </h2>
            <div className="my-4 grid grid-cols-2 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(
                [
                  { id: 'images', label: '图片' },
                  { id: 'csv', label: 'CSV' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={source === tab.id}
                  disabled={busy}
                  onClick={() => setSource(tab.id)}
                  className={`rounded-md px-3 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 ${
                    source === tab.id
                      ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-700 dark:text-indigo-200'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {source === 'images' ? (
              <>
                <input
                  ref={imagePicker}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,.jpg,.jpeg,.png,.webp"
                  multiple
                  hidden
                  aria-label="单词表图片"
                  onChange={handleImageSelection}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => imagePicker.current?.click()}
                  onDragOver={(event) => {
                    event.preventDefault()
                    if (!busy) setIsDragging(true)
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(event) => {
                    event.preventDefault()
                    setIsDragging(false)
                    addImages(event.dataTransfer.files)
                  }}
                  className={`min-h-32 flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed p-4 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-60 ${
                    isDragging
                      ? 'border-indigo-500 bg-indigo-100 dark:bg-indigo-950'
                      : 'border-indigo-200 bg-indigo-50/60 hover:border-indigo-400 dark:border-indigo-900 dark:bg-indigo-950/40'
                  }`}
                >
                  <ImagePlus className="mb-1 h-6 w-6 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />
                  <span className="font-semibold">选择或拖入多张词表图片</span>
                  <span className="text-xs text-slate-600 dark:text-slate-400">JPG、PNG、WebP</span>
                </button>
                {preview && (
                  <div className="mt-4 space-y-3">
                    <PhotoPreview file={preview.file} />
                    <ul className="max-h-44 space-y-1 overflow-y-auto" aria-label="已选图片">
                      {photos.map((photo) => (
                        <li
                          key={photo.id}
                          className={`flex items-center rounded-md ${preview.id === photo.id ? 'bg-indigo-50 dark:bg-indigo-950/50' : ''}`}
                        >
                          <button type="button" className="min-w-0 flex-1 px-2 py-1.5 text-left" onClick={() => setPreviewId(photo.id)}>
                            <span className="block truncate text-sm">{photo.file.name}</span>
                            <span className="block text-xs text-slate-500 dark:text-slate-400">
                              {photo.status === 'pending' && '待识别'}
                              {photo.status === 'reading' && '识别中'}
                              {photo.status === 'complete' && `识别出 ${photo.count} 条`}
                              {photo.status === 'unreadable' && '未识别到词条，可重新识别'}
                            </span>
                          </button>
                          {photo.status !== 'complete' && (
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`移除 ${photo.file.name}`}
                              className="rounded-md p-2 text-slate-500 hover:text-rose-700 disabled:opacity-40"
                              onClick={() => setPhotos((previous) => previous.filter((item) => item.id !== photo.id))}
                            >
                              <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <button
                  type="button"
                  className={`${primary} mt-4 w-full`}
                  disabled={busy || pending.length === 0}
                  onClick={startRecognition}
                >
                  {progress === undefined ? (pending.length ? `识别 ${pending.length} 张图片` : '识别图片') : '正在识别…'}
                </button>
                {progress !== undefined && (
                  <progress
                    className="mt-2 h-1.5 w-full accent-indigo-600"
                    max={1}
                    value={progress || undefined}
                    aria-label="当前图片识别进度"
                  />
                )}
                <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  每行一个词，英文和释义并排更容易识别。图片在浏览器里处理。
                </p>
              </>
            ) : (
              <>
                <input ref={csvPicker} type="file" accept=".csv,text/csv" multiple hidden aria-label="单词表 CSV" onChange={loadCsv} />
                <button
                  type="button"
                  disabled={busy}
                  className={`${secondary} flex w-full items-center justify-center gap-2`}
                  onClick={() => csvPicker.current?.click()}
                >
                  <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                  {isReadingCsv ? '正在读取…' : '选择 CSV'}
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

          <form className={`${panel} overflow-hidden`} onSubmit={handleSave} aria-labelledby="import-review">
            <div className="border-b border-slate-200 px-4 pb-4 pt-5 dark:border-slate-700 sm:px-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 id="import-review" className="text-lg font-semibold">
                  核对词条
                </h2>
                <div role="status" className="text-right text-sm tabular-nums text-slate-600 dark:text-slate-300">
                  <span>{activeDraft.words.length} 个单词</span>
                  {activeDraft.duplicateCount > 0 && (
                    <span className="ml-2 text-xs">合并本词单内 {activeDraft.duplicateCount} 条重复词</span>
                  )}
                </div>
              </div>
              {!targetBookId && (
                <label className="block text-sm font-medium">
                  词书名称
                  <input
                    className={`${field} mt-1.5`}
                    value={bookName}
                    onChange={(event) => setBookName(event.target.value)}
                    maxLength={maxLocalWordBookNameLength}
                    placeholder="例如：英语阅读"
                    disabled={isSaving}
                    required
                  />
                </label>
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
                        {draft.name || '手动录入 / 图片'}（{draft.invalid ? '有待修正词条' : `${draft.words.length} 词`}）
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
                      onChange={(event) => {
                        const name = event.target.value
                        setDrafts((previous) => previous.map((draft) => (draft.id === activeDraft.id ? { ...draft, name } : draft)))
                      }}
                      maxLength={maxLocalWordBookNameLength}
                      placeholder={existingBook?.name || bookName || '例如：文章标题'}
                      disabled={isSaving}
                      required={activeDraft.id !== manualSetId && activeDraft.words.length > 0}
                    />
                  </label>
                  {activeDraft.id !== manualSetId && (
                    <button
                      type="button"
                      className={secondary}
                      disabled={isSaving}
                      onClick={() => {
                        setDrafts((previous) => previous.filter((draft) => draft.id !== activeDraft.id))
                        setActiveSetId(visibleDrafts.find((draft) => draft.id !== activeDraft.id)?.id ?? manualSetId)
                      }}
                    >
                      移除这份草稿
                    </button>
                  )}
                </div>
              )}
            </div>

            {rows.length ? (
              <div className="max-h-[24rem] overflow-auto">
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
                            aria-invalid={Boolean((row.name.trim() || row.translation.trim()) && !isValidWordName(row.name))}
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
                        </td>
                        <td className="text-center">
                          <button
                            type="button"
                            aria-label={`删除第 ${index + 1} 行`}
                            disabled={isSaving}
                            className="rounded p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950"
                            onClick={() => editRows((previous) => previous.filter((item) => item.id !== row.id))}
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
                识别结果会出现在这里，你也可以手动添加。
              </p>
            )}

            <div className="border-t border-slate-200 px-4 py-4 dark:border-slate-700 sm:px-6">
              {(message || invalidRows) && (
                <p role="alert" className="mb-3 text-sm text-rose-700 dark:text-rose-300">
                  {message || '请打开待修正的词单，修改标红的英文或删除这些行。'}
                </p>
              )}
              {readyToSave && !canSave && (!targetBookId || existingBook) && (
                <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">请填写词书和词单名称后保存。</p>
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
                <button type="submit" className={primary} disabled={!canSave}>
                  {isSaving ? '正在保存…' : existingBook ? `添加 ${saveableDrafts.length} 份词单` : '保存到我的词书'}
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
