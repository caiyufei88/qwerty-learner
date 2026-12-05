import { db } from '.'
import { getCurrentDate, recordDataAction } from '..'
import { dailyPlanDb } from '@/pages/Typing/components/DailyPlan/progress'
import { defaultWordBooksVersion, installDefaultWordBooks, localWordBooksDb } from '@/utils/localWordBooks'
import Dexie from 'dexie'

const backupFormat = 'qwerty-learner-backup'
const backupVersion = 1
const databases: Dexie[] = [db, dailyPlanDb, localWordBooksDb]

type SetProgress = (percent: number) => void

const invalidBackup = '备份文件缺少数据或格式不正确。'
const unsupportedBackup = '这份备份需要更新版本的应用。'

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validateDatabaseDump(database: Dexie, dump: unknown, legacy = false) {
  if (!isObject(dump) || dump.formatName !== 'dexie' || dump.formatVersion !== 1 || !isObject(dump.data)) {
    throw new Error(invalidBackup)
  }

  const { databaseName, databaseVersion, tables, data } = dump.data
  if (
    databaseName !== database.name ||
    typeof databaseVersion !== 'number' ||
    !Number.isFinite(databaseVersion) ||
    databaseVersion <= 0 ||
    !Array.isArray(tables) ||
    !Array.isArray(data) ||
    tables.length !== data.length ||
    !tables.length
  ) {
    throw new Error(invalidBackup)
  }
  if (databaseVersion > database.verno) throw new Error(unsupportedBackup)

  const targetTables = new Map(database.tables.map((table) => [table.name, table.schema.primKey.src]))
  const backedUpTables = new Map<string, number>()
  for (const table of tables) {
    if (
      !isObject(table) ||
      typeof table.name !== 'string' ||
      typeof table.schema !== 'string' ||
      typeof table.rowCount !== 'number' ||
      !Number.isSafeInteger(table.rowCount) ||
      table.rowCount < 0 ||
      !targetTables.has(table.name) ||
      backedUpTables.has(table.name) ||
      targetTables.get(table.name) !== table.schema.split(',')[0]
    ) {
      throw new Error(invalidBackup)
    }
    backedUpTables.set(table.name, table.rowCount)
  }

  if (legacy && (!backedUpTables.has('wordRecords') || !backedUpTables.has('chapterRecords'))) throw new Error(invalidBackup)
  if (!legacy && databaseVersion === database.verno && backedUpTables.size !== targetTables.size) throw new Error(invalidBackup)

  for (const table of data) {
    if (
      !isObject(table) ||
      typeof table.tableName !== 'string' ||
      table.inbound !== true ||
      !Array.isArray(table.rows) ||
      backedUpTables.get(table.tableName) !== table.rows.length
    ) {
      throw new Error(invalidBackup)
    }
    backedUpTables.delete(table.tableName)
  }
  return databaseVersion
}

function getRestoreSources(backup: unknown) {
  if (!isObject(backup)) throw new Error(invalidBackup)
  if (backup.formatName === 'dexie') {
    const version = validateDatabaseDump(db, backup, true)
    return [{ database: db, version, blob: new Blob([JSON.stringify(backup)]) }]
  }
  if (backup.formatName !== backupFormat) throw new Error(invalidBackup)
  if (backup.formatVersion !== backupVersion) throw new Error(unsupportedBackup)

  const contents = backup.databases
  if (!isObject(contents)) throw new Error(invalidBackup)
  return databases.map((database) => {
    const dump = contents[database.name]
    const version = validateDatabaseDump(database, dump)
    return { database, version, blob: new Blob([JSON.stringify(dump)]) }
  })
}

function withBackupLock<T>(run: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request('qwerty-learner-data-backup', run) : run()
}

async function recordBackupAction(type: 'import' | 'export', size: number) {
  const [wordCount, chapterCount] = await Promise.all([db.wordRecords.count(), db.chapterRecords.count()])
  recordDataAction({ type, size, wordCount, chapterCount })
}

export function exportDatabase(setProgress: SetProgress) {
  return withBackupLock(async () => {
    const [pako, { saveAs }, { exportDB }] = await Promise.all([import('pako'), import('file-saver'), import('dexie-export-import')])
    const snapshots: Record<string, unknown> = {}
    let exported = 0
    for (const database of databases) {
      const dump = await exportDB(database)
      snapshots[database.name] = JSON.parse(await dump.text())
      exported++
      setProgress(Math.round((exported / databases.length) * 90))
    }

    const json = JSON.stringify({ formatName: backupFormat, formatVersion: backupVersion, databases: snapshots })
    const compressed = new Blob([pako.gzip(json)], { type: 'application/gzip' })
    saveAs(compressed, `Qwerty-Learner-User-Data-${getCurrentDate()}.gz`)
    void recordBackupAction('export', compressed.size).catch(console.error)
    setProgress(100)
  })
}

async function readTables(database: Dexie) {
  return database.transaction('r', database.tables, async () => {
    const entries = await Promise.all(database.tables.map(async (table) => [table.name, await table.toArray()] as const))
    return Object.fromEntries(entries)
  })
}

async function replaceTables(database: Dexie, contents: Record<string, unknown[]>) {
  await database.transaction('rw', database.tables, async () => {
    await Promise.all(
      database.tables.map(async (table) => {
        await table.clear()
        await table.bulkAdd(contents[table.name])
      }),
    )
  })
}

export function importDatabase(file: File, setProgress: SetProgress) {
  return withBackupLock(async () => {
    const [pako, { importInto }] = await Promise.all([import('pako'), import('dexie-export-import')])
    let backup: unknown
    try {
      backup = JSON.parse(pako.ungzip(await file.arrayBuffer(), { to: 'string' }))
    } catch {
      throw new Error('无法读取备份文件，请选择应用导出的 .gz 文件。')
    }

    const sources = getRestoreSources(backup)
    const prepared = []
    try {
      for (const { database, version, blob } of sources) {
        // Decode legacy Dexie values and check keys away from the live data.
        const staging = new Dexie(`QwertyLearnerRestore-${crypto.randomUUID()}`)
        staging
          .version(database.verno)
          .stores(
            Object.fromEntries(
              database.tables.map(({ name, schema }) => [name, [schema.primKey.src, ...schema.indexes.map(({ src }) => src)].join(',')]),
            ),
          )
        try {
          await importInto(staging, blob, { acceptNameDiff: true, acceptVersionDiff: true })
          if (database === localWordBooksDb && version < defaultWordBooksVersion) {
            await staging.transaction('rw', staging.tables, (transaction) => installDefaultWordBooks(transaction))
          }
          prepared.push({ database, contents: await readTables(staging) })
        } finally {
          await staging.delete()
        }
        setProgress(Math.round((prepared.length / sources.length) * 45))
      }
    } catch (error) {
      throw new Error('导入失败，原有数据已保留。', { cause: error })
    }

    // IndexedDB transactions only cover one database. Keep prior contents so
    // committed databases can be rolled back if a later one fails.
    const originals = await Promise.all(prepared.map(({ database }) => readTables(database)))
    let restoredCount = 0
    try {
      for (const { database, contents } of prepared) {
        await replaceTables(database, contents)
        restoredCount++
        setProgress(45 + Math.round((restoredCount / prepared.length) * 50))
      }
    } catch (error) {
      const rollbacks = await Promise.allSettled(
        prepared.slice(0, restoredCount).map(({ database }, index) => replaceTables(database, originals[index])),
      )
      if (rollbacks.some(({ status }) => status === 'rejected')) {
        throw new Error('导入中断，部分原有数据未能还原。请保留备份文件。', { cause: error })
      }
      throw new Error('导入失败，原有数据已保留。', { cause: error })
    }

    void recordBackupAction('import', file.size).catch(console.error)
    setProgress(100)
  })
}
