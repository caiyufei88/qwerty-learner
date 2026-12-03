import type { WordUpdateAction } from '../InputHandler'
import { TypingContext } from '@/pages/Typing/store'
import { isImeText, isLegal } from '@/utils'
import { useCallback, useContext, useEffect } from 'react'

const controlSelector =
  'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"], [role="listbox"], [role="switch"], [data-task-sidebar], [aria-haspopup="dialog"]:focus-visible'

export default function KeyEventHandler({
  updateInput,
  onImeText,
}: {
  updateInput: (updateObj: WordUpdateAction) => void
  onImeText?: () => void
}) {
  // eslint-disable-next-line  @typescript-eslint/no-non-null-assertion
  const { state } = useContext(TypingContext)!

  const onKeydown = useCallback(
    (e: KeyboardEvent) => {
      // Composition and auto-repeat are not committed letters.
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.repeat) return
      if (e.target instanceof Element && e.target.closest(controlSelector)) return

      const char = e.key

      if (isLegal(char) && !e.altKey && !e.ctrlKey && !e.metaKey) {
        // Firefox uses these unmodified keys for find-as-you-type.
        if (char === "'" || char === '/') e.preventDefault()
        updateInput({ type: 'add', value: char, event: e })
      }
    },
    [updateInput],
  )

  useEffect(() => {
    if (!state.isTyping) return

    const onPracticeSpace = (event: KeyboardEvent) => {
      if (event.key !== ' ' || event.altKey || event.ctrlKey || event.metaKey || event.isComposing || event.keyCode === 229) return
      if (
        event.target instanceof Element &&
        event.target.closest(`${controlSelector}, [aria-expanded="true"], [data-pronunciation-trigger]:focus-visible`)
      )
        return
      // Popover buttons can keep focus after closing and activate on Space before the window's normal listener sees it.
      event.stopPropagation()
      onKeydown(event)
      event.preventDefault()
    }

    // A committed IME string often never arrives as a keydown.
    const onCompositionEnd = (event: CompositionEvent) => {
      if (isImeText(event.data)) onImeText?.()
    }

    window.addEventListener('keydown', onPracticeSpace, true)
    window.addEventListener('keydown', onKeydown)
    window.addEventListener('compositionend', onCompositionEnd)
    return () => {
      window.removeEventListener('keydown', onPracticeSpace, true)
      window.removeEventListener('keydown', onKeydown)
      window.removeEventListener('compositionend', onCompositionEnd)
    }
  }, [onKeydown, onImeText, state.isTyping])

  return <></>
}
