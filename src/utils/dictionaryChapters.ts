import { CHAPTER_LENGTH } from '@/constants'
import type { Dictionary } from '@/typings'
import { calcChapterCount } from '@/utils'

export function getChapterGroups(dict: Dictionary) {
  const wordSets = dict.wordSets ?? [{ id: dict.id, name: dict.name, length: dict.length }]
  let firstChapter = 0
  let firstWord = 0
  return wordSets.map((wordSet) => {
    const chapterCount = calcChapterCount(wordSet.length)
    const group = { ...wordSet, firstChapter, firstWord, chapterCount }
    firstChapter += chapterCount
    firstWord += wordSet.length
    return group
  })
}

export function getChapterLocation(dict: Dictionary, chapter: number) {
  const group = getChapterGroups(dict).find(
    ({ firstChapter, chapterCount }) => chapter >= firstChapter && chapter < firstChapter + chapterCount,
  )
  if (!group) return

  const chapterInGroup = chapter - group.firstChapter
  const start = group.firstWord + chapterInGroup * CHAPTER_LENGTH
  return { group, chapterInGroup, start, end: Math.min(start + CHAPTER_LENGTH, group.firstWord + group.length) }
}

export function getChapterTitle(dict: Dictionary, chapter: number) {
  const location = getChapterLocation(dict, chapter)
  const title = `第 ${(location?.chapterInGroup ?? chapter) + 1} 章`
  return dict.wordSets && location && (dict.wordSets.length > 1 || location.group.name !== dict.name)
    ? `${location.group.name} · ${title}`
    : title
}
