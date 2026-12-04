import type { groupedWordRecords } from './type'
import type { Dictionary, PracticeWord, Word } from '@/typings'
import { wordListFetcher } from '@/utils/wordListFetcher'

export async function loadCollectionWords(
  records: groupedWordRecords[],
  dictionaries: Record<string, Dictionary>,
): Promise<PracticeWord[]> {
  const urls = new Set<string>()
  for (const record of records) {
    const url = dictionaries[record.dict]?.url
    if (!record.favorite && url) urls.add(url)
  }
  const lists = await Promise.all(
    Array.from(urls, async (url) => {
      const wordsByName = new Map<string, Word>()
      for (const word of await wordListFetcher(url)) {
        if (!wordsByName.has(word.name)) wordsByName.set(word.name, word)
      }
      return [url, wordsByName] as const
    }),
  )
  const wordsByUrl = new Map(lists)

  return records.map(({ dict, word: headword, favorite }) => {
    const dictionary = dictionaries[dict]
    const word = favorite?.word ?? (dictionary && wordsByUrl.get(dictionary.url)?.get(headword))
    // Older error records may outlive the entry that originally supplied their definition.
    return {
      ...(word ?? { name: headword, trans: [], usphone: '', ukphone: '' }),
      sourceDictionary: {
        id: dict,
        name: dictionary?.name ?? favorite?.dictName ?? dict,
        language: dictionary?.language ?? favorite?.language ?? 'en',
        languageCategory: dictionary?.languageCategory ?? 'en',
        defaultPronIndex: dictionary?.defaultPronIndex,
      },
    }
  })
}
