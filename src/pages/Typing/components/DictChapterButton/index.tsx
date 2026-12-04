import Tooltip from '@/components/Tooltip'
import { collectionReviewNameAtom, currentChapterAtom, currentDictInfoAtom, isReviewModeAtom } from '@/store'
import { getChapterGroups, getChapterTitle } from '@/utils/dictionaryChapters'
import range from '@/utils/range'
import { Listbox, Transition } from '@headlessui/react'
import { useAtom, useAtomValue } from 'jotai'
import { Fragment } from 'react'
import { NavLink } from 'react-router-dom'
import IconCheck from '~icons/tabler/check'

export const DictChapterButton = () => {
  const currentDictInfo = useAtomValue(currentDictInfoAtom)
  const [currentChapter, setCurrentChapter] = useAtom(currentChapterAtom)
  const chapterGroups = getChapterGroups(currentDictInfo)
  const isReviewMode = useAtomValue(isReviewModeAtom)
  const collectionReviewName = useAtomValue(collectionReviewNameAtom)
  const dictionaryLabel = collectionReviewName ?? (isReviewMode ? `${currentDictInfo.name} 错题复习` : currentDictInfo.name)
  const chapterTitle = getChapterTitle(currentDictInfo, currentChapter)

  const handleKeyDown: React.KeyboardEventHandler<HTMLButtonElement> = (event) => {
    if (event.key === ' ') {
      event.preventDefault()
    }
  }
  return (
    <>
      <Tooltip content="词典切换" className="min-w-0">
        <NavLink
          className="block truncate rounded-lg px-3 py-1 transition-colors duration-300 ease-in-out hover:bg-indigo-400 hover:text-white focus:outline-none dark:text-white dark:text-opacity-60 dark:hover:text-opacity-100"
          to="/gallery"
          title={dictionaryLabel}
        >
          {dictionaryLabel}
        </NavLink>
      </Tooltip>
      {!isReviewMode && (
        <Tooltip content="章节切换" className="min-w-0">
          <Listbox value={currentChapter} onChange={setCurrentChapter}>
            <Listbox.Button
              onKeyDown={handleKeyDown}
              title={chapterTitle}
              className="block max-w-full truncate rounded-lg px-3 py-1 transition-colors duration-300 ease-in-out hover:bg-indigo-400 hover:text-white focus:outline-none dark:text-white dark:text-opacity-60 dark:hover:text-opacity-100"
            >
              {chapterTitle}
            </Listbox.Button>
            <Transition as={Fragment} leave="transition ease-in duration-100" leaveFrom="opacity-100" leaveTo="opacity-0">
              <Listbox.Options className={`listbox-options z-10 max-h-80 overflow-y-auto ${currentDictInfo.wordSets ? 'w-56' : 'w-32'}`}>
                {chapterGroups.map((group) => (
                  <Fragment key={group.id}>
                    {currentDictInfo.wordSets && (
                      <li className="break-words px-3 pb-1 pt-2 text-xs font-semibold text-slate-500" role="presentation">
                        {group.name}
                      </li>
                    )}
                    {range(0, group.chapterCount, 1).map((index) => (
                      <Listbox.Option key={index} value={group.firstChapter + index}>
                        {({ selected }) => (
                          <div className="group flex cursor-pointer items-center justify-between">
                            {selected && (
                              <span className="listbox-options-icon">
                                <IconCheck className="focus:outline-none" />
                              </span>
                            )}
                            <span>第 {index + 1} 章</span>
                          </div>
                        )}
                      </Listbox.Option>
                    ))}
                  </Fragment>
                ))}
              </Listbox.Options>
            </Transition>
          </Listbox>
        </Tooltip>
      )}
    </>
  )
}
