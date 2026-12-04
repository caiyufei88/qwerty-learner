import { DurableObject } from 'cloudflare:workers'

const prefix = '/api/workbuddy/'
const minute = 60_000
const day = 24 * 60 * minute
const maxBodyBytes = 96 * 1024
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const validSecret = /^[a-f0-9]{48}$/

function secret() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function fail(status, error) {
  return Response.json({ error }, { status })
}

async function readSubmission(request) {
  if (!request.body || request.headers.get('content-type')?.split(';')[0] !== 'application/json') return null
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let text = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBodyBytes) {
        void reader.cancel()
        return null
      }
      text += decoder.decode(value, { stream: true })
    }
    return JSON.parse(text + decoder.decode())
  } catch {
    return null
  } finally {
    reader.releaseLock()
  }
}

function readWords(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 200) return null
  const words = []
  for (const row of rows) {
    if (!row || typeof row.word !== 'string' || typeof row.translation !== 'string') return null
    const word = row.word.normalize('NFKC').trim().replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/\s+/g, ' ')
    const translation = row.translation.trim()
    const note = row.note ?? ''
    if (typeof note !== 'string' || note.length > 160 || translation.length > 600 || word.length > 120) return null
    if (!/^[a-z]+(?:[ '-][a-z]+)*$/i.test(word) && (word || !note.trim())) return null
    words.push({ word, translation, note: note.trim() })
  }
  return words.some(({ word }) => word) ? words : null
}

export class WordInbox extends DurableObject {
  scheduleCleanup(state) {
    const linkExpires = state.approval?.linkToken ? state.approval.expires : Infinity
    const nextCleanup = Math.min(
      linkExpires,
      ...state.entries.map((entry) => entry.expires),
      ...(state.installations ?? []).map((installation) => installation.expires),
    )
    if (Number.isFinite(nextCleanup)) return this.ctx.storage.setAlarm(nextCleanup)
  }

  async fetch(request) {
    const { pathname } = new URL(request.url)
    const [id, action, draftId] = pathname.slice(prefix.length).split('/')
    const method = request.method
    const now = Date.now()
    const auth = request.headers.get('authorization')

    if (action === 'create' && method === 'POST') {
      const expires = now + 10 * minute
      const approval = { linkToken: secret(), claimToken: secret(), expires }
      this.ctx.storage.kv.put('inbox', { approval, expires, entries: [] })
      await this.ctx.storage.setAlarm(expires)
      return Response.json({ id, ...approval }, { status: 201 })
    }

    if (action === 'authorize-browser' && method === 'POST') {
      const browserToken = auth?.startsWith('Bearer ') ? auth.slice(7) : ''
      if (!validSecret.test(browserToken)) return fail(400, '网页授权请求不完整。')
      const current = this.ctx.storage.kv.get('inbox')
      if (current && current.browserToken !== browserToken) return fail(409, '该授权请求已被使用。')
      if (!current) this.ctx.storage.kv.put('inbox', { browserToken, agentToken: secret(), entries: [] })
      return Response.json({ id }, { status: current ? 200 : 201 })
    }

    const body = method === 'POST' && ['drafts', 'approve', 'claim-installation'].includes(action) ? await readSubmission(request) : null
    const state = this.ctx.storage.kv.get('inbox')
    if (!state || (!state.agentToken && state.expires <= now)) return fail(404, '授权已失效，请在单词导入页重新授权。')
    state.entries = state.entries.filter((entry) => entry.expires > now)
    state.installations = (state.installations ?? []).filter((installation) => installation.expires > now)

    if (action === 'claim-installation' && method === 'POST') {
      const installation = state.installations.find((item) => auth === 'Bearer ' + item.ticket)
      if (!state.agentToken || !installation) return fail(404, '安装包的连接已过期，请在导入页重新下载。')
      const device = body?.device
      if (typeof device !== 'string' || !validSecret.test(device)) return fail(400, '本次安装请求不完整。')
      if (installation.device && installation.device !== device) return fail(409, '此安装包已在另一处使用，请在导入页重新下载。')
      if (!installation.device) {
        installation.device = device
        this.ctx.storage.kv.put('inbox', state)
      }
      return Response.json({ agentToken: state.agentToken })
    }

    if (action === 'approve' && method === 'POST') {
      const approval = state.approval
      if (!approval || approval.expires <= now || auth !== 'Bearer ' + approval.linkToken) return fail(404, '授权链接无效或已过期。')
      const browserToken = body?.browserToken
      if (typeof browserToken !== 'string' || !validSecret.test(browserToken)) return fail(400, '授权确认请求不完整。')
      if (state.browserToken && state.browserToken !== browserToken) return fail(409, '此链接已授权给另一个浏览器。')
      if (!state.browserToken) {
        state.browserToken = browserToken
        state.agentToken = secret()
        delete state.expires
        this.ctx.storage.kv.put('inbox', state)
      }
      return Response.json({ id })
    }

    if (action === 'token' && method === 'POST') {
      if (state.agentToken && auth === 'Bearer ' + state.agentToken) {
        if (state.approval?.claimToken) {
          delete state.approval.claimToken
          this.ctx.storage.kv.put('inbox', state)
        }
        return Response.json({ status: 'approved' })
      }
      const approval = state.approval
      if (!approval?.claimToken || auth !== 'Bearer ' + approval.claimToken || (!state.agentToken && approval.expires <= now)) {
        return fail(404, '授权请求已过期。')
      }
      if (!state.agentToken) return Response.json({ status: 'pending' }, { status: 202 })
      return Response.json({ status: 'approved', agentToken: state.agentToken })
    }

    if (action === 'drafts' && method === 'POST') {
      if (!state.agentToken || auth !== 'Bearer ' + state.agentToken) return fail(401, '请先在网页连接 WorkBuddy。')
      const key = body?.requestId
      const name = typeof body?.name === 'string' ? body.name.trim() : ''
      const words = readWords(body?.words)
      if (typeof key !== 'string' || !/^[0-9a-f]{64}$/.test(key) || !name || name.length > 80 || !words) {
        return fail(400, '词单格式有误，每批需要 1–200 行和至少一个有效英文词。')
      }
      const prior = state.entries.find((entry) => entry.key === key)
      if (prior) return Response.json({ id: prior.id, count: prior.count, duplicate: true })
      if (state.entries.filter((entry) => entry.draft).length >= 10 || state.entries.length >= 150) {
        return fail(409, '导入队列已满，请先打开网页处理待导入词单。')
      }
      const draft = { id: crypto.randomUUID(), name, words }
      state.entries.push({ key, id: draft.id, count: words.length, draft, expires: now + 2 * day })
      if (state.approval?.claimToken) delete state.approval.claimToken
      this.ctx.storage.kv.put('inbox', state)
      await this.scheduleCleanup(state)
      return Response.json({ id: draft.id, count: words.length }, { status: 201 })
    }

    if (!state.browserToken || auth !== 'Bearer ' + state.browserToken) return fail(401, '无权读取此导入连接。')
    if (action === 'installation' && method === 'POST') {
      if (!state.agentToken) return fail(409, '请先在网页点授权。')
      const installation = { ticket: secret(), expires: now + 7 * day }
      state.installations = [...state.installations.slice(-7), installation]
      this.ctx.storage.kv.put('inbox', state)
      await this.scheduleCleanup(state)
      return Response.json({ ticket: installation.ticket }, { status: 201 })
    }
    if (action === 'status' && method === 'GET') return Response.json({ connected: Boolean(state.agentToken) })
    if (action === 'drafts' && method === 'GET') {
      return Response.json({
        connected: Boolean(state.agentToken),
        drafts: state.entries.flatMap((entry) => (entry.draft ? [entry.draft] : [])),
      })
    }
    if (action === 'drafts' && method === 'DELETE') {
      const entry = state.entries.find((item) => item.id === draftId)
      if (entry?.draft) {
        delete entry.draft
        this.ctx.storage.kv.put('inbox', state)
      }
      return Response.json({ ok: true })
    }
    if (!action && method === 'DELETE') {
      this.ctx.storage.kv.delete('inbox')
      await this.ctx.storage.deleteAlarm()
      return Response.json({ ok: true })
    }
    return fail(404, '未找到该接口。')
  }

  async alarm() {
    const state = this.ctx.storage.kv.get('inbox')
    const now = Date.now()
    if (!state || (!state.agentToken && state.expires <= now)) {
      this.ctx.storage.kv.delete('inbox')
      return
    }
    state.entries = state.entries.filter((entry) => entry.expires > now)
    state.installations = (state.installations ?? []).filter((installation) => installation.expires > now)
    if (state.approval?.expires <= now) {
      delete state.approval.linkToken
      if (!state.approval.claimToken) delete state.approval
    }
    this.ctx.storage.kv.put('inbox', state)
    await this.scheduleCleanup(state)
  }
}

export default {
  async fetch(request, env) {
    const { pathname, hostname } = new URL(request.url)
    if (!pathname.startsWith(prefix)) return fail(404, '未找到该接口。')
    const origin = request.headers.get('origin')
    const local = hostname === '127.0.0.1' || hostname === 'localhost'
    const allowed = !origin || origin === env.BROWSER_ORIGIN || (local && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))
    if (!allowed) return fail(403, '网页来源不受支持。')
    const headers = {
      'Cache-Control': 'no-store',
      Vary: 'Origin',
      ...(origin && { 'Access-Control-Allow-Origin': origin }),
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...headers,
          'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        },
      })
    }

    let response
    const [id, action, draftId, ...rest] = pathname.slice(prefix.length).split('/')
    const browserAuthorization = uuid.test(id) && action === 'authorize-browser' && !draftId && !rest.length
    if (((id === 'authorizations' && !action) || browserAuthorization) && request.method === 'POST') {
      const ip = request.headers.get('CF-Connecting-IP') || 'local'
      if (env.AUTHORIZATION_LIMIT && !(await env.AUTHORIZATION_LIMIT.limit({ key: ip })).success) {
        response = fail(429, '授权请求过多，请稍后重试。')
      } else if (browserAuthorization) {
        response = await env.INBOXES.get(env.INBOXES.idFromName(id)).fetch(request)
      } else {
        const newId = crypto.randomUUID()
        const url = new URL(prefix + newId + '/create', request.url)
        const created = await env.INBOXES.get(env.INBOXES.idFromName(newId)).fetch(new Request(url, { method: 'POST' }))
        if (!created.ok) return created
        const { linkToken, claimToken, expires } = await created.json()
        const authorizationUrl = new URL(local ? 'http://127.0.0.1:5173/import-words' : env.BROWSER_URL)
        authorizationUrl.searchParams.set('source', 'workbuddy')
        authorizationUrl.hash = 'workbuddy-authorize=' + newId + '.' + linkToken
        response = Response.json({ id: newId, authorizationUrl: authorizationUrl.href, claimToken, expires }, { status: 201 })
      }
    } else if (
      !rest.length &&
      uuid.test(id) &&
      (!action || ['approve', 'token', 'drafts', 'status', 'installation', 'claim-installation'].includes(action)) &&
      (!draftId || (action === 'drafts' && uuid.test(draftId)))
    ) {
      response = await env.INBOXES.get(env.INBOXES.idFromName(id)).fetch(request)
    } else {
      response = fail(404, '未找到该接口。')
    }
    return new Response(response.body, { status: response.status, headers: { ...Object.fromEntries(response.headers), ...headers } })
  },
}
