import type { Word } from '@/typings'

const wordFormLabel = /^(单数|复数|三单|第三人称单数|过去式|过去分词|-?ing(?:\s*形式)?)\s*[:：]\s*\S/i
const pluralOfNote = /[（(][a-z]+(?:[ '-][a-z]+)*\s*的复数[）)]$/i

function primaryFormKind(word: Word | undefined) {
  const partOfSpeech = word?.trans
    .map((translation) => translation.match(/^\s*【([^】]+)】/)?.[1])
    .find(Boolean)
    ?.toLowerCase()
  if (partOfSpeech && /^(?:n\b|noun\b)/.test(partOfSpeech)) return 'noun'
  if (partOfSpeech && /^(?:v\b|verb\b|modal\s+v\b)/.test(partOfSpeech)) return 'verb'
}

export function splitWordDetails(word: Word | undefined) {
  const meanings: string[] = []
  const forms: string[] = []
  const formKind = primaryFormKind(word)
  let isPluralHeadword = false
  let hasPlural = false

  for (const translation of word?.trans ?? []) {
    const label = translation.match(wordFormLabel)?.[1]
    if (label === '单数') continue
    if (label || translation.startsWith('三单仍用 ')) {
      hasPlural ||= label === '复数'
      if (formKind === 'noun' && label !== '复数') continue
      if (formKind === 'verb' && label === '复数') continue
      forms.push(translation)
      continue
    }

    if (pluralOfNote.test(translation)) {
      isPluralHeadword = true
      meanings.push(translation.replace(pluralOfNote, ''))
    } else {
      meanings.push(translation)
    }
  }

  if (word && formKind !== 'verb' && isPluralHeadword && !hasPlural) {
    forms.unshift(`复数：${word.name}`)
  }

  return { meanings: meanings.join('；'), forms }
}
