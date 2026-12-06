import type { DailyPlanDashboard, DailyPracticeMetrics } from '../../hooks/useDailyPlan'
import InfoBox from './InfoBox'
import { readDailyPracticeSeconds } from '@/utils/db'
import { useLiveQuery } from 'dexie-react-hooks'

export default function Speed({
  day,
  dailyMetrics,
  dashboard,
}: {
  day: string
  dailyMetrics: DailyPracticeMetrics
  dashboard?: DailyPlanDashboard
}) {
  const todaySeconds = useLiveQuery(() => readDailyPracticeSeconds(day), [day], 0)
  const minutes = String(Math.floor(todaySeconds / 60)).padStart(2, '0')
  const seconds = String(todaySeconds % 60).padStart(2, '0')
  const correctCount = dashboard?.todayCorrectCount
  const dictationTotal = dashboard?.todayWrittenCount
  const correctRate = correctCount === undefined || !dictationTotal ? '—' : `${Math.round((correctCount / dictationTotal) * 100)}%`

  return (
    <div
      role="group"
      aria-label="练习统计"
      className="my-card grid w-full max-w-2xl grid-cols-[repeat(auto-fit,minmax(4rem,1fr))] gap-y-2 rounded-xl bg-white px-2 py-3 dark:bg-gray-800"
    >
      <InfoBox info={`${minutes}:${seconds}`} description="今日用时" />
      <InfoBox
        info={dailyMetrics.reading.text}
        description="今日背诵"
        title="完整打完一个单词才计入背诵，每打完一遍计一次，重复练习同一个词也重复计数。直接跳过的词不计入。"
      />
      <InfoBox
        info={dailyMetrics.dictation.text}
        description="今日默写"
        title="默写单独计数，每打完一遍计一次。同一天重复默写同一个词，每遍都算。"
      />
      <InfoBox
        info={correctCount === undefined ? '—' : String(correctCount)}
        description="今日默写正确数"
        title="今天所有词书里，默写模式下没有偷看（没有悬停或按 Tab 看答案）并且第一遍就拼对的词数。重复默写同一个词，每遍都算，明天自动清零。"
      />
      <InfoBox info={correctRate} description="今日默写正确率" title="今日默写正确数 ÷ 今日默写 × 100%。" />
    </div>
  )
}
