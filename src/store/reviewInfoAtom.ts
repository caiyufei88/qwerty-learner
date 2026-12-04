import type { ReviewRecord } from '@/utils/db/record'
import { putWordReviewRecord } from '@/utils/db/review-record'
import { atom } from 'jotai'
import { atomWithStorage } from 'jotai/utils'

type TReviewInfoAtomData = {
  isReviewMode: boolean
  reviewRecord: ReviewRecord | undefined
  collection?: 'favorite-words' | 'error-book'
}

export function reviewInfoAtom(initialValue: TReviewInfoAtomData) {
  const storageAtom = atomWithStorage('reviewModeInfo', initialValue)
  const collectionAtom = atom<TReviewInfoAtomData | undefined>(undefined)

  return atom(
    (get) => {
      const stored = get(storageAtom)
      return get(collectionAtom) ?? stored
    },
    (get, set, updater: TReviewInfoAtomData | ((oldValue: TReviewInfoAtomData) => TReviewInfoAtomData)) => {
      const oldValue = get(collectionAtom) ?? get(storageAtom)
      const newValue = typeof updater === 'function' ? updater(oldValue) : updater
      if (newValue === oldValue) return

      // Collection reviews use a snapshot of the list for the current practice session.
      if (newValue.collection && newValue.isReviewMode) {
        set(collectionAtom, newValue)
        const stored = get(storageAtom)
        if (stored.isReviewMode) set(storageAtom, { ...stored, isReviewMode: false })
        return
      }
      if (oldValue.collection) set(collectionAtom, undefined)
      if (newValue.collection) return

      // update reviewRecord to indexdb
      if (newValue.reviewRecord?.id) {
        putWordReviewRecord(newValue.reviewRecord)
      }
      set(storageAtom, newValue)
    },
  )
}
