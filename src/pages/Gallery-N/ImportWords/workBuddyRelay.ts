import { readStoredSession } from '@/utils/auth'

const configuredRelay = import.meta.env.VITE_WORKBUDDY_RELAY_URL?.trim().replace(/\/+$/, '')
export const usesLocalWorkBuddyRelay = import.meta.env.DEV && !configuredRelay
const relay = configuredRelay || (usesLocalWorkBuddyRelay ? 'http://127.0.0.1:8787/api/workbuddy' : '')
export const workBuddyAvailable = Boolean(relay)

export type WorkBuddyConnection = { id: string; browserToken: string; relay: string }
export type WorkBuddyAuthorization = { id: string; linkToken: string }
export type WorkBuddyReceipt = { id: string; connectionId: string }
export type IncomingWordSet = WorkBuddyReceipt & {
  name: string
  words: { word: string; translation: string; note: string }[]
}

function storageKey(userId = readStoredSession()?.id ?? '') {
  return `qwerty-workbuddy-connection:${userId}`
}

function readConnections(key: string): WorkBuddyConnection[] {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    return (Array.isArray(saved) ? saved : [saved]).filter(
      (item) => typeof item?.relay === 'string' && typeof item.id === 'string' && typeof item.browserToken === 'string',
    )
  } catch {
    return []
  }
}

function availableConnections(key: string) {
  return readConnections(key).filter((connection) => connection.relay === relay)
}

export function readWorkBuddyConnections() {
  const own = availableConnections(storageKey())
  const unclaimed = readStoredSession() ? availableConnections(storageKey('')) : []
  return [...own, ...unclaimed.filter(({ id }) => !own.some((connection) => connection.id === id))]
}

export function claimWorkBuddyConnections() {
  const user = readStoredSession()
  if (!user || !availableConnections(storageKey('')).length) return
  const key = storageKey(user.id)
  const otherRelays = readConnections(key).filter((connection) => connection.relay !== relay)
  localStorage.setItem(key, JSON.stringify([...otherRelays, ...readWorkBuddyConnections()]))
  const remaining = readConnections(storageKey('')).filter((connection) => connection.relay !== relay)
  localStorage.setItem(storageKey(''), JSON.stringify(remaining))
}

class RelayError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

async function request<T>(path: string, method: string, token?: string, body?: object): Promise<T> {
  let response: Response
  try {
    response = await fetch(relay + path, {
      method,
      headers: { ...(token && { Authorization: 'Bearer ' + token }), ...(body && { 'Content-Type': 'application/json' }) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(7000),
    })
  } catch {
    throw new Error('暂时连不上 WorkBuddy 词单接收服务，请稍后重试。')
  }
  const result = await response.json()
  if (!response.ok) throw new RelayError(result.error || 'WorkBuddy 导入服务请求失败。', response.status)
  return result
}

const approvalLinkKey = 'qwerty-workbuddy-approval-link'

export function readWorkBuddyAuthorization(): WorkBuddyAuthorization | undefined {
  try {
    const hash = sessionStorage.getItem(approvalLinkKey) ?? ''
    const match = /^#workbuddy-authorize=([a-f0-9-]{36})[.]([a-f0-9]{48})$/.exec(hash)
    if (match) return { id: match[1], linkToken: match[2] }
  } catch {
    // The ordinary import page remains available if session storage is disabled.
  }
}

export function clearWorkBuddyAuthorization() {
  sessionStorage.removeItem(approvalLinkKey)
}

function newBrowserToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function rememberConnection(key: string, connection: WorkBuddyConnection) {
  const others = readConnections(key).filter((item) => item.id !== connection.id)
  localStorage.setItem(key, JSON.stringify([...others, connection]))
}

export async function authorizeWorkBuddyInBrowser(): Promise<WorkBuddyConnection> {
  const key = storageKey()
  const pendingKey = key + ':browser-approval'
  const connection = availableConnections(pendingKey)[0] ?? { id: crypto.randomUUID(), browserToken: newBrowserToken(), relay }
  localStorage.setItem(pendingKey, JSON.stringify(connection))
  await request(`/${connection.id}/authorize-browser`, 'POST', connection.browserToken)
  rememberConnection(key, connection)
  localStorage.removeItem(pendingKey)
  return connection
}

export async function approveWorkBuddy({ id, linkToken }: WorkBuddyAuthorization): Promise<WorkBuddyConnection> {
  const known = readWorkBuddyConnections().find((connection) => connection.id === id)
  if (known) return known
  const key = storageKey()
  const pendingKey = key + ':approval:' + id
  let browserToken = sessionStorage.getItem(pendingKey)
  if (!browserToken) {
    browserToken = newBrowserToken()
    sessionStorage.setItem(pendingKey, browserToken)
  }
  await request(`/${id}/approve`, 'POST', linkToken, { browserToken })
  const connection = { id, browserToken, relay }
  rememberConnection(key, connection)
  sessionStorage.removeItem(pendingKey)
  return connection
}

export function createWorkBuddyInstallation(connection: WorkBuddyConnection) {
  return request<{ ticket: string }>(`/${connection.id}/installation`, 'POST', connection.browserToken)
}

export async function readWorkBuddyInbox(connection: WorkBuddyConnection, includeDrafts: boolean) {
  try {
    const inbox = await request<{ connected: boolean; drafts?: Omit<IncomingWordSet, 'connectionId'>[] }>(
      `/${connection.id}/${includeDrafts ? 'drafts' : 'status'}`,
      'GET',
      connection.browserToken,
    )
    return { connected: inbox.connected, drafts: (inbox.drafts ?? []).map((draft) => ({ ...draft, connectionId: connection.id })) }
  } catch (error) {
    if (error instanceof RelayError && (error.status === 401 || error.status === 404)) return { connected: false, drafts: [] }
    throw error
  }
}

export async function acknowledgeWorkBuddyDrafts(receipts: WorkBuddyReceipt[]) {
  const connections = new Map(readWorkBuddyConnections().map((connection) => [connection.id, connection]))
  await Promise.all(
    receipts.map(({ id, connectionId }) => {
      const connection = connections.get(connectionId)
      return connection && request(`/${connection.id}/drafts/${id}`, 'DELETE', connection.browserToken)
    }),
  )
}
