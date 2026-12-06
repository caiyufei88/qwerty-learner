import markedReadingExample from '@/assets/csv-guide/marked-reading.webp'
import markedWordsWorkBuddy from '@/assets/csv-guide/marked-words-workbuddy.png'
import vocabularyListExample from '@/assets/csv-guide/vocabulary-list.webp'
import vocabularyWorkBuddy from '@/assets/csv-guide/vocabulary-workbuddy.png'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { ArrowDown, ArrowLeft, ArrowRight } from 'lucide-react'
import { Link, useHref } from 'react-router-dom'

const guideWidth = 'max-w-[853px]'
const step = 'rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900 sm:p-5'
const note = 'mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300'
const download =
  'inline-flex items-center gap-2 rounded-lg bg-[#5944ae] px-3 py-2 text-sm font-bold text-white no-underline hover:bg-[#4e3a9c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500'
const examplePreview =
  'block cursor-zoom-in overflow-hidden rounded-md border border-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-slate-700'
const vocabularySkill = 'brooke-vocabulary-to-csv'
const markedWordsSkill = 'brooke-marked-words-to-csv'

type PreviewImage = { src: string; width: number; height: number; alt: string }

function ImagePreview({ src, width, height, alt, title }: PreviewImage & { title: string }) {
  return (
    <Dialog>
      <DialogTrigger className={`${examplePreview} w-full`}>
        <img className="block h-auto w-full" src={src} width={width} height={height} alt={alt} />
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className="w-[calc(100vw_-_2rem)] rounded-xl p-4"
        style={{ maxWidth: `min(80rem, calc((100dvh - 6rem) * ${width / height} + 2rem))` }}
      >
        <DialogTitle className="pr-8">{title}</DialogTitle>
        <img className="block h-auto max-h-[calc(100dvh_-_6rem)] w-full object-contain" src={src} width={width} height={height} alt={alt} />
      </DialogContent>
    </Dialog>
  )
}

function OperationExample({ skillName, ...image }: PreviewImage & { skillName: string }) {
  return (
    <figure className="mt-3.5 border-t border-slate-200 pt-3 dark:border-slate-700">
      <figcaption className="mb-2 text-sm text-slate-900 dark:text-slate-100">
        <strong className="block">操作示例截图（改名前）</strong>
        现在请选择 <code className="break-all">{skillName}</code>
      </figcaption>
      <ImagePreview {...image} title="操作示例截图" />
    </figure>
  )
}

export default function CsvImportGuide({ returnTo, returnLabel }: { returnTo: string; returnLabel: string }) {
  const vocabularySkillUrl = useHref(`/${vocabularySkill}.zip`)
  const markedWordsSkillUrl = useHref(`/${markedWordsSkill}.zip`)

  return (
    <div className="min-h-screen bg-[#f6f5fa] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className={`mx-auto flex h-16 ${guideWidth} items-center gap-2 px-4 text-sm font-bold sm:px-8`}>
          <span aria-hidden="true" className="grid h-7 w-7 place-items-center rounded-lg bg-[#5944ae] font-serif text-white">
            Aa
          </span>
          每天背会儿单词
          <Link
            to={returnTo}
            replace
            className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-2 text-[#5944ae] hover:bg-indigo-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:text-indigo-300 dark:hover:bg-slate-800"
          >
            <ArrowLeft size={16} aria-hidden="true" /> 返回
          </Link>
        </div>
      </header>
      <main className={`mx-auto ${guideWidth} px-4 pb-12 pt-7 sm:px-8 sm:pt-9`}>
        <h1 className="mb-5 text-3xl font-bold tracking-tight sm:mb-6 sm:text-[2.625rem]">怎么生成 CSV？</h1>
        <ol className="grid gap-3" aria-label="生成和导入词单的两个步骤">
          <li className={step}>
            <h2 className="mb-1 text-lg font-bold sm:text-xl">第一步：在 Agent 里运行 skill</h2>
            <p className="leading-relaxed">
              首次使用先下载安装。之后选中需要的 Skill，上传图片、PDF、Word、Excel 或 CSV，直接发送，无需输入文字。
            </p>
            <p className={note}>支持 skill 的 Agent 包括 WorkBuddy、Kimi、DeepSeek、MiniMax、Codex、Claude Code 等。</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                <a className={download} href={vocabularySkillUrl} download>
                  <ArrowDown size={16} aria-hidden="true" /> 下载「Brooke 词表转 CSV」Skill
                </a>
                <figure className="mt-3">
                  <ImagePreview src={vocabularyListExample} width={1440} height={1920} alt="教材中的中英文词表照片" title="词表照片示例" />
                  <figcaption className={note}>
                    <strong className="mb-0.5 block text-slate-900 dark:text-slate-100">词表照片示例</strong>此 Skill 会把图中词表的
                    <strong>所有单词和短语</strong>导出为 CSV，保留已有的中文释义和词性。
                  </figcaption>
                </figure>
                <OperationExample
                  src={vocabularyWorkBuddy}
                  width={1684}
                  height={748}
                  alt="WorkBuddy 里选择词表 Skill 并上传词表图片"
                  skillName={vocabularySkill}
                />
              </div>
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                <a className={download} href={markedWordsSkillUrl} download>
                  <ArrowDown size={16} aria-hidden="true" /> 下载「Brooke 标记词转 CSV」Skill
                </a>
                <figure className="mt-3">
                  <ImagePreview
                    src={markedReadingExample}
                    width={1440}
                    height={1920}
                    alt="阅读文章照片，部分单词和短语下方有手写标记"
                    title="带标记的阅读照片示例"
                  />
                  <figcaption className={note}>
                    <strong className="mb-0.5 block text-slate-900 dark:text-slate-100">带标记的阅读照片示例</strong>此 Skill
                    会把画了横线、波浪线或圈起来的词和短语全部收录到 CSV。<strong>未标记的词不会收录。</strong>
                  </figcaption>
                </figure>
                <OperationExample
                  src={markedWordsWorkBuddy}
                  width={1694}
                  height={358}
                  alt="WorkBuddy 里选择标记词 Skill 并上传带标记的阅读图片"
                  skillName={markedWordsSkill}
                />
              </div>
            </div>
          </li>
          <li className={step}>
            <h2 className="mb-1 text-lg font-bold sm:text-xl">第二步：下载 CSV 并导入</h2>
            <p className="leading-relaxed">下载 Agent 生成的 CSV，回到导入页，选择刚下载的文件，核对词条后保存。</p>
            <Link
              to={returnTo}
              replace
              className="mt-2 inline-flex items-center gap-2 text-sm font-bold text-[#5944ae] underline-offset-4 hover:underline dark:text-indigo-300"
            >
              {returnLabel} <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </li>
        </ol>
      </main>
    </div>
  )
}
