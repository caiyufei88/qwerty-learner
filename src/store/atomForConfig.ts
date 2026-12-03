import type { WritableAtom } from 'jotai'
import { atom } from 'jotai'
import { atomWithStorage } from 'jotai/utils'
import type { RESET } from 'jotai/vanilla/utils/constants'

type SetStateActionWithReset<Value> = Value | typeof RESET | ((prev: Value) => Value | typeof RESET)

export default function atomForConfig<T extends Record<string, unknown>>(
  key: string,
  defaultValue: T,
  migrate?: (config: T) => T,
): WritableAtom<T, [SetStateActionWithReset<T>], void> {
  const storageAtom = atomWithStorage(key, defaultValue)
  const configAtom: WritableAtom<T, [SetStateActionWithReset<T>], void> = atom(
    (get) => {
      // Get the underlying object
      const config = get(storageAtom)

      let newConfig: T

      // Check if the types are different
      const isTypeMismatch = config === null || typeof config !== typeof defaultValue

      if (isTypeMismatch) {
        newConfig = defaultValue
      } else {
        newConfig = migrate?.(config) ?? config
        // Check if there are missing properties
        if (Object.keys(defaultValue).some((key) => !(key in newConfig))) newConfig = { ...defaultValue, ...newConfig }
      }

      if (newConfig !== config) {
        const jsonString = JSON.stringify(newConfig)
        localStorage.setItem(key, jsonString)
      }

      return newConfig
    },
    (get, set, update: SetStateActionWithReset<T>) => {
      set(storageAtom, typeof update === 'function' ? update(get(configAtom)) : update)
    },
  )
  return configAtom
}
