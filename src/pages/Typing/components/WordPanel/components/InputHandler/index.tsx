import KeyEventHandler from '../KeyEventHandler'
import TextAreaHandler from '../TextAreaHandler'
import type { LanguageType } from '@/typings'
import type { FormEvent } from 'react'
import { useMemo } from 'react'

export default function InputHandler({
  updateInput,
  onImeText,
  language,
}: {
  updateInput: (updateObj: WordUpdateAction) => void
  onImeText?: () => void
  language: LanguageType
}) {
  const handler = useMemo(() => {
    switch (language) {
      case 'en':
      case 'de':
      case 'romaji':
        return <KeyEventHandler updateInput={updateInput} onImeText={onImeText} />
      default:
        return <TextAreaHandler updateInput={updateInput} />
    }
  }, [language, onImeText, updateInput])

  return <>{handler}</>
}
export type WordUpdateAction = WordAddAction | WordDeleteAction | WordCompositionAction

export type WordAddAction = {
  type: 'add'
  value: string
  event: FormEvent<HTMLTextAreaElement> | KeyboardEvent
}

export type WordDeleteAction = {
  type: 'delete'
  length: number
}

// composition api is not ready yet
export type WordCompositionAction = {
  type: 'composition'
  value: string
}
