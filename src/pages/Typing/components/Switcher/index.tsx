import { TypingContext, TypingStateActionType } from '../../store'
import HandPositionIllustration from '../HandPositionIllustration'
import LoopWordSwitcher from '../LoopWordSwitcher'
import WordDictationSwitcher from '../WordDictationSwitcher'
import Tooltip from '@/components/Tooltip'
import { isReferenceWordAboveInputAtom } from '@/store'
import { CTRL } from '@/utils'
import { useAtom } from 'jotai'
import { useContext, useRef, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import IconKeyboard from '~icons/ic/round-keyboard'
import IconArrowsSort from '~icons/tabler/arrows-sort'
import IconLanguage from '~icons/tabler/language'
import IconLanguageOff from '~icons/tabler/language-off'

export default function Switcher() {
  const { state, dispatch } = useContext(TypingContext) ?? {}
  const [isHandPositionOpen, setIsHandPositionOpen] = useState(false)
  const handButtonRef = useRef<HTMLButtonElement>(null)
  const restoringHandFocus = useRef(false)
  const restoringHandFocusTimer = useRef<number>()
  const [isReferenceWordAboveInput, setIsReferenceWordAboveInput] = useAtom(isReferenceWordAboveInputAtom)

  const openHandPosition = () => {
    dispatch?.({ type: TypingStateActionType.SET_IS_TYPING, payload: false })
    setIsHandPositionOpen(true)
  }

  const closeHandPosition = () => {
    // The dialog returns focus to this button when it closes. Drop that focus
    // so Space keeps typing instead of reopening the dialog.
    restoringHandFocus.current = true
    window.clearTimeout(restoringHandFocusTimer.current)
    restoringHandFocusTimer.current = window.setTimeout(() => {
      restoringHandFocus.current = false
    }, 1000)
    setIsHandPositionOpen(false)
  }

  const changeTransVisibleState = () => {
    if (dispatch) {
      dispatch({ type: TypingStateActionType.TOGGLE_TRANS_VISIBLE })
    }
  }

  useHotkeys(
    'ctrl+shift+v',
    () => {
      changeTransVisibleState()
    },
    { enableOnFormTags: true, preventDefault: true },
    [],
  )

  return (
    <div className="flex shrink-0 items-center justify-center gap-2">
      <Tooltip className="h-7 w-7" content="设置单个单词循环">
        <LoopWordSwitcher />
      </Tooltip>

      <Tooltip className="h-7 w-7" content={`开关默写模式（${CTRL} + V）`}>
        <WordDictationSwitcher />
      </Tooltip>
      <Tooltip className="h-7 w-7" content={isReferenceWordAboveInput ? '参照词在上，点击换位' : '输入在上，点击换位'}>
        <button
          type="button"
          role="switch"
          aria-label="参照单词在上方"
          aria-checked={isReferenceWordAboveInput}
          className={`grid h-7 w-7 place-items-center rounded text-lg hover:bg-indigo-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-indigo-950 ${
            isReferenceWordAboveInput ? 'text-indigo-500' : 'text-gray-500 dark:text-gray-400'
          }`}
          onClick={(event) => {
            setIsReferenceWordAboveInput((current) => !current)
            if (event.detail > 0) event.currentTarget.blur()
          }}
          onKeyDown={(event) => {
            if (event.key === 'Tab' || event.key === 'Enter') event.stopPropagation()
          }}
        >
          <IconArrowsSort aria-hidden="true" />
        </button>
      </Tooltip>
      <Tooltip className="h-7 w-7" content={`开关释义显示（${CTRL} + Shift + V）`}>
        <button
          className={`p-[2px] ${state?.isTransVisible ? 'text-indigo-500' : 'text-gray-500'} text-lg focus:outline-none`}
          type="button"
          onClick={(e) => {
            changeTransVisibleState()
            e.currentTarget.blur()
          }}
          aria-label={`开关释义显示（${CTRL} + Shift + V）`}
        >
          {state?.isTransVisible ? <IconLanguage /> : <IconLanguageOff />}
        </button>
      </Tooltip>
      <Tooltip className="h-7 w-7" content="指法图示">
        <button
          ref={handButtonRef}
          type="button"
          aria-label="指法图示"
          aria-haspopup="dialog"
          className="grid h-7 w-7 place-items-center rounded text-lg text-indigo-500 hover:bg-indigo-100 dark:hover:bg-indigo-950"
          onClick={openHandPosition}
          onFocus={() => {
            if (!restoringHandFocus.current) return
            restoringHandFocus.current = false
            window.clearTimeout(restoringHandFocusTimer.current)
            handButtonRef.current?.blur()
          }}
        >
          <IconKeyboard aria-hidden />
        </button>
      </Tooltip>
      <HandPositionIllustration open={isHandPositionOpen} onClose={closeHandPosition} />
    </div>
  )
}
