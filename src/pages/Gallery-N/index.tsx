import DictionaryGroup from './CategoryDicts'
import { LanguageTabSwitcher } from './LanguageTabSwitcher'
import Layout from '@/components/Layout'
import { currentDictInfoAtom, dictionaryListAtom } from '@/store'
import type { Dictionary, LanguageCategoryType } from '@/typings'
import groupBy, { groupByDictTags } from '@/utils/groupBy'
import { useAtomValue } from 'jotai'
import { createContext, useCallback, useEffect, useMemo, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import type { Updater } from 'use-immer'
import { useImmer } from 'use-immer'
import IconInfo from '~icons/ic/outline-info'
import IconFileUpload from '~icons/tabler/file-upload'
import IconX from '~icons/tabler/x'

export type GalleryState = {
  currentLanguageTab: LanguageCategoryType
}

const initialGalleryState: GalleryState = {
  currentLanguageTab: 'en',
}

export const GalleryContext = createContext<{
  state: GalleryState
  setState: Updater<GalleryState>
} | null>(null)

export default function GalleryPage() {
  const [galleryState, setGalleryState] = useImmer<GalleryState>(initialGalleryState)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const showLocalBooks = params.get('show') === 'my-books'
  const currentDictInfo = useAtomValue(currentDictInfoAtom)
  const dictionaries = useAtomValue(dictionaryListAtom)
  const [selectedBookId, setSelectedBookId] = useState(() => params.get('book') ?? '')

  const { groupedByCategoryAndTag } = useMemo(() => {
    const currentLanguageCategoryDicts = dictionaries.filter((dict) => dict.languageCategory === galleryState.currentLanguageTab)
    const groupedByCategory = Object.entries(groupBy(currentLanguageCategoryDicts, (dict) => dict.category))
    const groupedByCategoryAndTag = groupedByCategory.map(
      ([category, dicts]) => [category, groupByDictTags(dicts)] as [string, Record<string, Dictionary[]>],
    )

    return {
      groupedByCategoryAndTag,
    }
  }, [dictionaries, galleryState.currentLanguageTab])

  const onBack = useCallback(() => {
    navigate('/')
  }, [navigate])

  useHotkeys('enter,esc', onBack, { preventDefault: true })

  useEffect(() => {
    if (currentDictInfo) {
      setGalleryState((state) => {
        state.currentLanguageTab = showLocalBooks ? 'en' : currentDictInfo.languageCategory
      })
    }
  }, [currentDictInfo, setGalleryState, showLocalBooks])

  return (
    <Layout>
      <GalleryContext.Provider value={{ state: galleryState, setState: setGalleryState }}>
        <div className="relative mb-auto mt-auto flex w-full flex-1 flex-col overflow-y-auto pl-20">
          <IconX className="absolute right-20 top-10 mr-2 h-7 w-7 cursor-pointer text-gray-400" onClick={onBack} />
          <div className="mt-20 flex w-full flex-1 flex-col items-center justify-center overflow-y-auto">
            <div className="flex h-full w-full flex-col overflow-y-auto">
              <div className="min-h-20 flex w-full flex-wrap items-center justify-between gap-4 pb-6 pr-20">
                <LanguageTabSwitcher />
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <Link
                    to="/import-words"
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') event.stopPropagation()
                    }}
                    className="flex shrink-0 items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
                  >
                    <IconFileUpload className="h-4 w-4" />
                    新建词书
                  </Link>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto">
                <div className="mr-4 flex flex-col items-start justify-start gap-14">
                  {groupedByCategoryAndTag.map(([category, groupeByTag]) => (
                    <DictionaryGroup
                      key={category}
                      groupedDictsByTag={groupeByTag}
                      selectedBookId={selectedBookId}
                      onSelectBook={setSelectedBookId}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-center pb-10 pt-[20rem] text-gray-500">
                  <IconInfo className="mr-1 h-5 w-5" />
                  <p className="mr-5 w-10/12 text-xs">
                    本项目的词典数据来自多个开源项目以及社区贡献者的无偿提供。我们深感感激并尊重每一位贡献者的知识产权。
                    这些数据仅供个人学习和研究使用，严禁用于任何商业目的。
                    同时，我们也鼓励所有使用这些数据的人尊重版权所有者的权利，并且在使用这些数据时遵守所有相关的法律和规定。
                    请注意，虽然我们尽力确保所有数据的合法性和准确性，但我们不能对任何数据的准确性、完整性、合法性或可靠性做出任何保证。使用这些数据的风险完全由用户自己承担。
                  </p>
                </div>
              </div>
              {/* todo: 增加导航 */}
              {/* <div className="mt-20 h-40 w-40 text-center ">
                <CategoryNavigation />
              </div> */}
            </div>
          </div>
        </div>
      </GalleryContext.Provider>
    </Layout>
  )
}
