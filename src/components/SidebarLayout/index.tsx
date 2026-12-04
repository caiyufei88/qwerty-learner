import TaskSidebar from '@/pages/Typing/components/TaskSidebar'
import { useDailyPlan } from '@/pages/Typing/hooks/useDailyPlan'
import type { ReactNode } from 'react'
import { Outlet } from 'react-router-dom'

/**
 * 带左侧任务栏的页面布局。
 * 词库、错题本、数据统计等页面通过它渲染，
 * 使左侧菜单栏在所有页面保持一致（折叠状态由 TaskSidebar 自己持久化）。
 */
export default function SidebarLayout({ children, className = '' }: { children?: ReactNode; className?: string }) {
  const { dashboard } = useDailyPlan()

  return (
    <div className={`flex min-h-screen ${className}`}>
      <TaskSidebar canFeed={Boolean(dashboard?.reward?.id)} />
      <div className="relative min-w-0 flex-1">{children ?? <Outlet />}</div>
    </div>
  )
}
