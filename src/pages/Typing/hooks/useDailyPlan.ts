import { localDay, readDailyPlan } from '../components/DailyPlan/progress'
import type { PracticeMode } from '../components/DailyPlan/progress'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'

export type DailyPlanDashboard = Awaited<ReturnType<typeof readDailyPlan>>
export type DailyPracticeMetrics = Record<PracticeMode, { text: string; percentage: number | null }>

function practiceMetric(count?: number, target?: number) {
  if (count === undefined) return { text: '—', percentage: null }
  if (!target) return { text: String(count), percentage: null }
  return {
    text: `${count}/${target}`,
    percentage: Math.min(100, Math.round((count / target) * 100)),
  }
}

export function useDailyPlan() {
  const [calendarDay, setCalendarDay] = useState(localDay)
  const [refreshCount, setRefreshCount] = useState(0)
  const snapshot = useLiveQuery(() => readDailyPlan(calendarDay), [calendarDay, refreshCount])
  const dashboard = snapshot?.day === localDay() ? snapshot : undefined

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
