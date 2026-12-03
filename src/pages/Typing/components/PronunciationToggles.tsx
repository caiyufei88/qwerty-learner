import { pronunciationConfigAtom } from '@/store'
import { Popover, Switch } from '@headlessui/react'
import { useAtom } from 'jotai'
import IconVolume from '~icons/tabler/volume'
import IconVolumeOff from '~icons/tabler/volume-off'

export default function PronunciationToggles() {
  const [pronunciation, setPronunciation] = useAtom(pronunciationConfigAtom)
  const hasSpeechSynthesis = typeof window.speechSynthesis !== 'undefined'
  const hasPronunciation = pronunciation.isOpen || (hasSpeechSynthesis && pronunciation.isTransRead)
  const SpeakerIcon = hasPronunciation ? IconVolume : IconVolumeOff

  return (
    <Popover className="relative shrink-0">
      <Popover.Button
        aria-label="发音开关"
        data-pronunciation-trigger
        className={`grid h-8 w-8 place-items-center rounded-md hover:bg-indigo-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 ui-open:bg-indigo-50 dark:hover:bg-gray-700 dark:ui-open:bg-gray-700 ${
          hasPronunciation ? 'text-indigo-500 dark:text-indigo-400' : 'text-gray-500 dark:text-gray-400'
        }`}
      >
        <SpeakerIcon className="h-5 w-5" aria-hidden="true" />
      </Popover.Button>
      <Popover.Panel
        className="absolute right-0 z-20 mt-2 w-44 divide-y divide-gray-100 rounded-xl bg-white px-3 shadow-lg ring-1 ring-black/5 dark:divide-gray-700 dark:bg-gray-800"
        onKeyDown={(event) => {
          if (event.key === 'Tab' || event.key === 'Enter') event.stopPropagation()
        }}
      >
        <Switch.Group as="div" className="flex items-center justify-between gap-3 py-2.5">
          <Switch.Label className="cursor-pointer text-sm text-gray-900 dark:text-gray-100">单词发音</Switch.Label>
          <Switch
            checked={pronunciation.isOpen}
            onChange={(isOpen) => setPronunciation((old) => ({ ...old, isOpen }))}
            className="switch-root"
          >
            <span aria-hidden="true" className="switch-thumb" />
          </Switch>
        </Switch.Group>
        {hasSpeechSynthesis && (
          <Switch.Group as="div" className="flex items-center justify-between gap-3 py-2.5">
            <Switch.Label className="cursor-pointer text-sm text-gray-900 dark:text-gray-100">释义发音</Switch.Label>
            <Switch
              checked={pronunciation.isTransRead}
              onChange={(isTransRead) => setPronunciation((old) => ({ ...old, isTransRead }))}
              className="switch-root"
            >
              <span aria-hidden="true" className="switch-thumb" />
            </Switch>
          </Switch.Group>
        )}
      </Popover.Panel>
    </Popover>
  )
}
