import { TypingContext, TypingStateActionType } from '../../store'
import Tooltip from '@/components/Tooltip'
import { currentDictInfoAtom, wordDictationConfigAtom } from '@/store'
import { useAuth } from '@/store/auth'
import type { Dictionary, Word } from '@/typings'
import { CTRL } from '@/utils'
import { db } from '@/utils/db'
import { favoriteWordKey, toggleFavoriteWord } from '@/utils/db/favorite-words'
import { splitWordDetails } from '@/utils/wordDetails'
import { useLiveQuery } from 'dexie-react-hooks'
import { useAtomValue } from 'jotai'
import { Star } from 'lucide-react'
import { useCallback, useContext, useMemo, useState } from 'react'
import IconPrev from '~icons/tabler/arrow-narrow-left'
import IconNext from '~icons/tabler/arrow-narrow-right'

function FavoriteStar({ word, dictionary }: { word: Word; dictionary: Pick<Dictionary, 'id' | 'name' | 'language'> }) {
  const { user } = useAuth()
  const [saving, setSaving] = useState(false)
  const userId = user?.id
  const isFavorite = useLiveQuery(
    async () => userId != null && Boolean(await db.favoriteWords.get(favoriteWordKey({ userId, dict: dictionary.id, word }))),
    [userId, dictionary.id, word.name],
    false,
  )

  const toggle = async () => {
    if (!userId || saving) return
    setSaving(true)
    try {
      const { name, trans, usphone, ukphone, notation } = word
      await toggleFavoriteWord({
        userId,
        dict: dictionary.id,
        dictName: dictionary.name,
        language: dictionary.language,
        word: { name, trans, usphone, ukphone, notation },
      })
    } catch (error) {
      console.error(error)
      window.alert('收藏更新失败，请重试。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <button
      type="button"
      data-favorite-word
      aria-label={`收藏 ${word.name}`}
      aria-pressed={isFavorite}
      title={isFavorite ? '取消收藏' : '收藏单词'}
      disabled={saving}
      onClick={() => void toggle()}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-400 disabled:opacity-50 ${
        isFavorite
          ? 'text-amber-500 dark:text-amber-300'
          : 'text-slate-400 hover:text-amber-500 dark:text-slate-500 dark:hover:text-amber-300'
      }`}
    >
      <Star size={17} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
    </button>
  )
}

export default function PrevAndNextWord({ type }: LastAndNextWordProps) {
  // eslint-disable-next-line  @typescript-eslint/no-non-null-assertion
  const { state, dispatch } = useContext(TypingContext)!

  const wordDictationConfig = useAtomValue(wordDictationConfigAtom)
  const newIndex = useMemo(() => state.chapterData.index + (type === 'prev' ? -1 : 1), [state.chapterData.index, type])
  const word = state.chapterData.words[newIndex]
  const shortCutKey = useMemo(() => (type === 'prev' ? `${CTRL} + Shift + ArrowLeft` : `${CTRL} + Shift + ArrowRight`), [type])
  const currentDictionary = useAtomValue(currentDictInfoAtom)
  const dictionary = word?.sourceDictionary ?? currentDictionary
  const currentLanguage = dictionary.language

  const onClickWord = useCallback(() => {
    if (!word) return

    dispatch({ type: TypingStateActionType.STEP_WORD, direction: type })
  }, [type, dispatch, word])

  const headWord = useMemo(() => {
    if (!word) return ''

    const showWord = ['romaji', 'hapin'].includes(currentLanguage) ? word.notation : word.name

    if (type === 'prev') return showWord

    if (type === 'next') {
      return !wordDictationConfig.isOpen ? showWord : (showWord || '').replace(/./g, '_')
    }
  }, [word, currentLanguage, type, wordDictationConfig.isOpen])

  return (
    <>
      {word ? (
        <div className="flex min-w-0 items-start gap-2">
          <Tooltip content={`快捷键: ${shortCutKey}`}>
            <div
              onClick={onClickWord}
              className="flex max-w-xs cursor-pointer select-none items-center text-gray-700 opacity-60 duration-200 ease-in-out hover:opacity-100 dark:text-gray-400"
            >
              {type === 'prev' && <IconPrev className="mr-4 shrink-0 grow-0 text-2xl" />}

              <div className={`grow-1 flex w-full flex-col ${type === 'next' ? 'items-end text-right' : ''}`}>
                <p
                  className={`font-mono text-2xl font-normal text-gray-700 dark:text-gray-400 ${
                    !wordDictationConfig.isOpen ? 'tracking-normal' : 'tracking-wider'
                  }`}
                >
                  {headWord}
                </p>
                {state.isTransVisible && (
                  <p className="line-clamp-1 max-w-full text-sm font-normal text-gray-600 dark:text-gray-500">
                    {splitWordDetails(word).meanings}
                  </p>
                )}
              </div>
              {type === 'next' && <IconNext className="ml-4 shrink-0 grow-0 text-2xl" />}
            </div>
          </Tooltip>
          {type === 'prev' && <FavoriteStar key={JSON.stringify([dictionary.id, word.name])} word={word} dictionary={dictionary} />}
        </div>
      ) : (
        <div />
      )}
    </>
  )
}

export type LastAndNextWordProps = {
  /** 上一个单词还是下一个单词 */
  type: 'prev' | 'next'
}
