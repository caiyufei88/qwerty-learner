import type { DraftWord } from './vocabulary'
import { isValidWordName } from './vocabulary'
import type { WorkBuddyReceipt } from './workBuddyRelay'

export type DraftRow = DraftWord & { id: string; source?: string; note?: string }
export type DraftSet = { id: string; name: string; rows: DraftRow[]; receipt?: WorkBuddyReceipt }

export function invalidWord(row: DraftRow) {
  return Boolean((row.name.trim() || row.translation.trim() || row.note) && !isValidWordName(row.name))
}
