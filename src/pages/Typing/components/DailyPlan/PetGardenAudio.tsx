import styles from './petGarden.module.css'
import { petEffectsAtom } from './sound'
import gardenMusic from '@/assets/daily-pet/garden-music.mp3'
import { useAtom } from 'jotai'
import { atomWithStorage } from 'jotai/utils'
import { Music2, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef } from 'react'

const musicPreferenceAtom = atomWithStorage('petGardenMusic', true)

export default function PetGardenAudio() {
  const [musicPreferred, setMusicPreferred] = useAtom(musicPreferenceAtom)
  const [effects, setEffects] = useAtom(petEffectsAtom)
  const player = useRef<HTMLAudioElement>(null)

  useEffect(() => {
    const audio = player.current
    if (!audio || !musicPreferred) return

    function removeGestureListeners() {
      window.removeEventListener('click', start, true)
      window.removeEventListener('keydown', start, true)
    }

    function start() {
      void audio
        ?.play()
        .then(removeGestureListeners)
        .catch(() => undefined)
    }

    audio.volume = 0.55
    window.addEventListener('click', start, true)
    window.addEventListener('keydown', start, true)
    start()
    return () => {
      removeGestureListeners()
      audio.pause()
    }
  }, [musicPreferred])

  function toggleMusic() {
    const audio = player.current
    if (!audio) return
    if (musicPreferred) audio.pause()
    else void audio.play().catch(() => undefined)
    setMusicPreferred(!musicPreferred)
  }

  return (
    <>
      <audio ref={player} src={gardenMusic} preload="none" loop />
      <button type="button" className={styles.pill} aria-label="背景音乐" aria-pressed={musicPreferred} onClick={toggleMusic}>
        <Music2 size={17} aria-hidden />
        <span>音乐{musicPreferred ? '开' : '关'}</span>
      </button>
      <button
        type="button"
        className={styles.pill}
        aria-label="小猫音效"
        aria-pressed={effects}
        onClick={() => setEffects((enabled) => !enabled)}
      >
        {effects ? <Volume2 size={17} aria-hidden /> : <VolumeX size={17} aria-hidden />}
        <span>音效{effects ? '开' : '关'}</span>
      </button>
    </>
  )
}
