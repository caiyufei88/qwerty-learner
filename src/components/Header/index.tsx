import logo from '@/assets/logo.svg'
import type { PropsWithChildren } from 'react'
import type React from 'react'
import { NavLink } from 'react-router-dom'

const Header: React.FC<PropsWithChildren> = ({ children }) => {
  return (
    <header className="container z-20 mx-auto w-full px-6 py-6 sm:px-10">
      <div className="flex w-full flex-col items-center justify-between space-y-3 lg:flex-row lg:gap-4 lg:space-y-0">
        <NavLink
          className="flex shrink-0 items-center text-2xl font-bold text-indigo-500 no-underline hover:no-underline lg:text-4xl"
          to="/"
        >
          <img src={logo} className="mr-3 h-16 w-16" alt="" />
          <h1>每天背会儿单词</h1>
        </NavLink>
        <nav
          aria-label="练习工具栏"
          className="my-card on element flex h-[4.25rem] w-max min-w-0 max-w-full items-center justify-end gap-2 rounded-xl bg-white px-3 transition-colors duration-300 dark:bg-gray-800 sm:gap-3 sm:px-4"
        >
          {children}
        </nav>
      </div>
    </header>
  )
}

export default Header
