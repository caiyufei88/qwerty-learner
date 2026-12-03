import type { DailyPracticeMetrics } from '../../hooks/useDailyPlan'
import { wordDictationConfigAtom } from '@/store'
import { useAtomValue } from 'jotai'

export default function Progress({ dailyMetrics }: { dailyMetrics: DailyPracticeMetrics }) {
  const { isOpen } = useAtomValue(wordDictationConfigAtom)
  const metric = isOpen ? dailyMetrics.dictation : dailyMetrics.reading
  const label = isOpen ? '今日默写进度' : '今日背诵进度'

  return (
    <div className="w-full max-w-sm">
      <div className="mb-4 flex justify-center gap-3 text-sm text-gray-600 dark:text-gray-300">
        <span>{label}</span>
        <span className="tabular-nums">{metric.text.replace('/', ' / ')}</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={metric.percentage ?? undefined}
        aria-valuetext={metric.text}
        className="h-2 overflow-hidden rounded-full bg-[#ebebfa] dark:bg-indigo-950"
      >
        <div className="h-full rounded-full bg-[#c3c3ed] dark:bg-indigo-400" style={{ width: `${metric.percentage ?? 0}%` }} />
      </div>
    </div>
  )
}
