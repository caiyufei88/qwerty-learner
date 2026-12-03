import { SoundIcon } from './SoundIcon'
import usePronunciationSound from '@/hooks/usePronunciation'
import type { Word } from '@/typings'
import { useCallback, useEffect, useImperativeHandle, useRef } from 'react'
import React from 'react'

export type PronunciationFollowUp = {
  play: (onEnd?: () => void) => void
  cancel: () => void
}

export const WordPronunciationIcon = React.forwardRef<
  WordPronunciationIconRef,
  { word: Word; lang: string; className?: string; iconClassName?: string; autoPlay?: boolean; followUp?: PronunciationFollowUp }
>(({ word, lang, className, iconClassName, autoPlay = false, followUp }, ref) => {
  const currentWord = () => {
    if (lang === 'hapin') {
      if (/[\u0400-\u04FF]/.test(word.notation || '')) {
        // 哈萨克语西里尔文字
        return word.notation || ''
      } else {
        // 哈萨克语老文字
        return word.trans[2]
      }
    } else {
      return word.name
    }
  }
  const { play, stop, isPlaying, sound, loop, loadFailed } = usePronunciationSound(currentWord())
  const replaySequence = useRef<() => void>()

  const playSound = useCallback(() => {
    if (replaySequence.current) {
      replaySequence.current()
      return
    }
    stop()
    play()
  }, [play, stop])

  useEffect(() => {
    return stop
  }, [word, stop])

  useEffect(() => {
    if (!autoPlay) return
    if (!followUp) {
      play()
      return stop
    }
    if (loadFailed) {
      followUp.play()
      return followUp.cancel
    }
    if (!sound) return

    let soundId: number | undefined
    const playSequence = () => {
      followUp.cancel()
      stop()
      // When looping, repeat the full sequence after the meaning has finished.
      sound.loop(false)
      soundId = sound.play()
    }
    const onEnd = (id: number) => {
      if (id === soundId) {
        soundId = undefined
        followUp.play(loop ? playSequence : undefined)
      }
    }
    const onPlayError = (id: number) => {
      if (id === soundId) {
        soundId = undefined
        followUp.play()
      }
    }

    sound.on('end', onEnd)
    sound.on('playerror', onPlayError)
    replaySequence.current = playSequence
    playSequence()

    return () => {
      replaySequence.current = undefined
      soundId = undefined
      sound.off('end', onEnd)
      sound.off('playerror', onPlayError)
      stop()
      sound.loop(loop)
      followUp.cancel()
    }
  }, [autoPlay, followUp, loadFailed, loop, play, sound, stop])

  useImperativeHandle(
    ref,
    () => ({
      play: playSound,
    }),
    [playSound],
  )

  return (
    <SoundIcon
      label="播放单词发音"
      animated={isPlaying}
      onClick={playSound}
      className={`cursor-pointer text-gray-600 ${className}`}
      iconClassName={iconClassName}
    />
  )
})

WordPronunciationIcon.displayName = 'WordPronunciationIcon'

export type WordPronunciationIconRef = {
  play: () => void
}
