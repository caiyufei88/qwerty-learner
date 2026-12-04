import type { DailyPracticeMetrics } from '../../hooks/useDailyPlan'
import { TypingContext } from '../../store'
import InfoBox from './InfoBox'
import { readBookInputCounts, readDailyPracticeSeconds } from '@/utils/db'
import { useLiveQuery } from 'dexie-react-hooks'
import { useContext } from 'react'

export default function Speed({ bookId, day, dailyMetrics }: { bookId: string; day: string; dailyMetrics: DailyPracticeMetrics }) {
  // eslint-disable-next-line  @typescript-eslint/no-non-null-assertion
  const { state } = useContext(TypingContext)!
  const todaySeconds = useLiveQuery(() => readDailyPracticeSeconds(day), [day], 0)
  const bookCounts = useLiveQuery(() => readBookInputCounts(bookId), [bookId])
  const correct = (bookCounts?.correct ?? 0) + state.chapterData.correctCount
  const total = correct + (bookCounts?.wrong ?? 0) + state.chapterData.wrongCount
  const accuracy = total === 0 ? 100 : Math.round((correct / total) * 100)
  const minutes = String(Math.floor(todaySeconds / 60)).padStart(2, '0')
  const seconds = String(todaySeconds % 60).padStart(2, '0')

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
        title="完整打完一个单词才计入背诵。同一天重复练习同一个词只算一次，换词书也一样。直接跳过的词不计入。"
      />
      <InfoBox info={dailyMetrics.dictation.text} description="今日默写" title="默写单独计数。同一天重复默写同一个词只算一次。" />
      <InfoBox info={String(state.chapterData.correctCount)} description="正确数" />
      <InfoBox info={`${accuracy}%`} description="正确率" />
    </div>
  )
}
