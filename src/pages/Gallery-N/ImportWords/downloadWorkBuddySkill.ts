import { createWorkBuddyInstallation } from './workBuddyRelay'
import type { WorkBuddyConnection } from './workBuddyRelay'
import { saveAs } from 'file-saver'

export async function downloadWorkBuddySkill(connection: WorkBuddyConnection) {
  const [{ unzipSync, zipSync, strToU8 }, template] = await Promise.all([
    import('fflate'),
    fetch(import.meta.env.BASE_URL + 'workbuddy-word-import.zip'),
  ])
  if (!template.ok) throw new Error('Skill 下载暂时不可用，请重试。')
  const files = unzipSync(new Uint8Array(await template.arrayBuffer()))
  if (!files['workbuddy-word-import/SKILL.md'] || !files['workbuddy-word-import/scripts/import_words.py']) {
    throw new Error('Skill 安装包不完整，请重试。')
  }
  const { ticket } = await createWorkBuddyInstallation(connection)
  const site = new URL(window.location.pathname, window.location.origin)
  site.searchParams.set('source', 'workbuddy')
  files['workbuddy-word-import/references/'] = new Uint8Array(0)
  files['workbuddy-word-import/references/install.json'] = strToU8(
    JSON.stringify({ endpoint: connection.relay + '/' + connection.id, site: site.href, ticket }),
  )
  const zip = zipSync(files)
  saveAs(new Blob([zip], { type: 'application/zip' }), 'workbuddy-word-import.zip')
}
