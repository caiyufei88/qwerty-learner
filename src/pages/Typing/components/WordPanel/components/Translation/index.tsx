import Tooltip from '@/components/Tooltip'
import { SoundIcon } from '@/components/WordPronunciationIcon/SoundIcon'
import { fontSizeConfigAtom, isTextSelectableAtom } from '@/store'
import { useAtomValue } from 'jotai'

export type TranslationProps = {
  trans: string
  showTrans?: boolean
  speaking: boolean
  onRead?: () => void
  onMouseEnter?: () => void
  onMouseLeave?: () => void
}

export default function Translation({ trans, showTrans = true, speaking, onRead, onMouseEnter, onMouseLeave }: TranslationProps) {
  const fontSizeConfig = useAtomValue(fontSizeConfigAtom)
  const isTextSelectable = useAtomValue(isTextSelectableAtom)
  return (
    <div className="flex items-center justify-center pb-1 pt-2" onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
      <span
        className={`min-w-0 break-words text-center font-sans text-gray-800 transition-colors duration-300 dark:text-white dark:text-opacity-80 ${
          onRead && 'pl-8'
        } ${isTextSelectable && 'select-text'}`}
        style={{ fontSize: fontSizeConfig.translateFont.toString() + 'px' }}
      >
        {showTrans
          ? trans.split(/(【[^】]+】)/).map((part, index) =>
              part.startsWith('【') && part.endsWith('】') ? (
                <span key={index} className="mr-1.5 text-gray-500 dark:text-gray-400">
                  {part.slice(1, -1)}
                </span>
              ) : (
                part
              ),
            )
          : '\u00A0'}
      </span>
      {onRead && showTrans && (
        <Tooltip content="朗读释义" className="ml-3 h-5 w-5 cursor-pointer leading-7">
          <SoundIcon animated={speaking} onClick={() => onRead()} label="朗读释义" className="h-5 w-5" />
        </Tooltip>
      )}
    </div>
  )
}
