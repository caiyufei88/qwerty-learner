import WorkBuddyConsent from './WorkBuddyConsent'
import { downloadWorkBuddySkill } from './downloadWorkBuddySkill'
import type { IncomingWordSet, WorkBuddyConnection } from './workBuddyRelay'
import {
  claimWorkBuddyConnections,
  readWorkBuddyConnections,
  readWorkBuddyInbox,
  usesLocalWorkBuddyRelay,
  workBuddyAvailable,
} from './workBuddyRelay'
import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'

type Props = { onDrafts?: (drafts: IncomingWordSet[], initial: boolean) => void }
const secondary =
  'inline-block rounded-md border border-slate-300 px-3 py-2 font-medium text-slate-700 hover:border-indigo-400 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-200'
const heading = 'mb-2 font-semibold text-slate-900 dark:text-slate-100'
const noConnections: string[] = []
const skillInstalledKey = 'qwerty-workbuddy-skill-installed'
const checkFailed = usesLocalWorkBuddyRelay
  ? '暂时无法检查 WorkBuddy 授权。请重新启动本地应用，再点重试。'
  : '暂时无法检查 WorkBuddy 授权，请稍后重试。'

function readSkillInstalled() {
  try {
    return localStorage.getItem(skillInstalledKey) === 'true'
  } catch {
    return false
  }
}

export default function WorkBuddyInbox({ onDrafts }: Props) {
  const [connections, setConnections] = useState(readWorkBuddyConnections)
  const [justAuthorized, setJustAuthorized] = useState<WorkBuddyConnection>()
  const [skillInstalled, setSkillInstalled] = useState(readSkillInstalled)
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState('')
  const [message, setMessage] = useState('')
  const canReadInbox = Boolean(onDrafts)
  const { data, error, isValidating, mutate } = useSWR(
    connections.length ? ['workbuddy-inbox', canReadInbox, ...connections.map(({ id }) => id)] : null,
    async () => {
      const results = await Promise.allSettled(connections.map((connection) => readWorkBuddyInbox(connection, canReadInbox)))
      const available = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
      const connectedIds = connections.flatMap(({ id }, index) => {
        const result = results[index]
        return result.status === 'fulfilled' && result.value.connected ? [id] : []
      })
      const failure = results.find((result) => result.status === 'rejected')
      if (!connectedIds.length && failure?.status === 'rejected') throw failure.reason
      return { connectedIds, drafts: available.flatMap((inbox) => inbox.drafts) }
    },
    { refreshInterval: canReadInbox ? 7500 : 0, errorRetryInterval: 15000 },
  )
  const latestConnection = data ? [...connections].reverse().find(({ id }) => data.connectedIds.includes(id)) : justAuthorized
  const setupComplete = Boolean(latestConnection && skillInstalled)

  function onApproved(connection: WorkBuddyConnection) {
    setJustAuthorized(connection)
    setConnections(readWorkBuddyConnections())
    setDownloadError('')
  }

  function confirmSkillInstalled() {
    setSkillInstalled(true)
    try {
      localStorage.setItem(skillInstalledKey, 'true')
    } catch {
      setMessage('已记住本次安装状态，但浏览器不允许长期保存。')
    }
  }

  async function download() {
    if (downloading) return
    setDownloadError('')
    const connection = latestConnection ?? (!data ? connections[connections.length - 1] : undefined)
    if (!connection) {
      setDownloadError(workBuddyAvailable ? '请先在第一步授权，再下载个人安装包。' : '词单接收服务尚未配置，暂时无法生成个人安装包。')
      return
    }
    setDownloading(true)
    try {
      await downloadWorkBuddySkill(connection)
    } catch (reason) {
      setDownloadError(reason instanceof Error ? reason.message : '无法下载 Skill，请重试。')
    } finally {
      setDownloading(false)
    }
  }

  useEffect(() => {
    if (!canReadInbox) return
    try {
      claimWorkBuddyConnections()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '无法保存 WorkBuddy 授权到当前账户。')
    }
  }, [canReadInbox])

  const firstFetchDone = useRef(false)

  useEffect(() => {
    if (!data) return
    const initial = !firstFetchDone.current
    firstFetchDone.current = true
    if (data.drafts.length) onDrafts?.(data.drafts, initial)
  }, [data, onDrafts])

  const authorizationStep = (
    <li className="pb-4">
      <h3 className={heading}>第一步 授权</h3>
      {workBuddyAvailable ? (
        <WorkBuddyConsent
          checking={connections.length > 0 && !data}
          connectedIds={data?.connectedIds ?? noConnections}
          onApproved={onApproved}
        />
      ) : (
        <p className="text-slate-600 dark:text-slate-400">词单接收服务尚未配置。</p>
      )}
      {(message || error || (isValidating && !data)) && (
        <div className="mt-2 text-slate-600 dark:text-slate-300">
          <p role="status">{message || (isValidating ? '正在检查 WorkBuddy 授权…' : checkFailed)}</p>
          {error && !isValidating && canReadInbox && <p>也可以用「粘贴词单」或「CSV」继续导入。</p>}
          {error && (
            <button
              type="button"
              className="mt-1 font-medium text-indigo-700 underline disabled:opacity-50 dark:text-indigo-300"
              disabled={isValidating}
              onClick={() => void mutate()}
            >
              重试
            </button>
          )}
        </div>
      )}
    </li>
  )

  const skillStep = (
    <li className="py-4">
      <h3 className={heading}>第二步 下载或更新 Skill</h3>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={downloading} className={secondary} onClick={download}>
          {downloading ? '正在准备安装包…' : '下载 WorkBuddy Skill'}
        </button>
        {latestConnection && !skillInstalled && (
          <button type="button" className={secondary} onClick={confirmSkillInstalled}>
            我已完成安装
          </button>
        )}
      </div>
      <p className="mt-2 leading-relaxed text-slate-600 dark:text-slate-400">
        {skillInstalled
          ? 'Skill 已安装，无需重复安装；需要更新时可重新下载。'
          : latestConnection
          ? '在 WorkBuddy 选择「添加技能 → 上传技能」，导入这个个人安装包。安装后点击「我已完成安装」。请勿转发。'
          : '先在第一步授权，即可下载个人安装包。'}
      </p>
      {downloadError && (
        <p role="alert" className="mt-2 text-rose-700 dark:text-rose-300">
          {downloadError}
        </p>
      )}
    </li>
  )

  const uploadStep = (
    <li
      aria-current={setupComplete ? 'step' : undefined}
      className={`mt-4 rounded-xl border p-4 ${
        setupComplete
          ? 'border-indigo-500 bg-indigo-100 dark:border-indigo-500 dark:bg-indigo-950/60'
          : 'border-slate-200 dark:border-slate-700'
      }`}
    >
      <h3 className={heading}>第三步 在 WorkBuddy 上传并解析</h3>
      <p className="leading-relaxed text-slate-600 dark:text-slate-400">
        上传单词图片或文件，选择「每天背会儿单词」Skill，按回车发送。词单会自动送到这里，回到本页核对后再确认保存。
      </p>
      {!setupComplete && (
        <p className="mt-2 leading-relaxed text-indigo-700 dark:text-indigo-300">
          如果您已经完成授权并安装 Skill，无需重复前两步，直接从第三步开始。
        </p>
      )}
    </li>
  )

  return (
    <div className="text-sm">
      {setupComplete ? (
        <>
          <details className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700">
            <summary className="cursor-pointer font-medium text-emerald-700 dark:text-emerald-300">已授权，查看连接状态</summary>
            <ol aria-label="WorkBuddy 设置步骤" className="mt-3 divide-y divide-slate-200 dark:divide-slate-700">
              {authorizationStep}
            </ol>
          </details>
          <ol start={2} aria-label="WorkBuddy 下载与上传步骤">
            {skillStep}
            {uploadStep}
          </ol>
        </>
      ) : (
        <ol aria-label="WorkBuddy 导入步骤" className="divide-y divide-slate-200 dark:divide-slate-700">
          {authorizationStep}
          {skillStep}
          {uploadStep}
        </ol>
      )}
    </div>
  )
}
