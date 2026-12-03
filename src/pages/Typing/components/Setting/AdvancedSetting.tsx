import SettingScroll from './SettingScroll'
import styles from './index.module.css'
import {
  isIgnoreCaseAtom,
  isShowAnswerOnHoverAtom,
  isShowPrevAndNextWordAtom,
  isTextSelectableAtom,
  randomConfigAtom,
  typingDelayMsAtom,
} from '@/store'
import { Switch } from '@headlessui/react'
import * as Slider from '@radix-ui/react-slider'
import { useAtom } from 'jotai'
import { useCallback } from 'react'

export default function AdvancedSetting() {
  const [randomConfig, setRandomConfig] = useAtom(randomConfigAtom)
  const [isShowPrevAndNextWord, setIsShowPrevAndNextWord] = useAtom(isShowPrevAndNextWordAtom)
  const [isIgnoreCase, setIsIgnoreCase] = useAtom(isIgnoreCaseAtom)
  const [typingDelayMs, setTypingDelayMs] = useAtom(typingDelayMsAtom)
  const [isTextSelectable, setIsTextSelectable] = useAtom(isTextSelectableAtom)
  const [isShowAnswerOnHover, setIsShowAnswerOnHover] = useAtom(isShowAnswerOnHoverAtom)

  const onToggleRandom = useCallback(
    (checked: boolean) => {
      setRandomConfig((prev) => ({
        ...prev,
        isOpen: checked,
      }))
    },
    [setRandomConfig],
  )

  const onToggleLastAndNextWord = useCallback(
    (checked: boolean) => {
      setIsShowPrevAndNextWord(checked)
    },
    [setIsShowPrevAndNextWord],
  )

  const onToggleIgnoreCase = useCallback(
    (checked: boolean) => {
      setIsIgnoreCase(checked)
    },
    [setIsIgnoreCase],
  )

  const onToggleTextSelectable = useCallback(
    (checked: boolean) => {
      setIsTextSelectable(checked)
    },
    [setIsTextSelectable],
  )
  const onToggleShowAnswerOnHover = useCallback(
    (checked: boolean) => {
      setIsShowAnswerOnHover(checked)
    },
    [setIsShowAnswerOnHover],
  )

  return (
    <SettingScroll>
      <div className={styles.tabContent}>
        <div className={styles.section}>
          <span className={styles.sectionLabel}>章节乱序</span>
          <span className={styles.sectionDescription}>开启后，每次练习章节中单词会随机排序。下一章节生效</span>
          <div className={styles.switchBlock}>
            <Switch checked={randomConfig.isOpen} onChange={onToggleRandom} className="switch-root">
              <span aria-hidden="true" className="switch-thumb" />
            </Switch>
            <span className="text-right text-xs font-normal leading-tight text-gray-600">{`随机已${
              randomConfig.isOpen ? '开启' : '关闭'
            }`}</span>
          </div>
        </div>
        <div className={styles.section}>
          <span className={styles.sectionLabel}>练习时展示上一个/下一个单词</span>
          <span className={styles.sectionDescription}>开启后，练习中会在上方展示上一个/下一个单词</span>
          <div className={styles.switchBlock}>
            <Switch checked={isShowPrevAndNextWord} onChange={onToggleLastAndNextWord} className="switch-root">
              <span aria-hidden="true" className="switch-thumb" />
            </Switch>
            <span className="text-right text-xs font-normal leading-tight text-gray-600">{`展示单词已${
              isShowPrevAndNextWord ? '开启' : '关闭'
            }`}</span>
          </div>
        </div>
        <div className={styles.section}>
          <span className={styles.sectionLabel}>是否忽略大小写</span>
          <span className={styles.sectionDescription}>开启后，输入时不区分大小写，如输入“hello”和“Hello”都会被认为是正确的</span>
          <div className={styles.switchBlock}>
            <Switch checked={isIgnoreCase} onChange={onToggleIgnoreCase} className="switch-root">
              <span aria-hidden="true" className="switch-thumb" />
            </Switch>
            <span className="text-right text-xs font-normal leading-tight text-gray-600">{`忽略大小写已${
              isIgnoreCase ? '开启' : '关闭'
            }`}</span>
          </div>
        </div>
        <div className={styles.section}>
          <span className={styles.sectionLabel}>打字延迟</span>
          <span className={styles.sectionDescription}>正确拼完一个单词后，停留片刻再切换。停留时间计入练习用时。</span>
          <div className={styles.block}>
            <span className={styles.blockLabel}>延迟时间</span>
            <div className="flex h-5 w-full items-center justify-between">
              <Slider.Root
                value={[typingDelayMs]}
                min={0}
                max={2000}
                step={100}
                className="slider"
                onValueChange={([value]) => setTypingDelayMs(value)}
              >
                <Slider.Track>
                  <Slider.Range />
                </Slider.Track>
                <Slider.Thumb
                  aria-label="打字延迟"
                  aria-valuetext={`${(typingDelayMs / 1000).toFixed(1)} 秒`}
                  className="block h-full w-full rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500"
                />
              </Slider.Root>
              <span className="ml-4 w-10 text-xs font-normal text-gray-600">{(typingDelayMs / 1000).toFixed(1)}s</span>
            </div>
          </div>
        </div>
        <div className={styles.section}>
          <span className={styles.sectionLabel}>是否允许选择文本</span>
          <span className={styles.sectionDescription}>开启后，可以通过鼠标选择文本 </span>
          <div className={styles.switchBlock}>
            <Switch checked={isTextSelectable} onChange={onToggleTextSelectable} className="switch-root">
              <span aria-hidden="true" className="switch-thumb" />
            </Switch>
            <span className="text-right text-xs font-normal leading-tight text-gray-600">{`选择文本已${
              isTextSelectable ? '开启' : '关闭'
            }`}</span>
          </div>
        </div>
        <div className={styles.section}>
          <span className={styles.sectionLabel}>是否允许默写模式下显示提示</span>
          <span className={styles.sectionDescription}>开启后，可以通过鼠标 hover 单词显示正确答案 </span>
          <div className={styles.switchBlock}>
            <Switch checked={isShowAnswerOnHover} onChange={onToggleShowAnswerOnHover} className="switch-root">
              <span aria-hidden="true" className="switch-thumb" />
            </Switch>
            <span className="text-right text-xs font-normal leading-tight text-gray-600">{`显示提示已${
              isShowAnswerOnHover ? '开启' : '关闭'
            }`}</span>
          </div>
        </div>
      </div>
    </SettingScroll>
  )
}
