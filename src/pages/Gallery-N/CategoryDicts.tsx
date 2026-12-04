import DictTagSwitcher from './DictTagSwitcher'
import DictionaryComponent from './DictionaryWithoutCover'
import { currentDictInfoAtom } from '@/store'
import type { Dictionary } from '@/typings'
import { findCommonValues } from '@/utils'
import { useAtomValue } from 'jotai'
import { useCallback, useEffect, useMemo, useState } from 'react'

type Props = {
  groupedDictsByTag: Record<string, Dictionary[]>
  selectedBookId: string
  onSelectBook: (id: string) => void
}

export default function DictionaryGroup({ groupedDictsByTag, selectedBookId, onSelectBook }: Props) {
  const tagList = useMemo(() => Object.keys(groupedDictsByTag), [groupedDictsByTag])
  const [currentTag, setCurrentTag] = useState(tagList.length > 0 ? tagList[0] : '')
  const currentDictInfo = useAtomValue(currentDictInfoAtom)

  const onChangeCurrentTag = useCallback((tag: string) => {
    setCurrentTag(tag)
  }, [])

  useEffect(() => {
    const commonTags = findCommonValues(tagList, currentDictInfo.tags)
    if (commonTags.length > 0) {
      setCurrentTag(commonTags[0])
    }
  }, [currentDictInfo.tags, tagList])

  return (
    <div className="w-full">
      <DictTagSwitcher tagList={tagList} currentTag={currentTag} onChangeCurrentTag={onChangeCurrentTag} />
      <div className="mt-8 grid w-full grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] gap-x-5 gap-y-10 px-1 pb-4">
        {currentTag && groupedDictsByTag[currentTag] ? (
          groupedDictsByTag[currentTag].map((dict) => (
            <DictionaryComponent
              key={dict.id}
              dictionary={dict}
              isPicked={selectedBookId === dict.id}
              onSelect={() => onSelectBook(dict.id)}
              onDeselect={() => onSelectBook('')}
            />
          ))
        ) : (
          <div className="col-span-full text-center text-gray-500">当前分类下没有可用的词典</div>
        )}
      </div>
    </div>
  )
}
