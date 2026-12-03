export const AUTH_SESSION_KEY = 'qwerty-learner-current-user'

const ACCOUNTS_KEY = 'qwerty-learner-accounts'
const PASSWORD_ITERATIONS = 120_000

export type AuthUser = {
  id: string
  name: string
}

type StoredAccount = AuthUser & {
  normalizedName: string
  passwordHash: string
  salt: string
  createdAt: string
}

function normalizeName(name: string) {
  return name.trim().toLocaleLowerCase()
}

function validateCredentials(name: string, password: string) {
  const displayName = name.trim()
  if (!displayName) throw new Error('请给自己起一个名字')
  if (displayName.length > 20) throw new Error('名字最多 20 个字符')
  if (password.length < 4 || password.length > 64) throw new Error('密码需要 4–64 个字符')
  return displayName
}

function readAccounts(): StoredAccount[] {
  try {
    const accounts: unknown = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) ?? '[]')
    return Array.isArray(accounts) ? accounts : []
  } catch {
    return []
  }
}

function writeAccounts(accounts: StoredAccount[]) {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts))
  } catch {
    throw new Error('浏览器无法保存账户，请检查是否禁用了本地存储')
  }
}

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function hexToBytes(hex: string) {
  const bytes = new Uint8Array(hex.length / 2)
  for (let index = 0; index < bytes.length; index++) {
    bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16)
  }
  return bytes
}

async function hashPassword(password: string, salt: string) {
  if (!window.crypto?.subtle) throw new Error('当前浏览器不支持安全密码存储，请使用最新版浏览器')

  const encoder = new TextEncoder()
  const key = await window.crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(salt),
      iterations: PASSWORD_ITERATIONS,
      hash: 'SHA-256',
    },
    key,
    256,
  )
  return bytesToHex(new Uint8Array(bits))
}

function hashesMatch(left: string, right: string) {
  if (left.length !== right.length) return false
  let difference = 0
  for (let index = 0; index < left.length; index++) difference |= left.charCodeAt(index) ^ right.charCodeAt(index)
  return difference === 0
}

function saveSession(user: AuthUser) {
  try {
    localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(user))
  } catch {
    throw new Error('浏览器无法保存登录状态，请检查是否禁用了本地存储')
  }
}

export function readStoredSession(): AuthUser | null {
  try {
    const user: unknown = JSON.parse(localStorage.getItem(AUTH_SESSION_KEY) ?? 'null')
    if (
      typeof user === 'object' &&
      user !== null &&
      'id' in user &&
      'name' in user &&
      typeof user.id === 'string' &&
      typeof user.name === 'string'
    ) {
      return { id: user.id, name: user.name }
    }
    return null
  } catch {
    return null
  }
}

export function clearStoredSession() {
  localStorage.removeItem(AUTH_SESSION_KEY)
}

export async function registerAccount(name: string, password: string): Promise<AuthUser> {
  const displayName = validateCredentials(name, password)
  const normalizedName = normalizeName(displayName)
  const accounts = readAccounts()
  if (accounts.some((account) => account.normalizedName === normalizedName)) {
    throw new Error('这个名字已经被使用了，请换一个')
  }

  const salt = bytesToHex(window.crypto.getRandomValues(new Uint8Array(16)))
  const user: AuthUser = {
    id: bytesToHex(window.crypto.getRandomValues(new Uint8Array(16))),
    name: displayName,
  }
  const account: StoredAccount = {
    ...user,
    normalizedName,
    passwordHash: await hashPassword(password, salt),
    salt,
    createdAt: new Date().toISOString(),
  }
  writeAccounts([...accounts, account])
  saveSession(user)
  return user
}

export async function loginAccount(name: string, password: string): Promise<AuthUser> {
  const displayName = validateCredentials(name, password)
  const account = readAccounts().find((candidate) => candidate.normalizedName === normalizeName(displayName))
  if (!account) throw new Error('用户名或密码不正确')

  const passwordHash = await hashPassword(password, account.salt)
  if (!hashesMatch(passwordHash, account.passwordHash)) throw new Error('用户名或密码不正确')

  const user = { id: account.id, name: account.name }
  saveSession(user)
  return user
}
