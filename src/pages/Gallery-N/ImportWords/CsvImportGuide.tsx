import markedReadingExample from '@/assets/csv-guide/marked-reading.webp'
import vocabularyListExample from '@/assets/csv-guide/vocabulary-list.webp'
import { ArrowDown, ArrowRight } from 'lucide-react'
import { Link, useHref } from 'react-router-dom'

const step =
  'grid grid-cols-[1.75rem_minmax(0,1fr)] items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900 sm:grid-cols-[2.25rem_minmax(0,1fr)] sm:p-5'
const number =
  'grid h-7 w-7 place-items-center rounded-lg bg-[#eee9fa] font-bold text-[#5944ae] dark:bg-indigo-950 dark:text-indigo-200 sm:h-8 sm:w-8'
const note = 'mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300'
const download =
  'inline-flex items-center gap-2 rounded-lg bg-[#5944ae] px-3 py-2 text-sm font-bold text-white no-underline hover:bg-[#4e3a9c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500'
const examplePreview =
  'block cursor-zoom-in overflow-hidden rounded-md border border-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-slate-700'

export default function CsvImportGuide({ returnTo, returnLabel }: { returnTo: string; returnLabel: string }) {
  const vocabularySkillUrl = useHref('/vocabulary-to-csv.zip')
  const markedWordsSkillUrl = useHref('/marked-words-to-csv.zip')

  return (
    <div className="min-h-screen bg-[#f6f5fa] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="mx-auto flex h-16 max-w-[53.125rem] items-center gap-2 px-4 text-sm font-bold sm:px-8">
          <span aria-hidden="true" className="grid h-7 w-7 place-items-center rounded-lg bg-[#5944ae] font-serif text-white">
            Aa
          </span>
          每天背会儿单词
        </div>
      </header>
      <main className="mx-auto max-w-[53.125rem] px-4 pb-12 pt-7 sm:px-8 sm:pt-9">
        <h1 className="mb-5 text-3xl font-bold tracking-tight sm:mb-6 sm:text-[2.625rem]">怎么生成 CSV？</h1>
        <ol className="grid gap-3" aria-label="生成和导入词单的两个步骤">
          <li className={step}>
            <span className={number} aria-hidden="true">
              1
            </span>
            <div>
              <h2 className="mb-1 text-lg font-bold sm:text-xl">在 Agent 里运行 Skill</h2>
              <p className="leading-relaxed">
                首次使用先下载安装。之后选中需要的 Skill，上传图片、PDF、Word、Excel 或 CSV，直接发送，无需输入文字。
              </p>
              <p className={note}>支持 Skill 的平台包括 WorkBuddy、Kimi、DeepSeek、MiniMax、Codex、Claude Code 等。</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                  <a className={download} href={vocabularySkillUrl} download>
                    <ArrowDown size={16} aria-hidden="true" /> 下载「词表转 CSV」Skill
                  </a>
                  <figure className="mt-3">
                    <a
                      className={examplePreview}
                      href={vocabularyListExample}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="查看词表照片大图"
                    >
                      <img
                        className="block h-auto w-full"
                        src={vocabularyListExample}
                        width={1440}
                        height={1920}
                        alt="教材中的中英文词表照片"
                      />
                    </a>
                    <figcaption className={note}>
                      <strong className="mb-0.5 block text-slate-900 dark:text-slate-100">词表照片示例</strong>此 Skill 会把图中词表的
                      <strong>所有单词和短语</strong>导出为 CSV，保留已有的中文释义和词性。
                    </figcaption>
                  </figure>
                </div>
                <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                  <a className={download} href={markedWordsSkillUrl} download>
                    <ArrowDown size={16} aria-hidden="true" /> 下载「标记词转 CSV」Skill
                  </a>
                  <figure className="mt-3">
                    <a
                      className={examplePreview}
                      href={markedReadingExample}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="查看带标记的阅读照片大图"
                    >
                      <img
                        className="block h-auto w-full"
                        src={markedReadingExample}
                        width={1440}
                        height={1920}
                        alt="阅读文章照片，部分单词和短语下方有手写标记"
                      />
                    </a>
                    <figcaption className={note}>
                      <strong className="mb-0.5 block text-slate-900 dark:text-slate-100">带标记的阅读照片示例</strong>此 Skill
                      会把画了横线、波浪线或圈起来的词和短语全部收录到 CSV。<strong>未标记的词不会收录。</strong>
                    </figcaption>
                  </figure>
                </div>
              </div>
            </div>
          </li>
          <li className={step}>
            <span className={number} aria-hidden="true">
              2
            </span>
            <div>
              <h2 className="mb-1 text-lg font-bold sm:text-xl">下载 CSV 并导入</h2>
              <p className="leading-relaxed">下载 Agent 生成的 CSV，回到导入页，选择刚下载的文件，核对词条后保存。</p>
              <Link
                to={returnTo}
                replace
                className="mt-2 inline-flex items-center gap-2 text-sm font-bold text-[#5944ae] underline-offset-4 hover:underline dark:text-indigo-300"
              >
                {returnLabel} <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </li>
        </ol>
      </main>
    </div>
  )
}
