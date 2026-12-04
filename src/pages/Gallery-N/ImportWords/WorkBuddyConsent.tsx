import { approveWorkBuddy, authorizeWorkBuddyInBrowser, clearWorkBuddyAuthorization, readWorkBuddyAuthorization } from './workBuddyRelay'
import type { WorkBuddyConnection } from './workBuddyRelay'
import { readStoredSession } from '@/utils/auth'
import { useEffect, useState } from 'react'

type Props = { connectedIds: string[]; checking: boolean; onApproved: (connection: WorkBuddyConnection) => void }
const primary = 'rounded-md bg-indigo-600 px-3 py-2 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50'
const secondary =
  'rounded-md border border-indigo-200 px-3 py-2 font-medium text-indigo-700 hover:border-indigo-400 disabled:opacity-50 dark:border-indigo-800 dark:text-indigo-200'

export default function WorkBuddyConsent({ connectedIds, checking, onApproved }: Props) {
  const [authorization, setAuthorization] = useState(readWorkBuddyAuthorization)
  const [busy, setBusy] = useState(false)
  const [approved, setApproved] = useState(false)
  const [error, setError] = useState('')
  const user = readStoredSession()
  const existingApproval = Boolean(authorization && connectedIds.includes(authorization.id))

  function closeRequest() {
    clearWorkBuddyAuthorization()
    setAuthorization(undefined)
  }

  useEffect(() => {
    if (existingApproval) closeRequest()
  }, [existingApproval])

  useEffect(() => {
    function showAuthorization() {
      setAuthorization(readWorkBuddyAuthorization())
      setApproved(false)
      setError('')
    }
    window.addEventListener('workbuddy-authorization', showAuthorization)
    return () => window.removeEventListener('workbuddy-authorization', showAuthorization)
  }, [])

  async function approve() {
    setBusy(true)
    setError('')
    try {
      const connection = authorization ? await approveWorkBuddy(authorization) : await authorizeWorkBuddyInBrowser()
      closeRequest()
      setApproved(true)
      onApproved(connection)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '暂时无法授权，请重试。')
    } finally {
      setBusy(false)
    }
  }

  if (approved || existingApproval || (!authorization && connectedIds.length > 0)) {
    return (
      <p role="status" className="font-medium text-emerald-700 dark:text-emerald-300">
        您已经授权
      </p>
    )
  }
  if (checking) return null

  return (
    <div className="space-y-2">
      <p className="text-slate-600 dark:text-slate-400">只需要授权一次。</p>
      {authorization ? (
        <>
          <p className="leading-relaxed text-slate-600 dark:text-slate-400">
            允许 WorkBuddy 把词单送到这个浏览器。{user ? `由「${user.name}」核对并保存。` : '登录后可以核对和保存。'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={approve} className={primary}>
              允许导入
            </button>
            <button type="button" disabled={busy} onClick={closeRequest} className={secondary}>
              取消
            </button>
          </div>
        </>
      ) : (
        <button type="button" className={primary} disabled={busy} onClick={approve}>
          {busy ? '正在授权…' : '授权'}
        </button>
      )}
      {error && (
        <p role="alert" className="text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}
    </div>
  )
}
