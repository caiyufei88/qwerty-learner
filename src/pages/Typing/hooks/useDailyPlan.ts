import { localDay, readDailyPlan } from '../components/DailyPlan/progress'
import type { PracticeMode } from '../components/DailyPlan/progress'
import { currentDictInfoAtom } from '@/store'
import { useLiveQuery } from 'dexie-react-hooks'
import { useAtomValue } from 'jotai'
import { useEffect, useState } from 'react'

export type DailyPlanDashboard = Awaited<ReturnType<typeof readDailyPlan>>
export type DailyPracticeMetrics = Record<PracticeMode, { text: string; percentage: number | null }>

function practiceMetric(count?: number, target?: number) {
  return {
    text: count === undefined ? '—' : `${count}/${target ?? '—'}`,
    percentage: count === undefined || !target ? null : Math.min(100, Math.round((count / target) * 100)),
  }
}

export function useDailyPlan() {
  const book = useAtomValue(currentDictInfoAtom)
  const [calendarDay, setCalendarDay] = useState(localDay)
  const [refreshCount, setRefreshCount] = useState(0)
  const snapshot = useLiveQuery(() => readDailyPlan(localDay(), book.id), [calendarDay, book.id, refreshCount])
  const dashboard = snapshot?.day === localDay() && snapshot.currentBookId === book.id ? snapshot : undefined

  useEffect(() => {
    const timer = window.setInterval(() => setCalendarDay(localDay()), 12000)
    function refresh() {
      setCalendarDay(localDay())
      setRefreshCount((count) => count + 1)
    }
    function refreshWhenVisible() {
      if (document.visibilityState === 'visible') refresh()
    }
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refresh)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [])

  const metrics: DailyPracticeMetrics = {
    reading: practiceMetric(dashboard?.todayReadCount, dashboard?.plan?.reading),
    dictation: practiceMetric(dashboard?.todayWrittenCount, dashboard?.plan?.dictation),
  }
  return { dashboard, metrics }
}
