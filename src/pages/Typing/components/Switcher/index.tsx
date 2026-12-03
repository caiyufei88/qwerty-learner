import { TypingContext, TypingStateActionType } from '../../store'
import HandPositionIllustration from '../HandPositionIllustration'
import LoopWordSwitcher from '../LoopWordSwitcher'
import WordDictationSwitcher from '../WordDictationSwitcher'
import Tooltip from '@/components/Tooltip'
import { CTRL } from '@/utils'
import { useContext, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import IconKeyboard from '~icons/ic/round-keyboard'
import IconLanguage from '~icons/tabler/language'
import IconLanguageOff from '~icons/tabler/language-off'

export default function Switcher() {
  const { state, dispatch } = useContext(TypingContext) ?? {}
  const [isHandPositionOpen, setIsHandPositionOpen] = useState(false)

  const openHandPosition = () => {
    dispatch?.({ type: TypingStateActionType.SET_IS_TYPING, payload: false })
    setIsHandPositionOpen(true)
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
          type="button"
          aria-label="指法图示"
          aria-haspopup="dialog"
          className="grid h-7 w-7 place-items-center rounded text-lg text-indigo-500 hover:bg-indigo-100 dark:hover:bg-indigo-950"
          onClick={openHandPosition}
        >
          <IconKeyboard aria-hidden />
        </button>
      </Tooltip>
      <HandPositionIllustration open={isHandPositionOpen} onClose={() => setIsHandPositionOpen(false)} />
    </div>
  )
}
