import { TypingContext, TypingStateActionType } from '../store'
import Setting from './Setting'
import { isOpenDarkModeAtom } from '@/store'
import { useAuth } from '@/store/auth'
import { recordAnalysisAction, recordErrorBookAction } from '@/utils'
import { useAtom } from 'jotai'
import { atomWithStorage } from 'jotai/utils'
import {
  Book,
  Check,
  Home,
  Library,
  ListChecks,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PawPrint,
  PieChart,
  Settings,
  Star,
} from 'lucide-react'
import { useContext, useState } from 'react'
import { NavLink, useMatch } from 'react-router-dom'

const sidebarCollapsedAtom = atomWithStorage('typingTaskSidebarCollapsed', false)

export default function TaskSidebar({ canFeed }: { canFeed: boolean }) {
  const [collapsed, setCollapsed] = useAtom(sidebarCollapsedAtom)
  const [isDarkMode, setIsDarkMode] = useAtom(isOpenDarkModeAtom)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const { user, logout } = useAuth()
  const isImportingWords = Boolean(useMatch('/import-words'))
  const { dispatch } = useContext(TypingContext) ?? {}
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose
  const toggleLabel = collapsed ? '展开任务栏' : '折叠任务栏'
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `relative flex h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium no-underline hover:no-underline ${
      collapsed ? 'justify-center' : ''
    } ${
      isActive
        ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-100'
        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
    }`

  const actionClass = linkClass({ isActive: false })
  const openSettings = () => {
    dispatch?.({ type: TypingStateActionType.SET_IS_TYPING, payload: false })
    setIsSettingsOpen(true)
  }

  return (
    <>
      <aside
        data-task-sidebar
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ' || event.key === 'Tab') event.stopPropagation()
        }}
        className={`sticky top-0 z-40 flex min-h-screen shrink-0 flex-col self-start border-r border-slate-200 bg-white px-1.5 py-4 transition-[width] motion-reduce:transition-none dark:border-slate-800 dark:bg-gray-900 ${
          collapsed ? 'w-[3.25rem]' : 'w-40'
        }`}
      >
        <button
          type="button"
          className="mb-4 grid h-9 w-full place-items-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          aria-label={toggleLabel}
          title={toggleLabel}
          aria-controls="typing-tasks"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((value) => !value)}
        >
          <ToggleIcon size={19} aria-hidden />
        </button>
        <nav id="typing-tasks" aria-label="任务栏" className="grid gap-1">
          <NavLink to="/" end className={linkClass} aria-label="主页" title="主页" onClick={(event) => event.currentTarget.blur()}>
            <Home className="shrink-0" size={18} aria-hidden />
            {!collapsed && <span>主页</span>}
          </NavLink>
          <NavLink
            to="/gallery"
            className={({ isActive }) => linkClass({ isActive: isActive || isImportingWords })}
            aria-label="词库"
            title="词库"
          >
            <Library className="shrink-0" size={18} aria-hidden />
            {!collapsed && <span>词库</span>}
          </NavLink>
          <NavLink to="/word-plan" className={linkClass} aria-label="单词计划" title="单词计划">
            <ListChecks className="shrink-0" size={18} aria-hidden />
            {!collapsed && <span>单词计划</span>}
          </NavLink>
          <NavLink to="/my-pet" className={linkClass} aria-label="喂养我的宠物" title={canFeed ? '喂养我的宠物（可喂猫）' : '喂养我的宠物'}>
            <PawPrint className="shrink-0" size={18} aria-hidden />
            {!collapsed && <span>喂养我的宠物</span>}
            {canFeed && (
              <span
                className={`h-2 w-2 shrink-0 rounded-full bg-emerald-500 ${collapsed ? 'absolute right-1 top-1' : 'ml-auto'}`}
                aria-hidden
              />
            )}
          </NavLink>
          <NavLink to="/favorite-words" className={linkClass} aria-label="收藏单词" title="收藏单词">
            <Star className="shrink-0" size={18} aria-hidden />
            {!collapsed && <span>收藏单词</span>}
          </NavLink>
          <NavLink to="/error-book" className={linkClass} aria-label="错题本" title="错题本" onClick={() => recordErrorBookAction('open')}>
            <Book className="shrink-0" size={18} aria-hidden />
            {!collapsed && <span>错题本</span>}
          </NavLink>
          <NavLink to="/analysis" className={linkClass} aria-label="数据统计" title="数据统计" onClick={() => recordAnalysisAction('open')}>
            <PieChart className="shrink-0" size={18} aria-hidden />
            {!collapsed && <span>数据统计</span>}
          </NavLink>
          <button
            type="button"
            role="switch"
            className={actionClass}
            aria-label="深色模式"
            aria-checked={isDarkMode}
            title="深色模式"
            onClick={() => setIsDarkMode(!isDarkMode)}
          >
            <Moon className="shrink-0" size={18} aria-hidden />
            {!collapsed && <span>深色模式</span>}
            {isDarkMode && (
              <Check className={collapsed ? 'absolute right-0.5 top-1 text-indigo-400' : 'ml-auto text-indigo-400'} size={14} aria-hidden />
            )}
          </button>
          <button type="button" className={actionClass} aria-label="设置" title="设置" aria-haspopup="dialog" onClick={openSettings}>
            <Settings className="shrink-0" size={18} aria-hidden />
            {!collapsed && <span>设置</span>}
          </button>
        </nav>
        <div className="mt-auto pt-4">
          <div
            className={`mb-2 flex items-center gap-2 rounded-lg px-2 py-2 ${collapsed ? 'justify-center px-0' : ''}`}
            title={user ? `当前账户：${user.name}` : '当前账户'}
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-600 dark:bg-indigo-900 dark:text-indigo-200">
              {user?.name.trim().charAt(0).toLocaleUpperCase() || '学'}
            </span>
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-xs text-slate-400 dark:text-slate-500">当前账户</p>
                <p className="truncate text-sm font-medium text-slate-700 dark:text-slate-200">{user?.name}</p>
              </div>
            )}
          </div>
          <button type="button" className={actionClass} aria-label="退出登录" title="退出登录" onClick={logout}>
            <LogOut className="shrink-0" size={18} aria-hidden />
            {!collapsed && <span>退出登录</span>}
          </button>
        </div>
        <span role="status" className="sr-only">
          {canFeed ? '食物已解锁，可以喂猫' : ''}
        </span>
      </aside>
      <Setting open={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
    </>
  )
}
