import WorkBuddyInbox from './WorkBuddyInbox'
import AuthPage from '@/components/Auth'
import { Link, useSearchParams } from 'react-router-dom'

export default function WorkBuddyGuestPage() {
  const [params] = useSearchParams()
  if (params.get('source') !== 'workbuddy' || params.get('sign-in') === '1') return <AuthPage />

  return (
    <main className="min-h-screen bg-indigo-50/40 px-5 py-10 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-8">
      <div className="mx-auto max-w-xl">
        <h1 className="mb-5 text-3xl font-bold tracking-tight sm:text-4xl">导入单词</h1>
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <h2 className="text-lg font-semibold">WorkBuddy</h2>
          <WorkBuddyInbox />
          <Link
            to="?source=workbuddy&sign-in=1"
            className="inline-block text-sm font-medium text-indigo-700 underline-offset-4 hover:underline dark:text-indigo-300"
          >
            登录后核对和保存词单
          </Link>
        </section>
      </div>
    </main>
  )
}
