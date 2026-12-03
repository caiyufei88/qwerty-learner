import comfort from '@/assets/daily-pet/comfort.mp3'
import dryRecording from '@/assets/daily-pet/eat-dry.mp3'
import wetRecording from '@/assets/daily-pet/eat-wet.mp3'
import thanks from '@/assets/daily-pet/thanks.mp3'
import yum from '@/assets/daily-pet/yum.mp3'
import { atomWithStorage } from 'jotai/utils'

type PetSound = 'pop' | 'open' | 'catch' | 'eat' | 'grow' | 'thanks' | 'purr' | 'comfort' | 'yum'
type FoodSound = 'wet' | 'dry'
type Recording = FoodSound | 'thanks' | 'comfort' | 'yum'

export const petEffectsAtom = atomWithStorage('petGardenEffects', true)

let audio: AudioContext | undefined
let output: GainNode | undefined
let effectsEnabled = true
const recordings = { wet: wetRecording, dry: dryRecording, thanks, comfort, yum } satisfies Record<Recording, string>
const recordingBuffers = new Map<Recording, Promise<AudioBuffer | undefined>>()

export function setPetEffectsEnabled(enabled: boolean) {
  effectsEnabled = enabled
  if (output) output.gain.value = Number(enabled)
}

function loadRecording(context: AudioContext, kind: Recording) {
  const existing = recordingBuffers.get(kind)
  if (existing) return existing
  const buffer = fetch(recordings[kind])
    .then((response) => {
      if (!response.ok) throw new Error('无法读取小猫音效')
      return response.arrayBuffer()
    })
    .then((data) => context.decodeAudioData(data))
    .catch(() => {
      recordingBuffers.delete(kind)
      return undefined
    })
  recordingBuffers.set(kind, buffer)
  return buffer
}

export function enablePetAudio() {
  if (!window.AudioContext) return
  if (!audio) {
    audio = new AudioContext()
    output = audio.createGain()
    output.gain.value = Number(effectsEnabled)
    output.connect(audio.destination)
  }
  if (audio.state === 'suspended') void audio.resume().catch(() => undefined)
  for (const name of Object.keys(recordings) as Recording[]) void loadRecording(audio, name)
}

export function playPetSound(sound: PetSound, { foodSound = 'wet', seconds }: { foodSound?: FoodSound; seconds?: number } = {}) {
  if (!effectsEnabled || !audio || audio.state !== 'running' || !output) return
  const context = audio
  const destination = output
  const start = context.currentTime + 0.015

  function tone(offset: number, duration: number, from: number, to: number, volume: number) {
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const now = start + offset
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(from, now)
    oscillator.frequency.exponentialRampToValueAtTime(to, now + duration)
    gain.gain.setValueAtTime(0.001, now)
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration)
    oscillator.connect(gain).connect(destination)
    oscillator.start(now)
    oscillator.stop(now + duration + 0.02)
  }

  function crunch(offset: number, duration: number, frequency: number, volume: number) {
    const length = Math.round(context.sampleRate * duration)
    const buffer = context.createBuffer(1, length, context.sampleRate)
    const samples = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2
    const source = context.createBufferSource()
    const filter = context.createBiquadFilter()
    const gain = context.createGain()
    source.buffer = buffer
    filter.type = 'bandpass'
    filter.frequency.value = frequency
    gain.gain.value = volume
    source.connect(filter).connect(gain).connect(destination)
    source.start(start + offset)
  }

  function playRecording(kind: Recording, level: number, duration?: number) {
    let source: AudioBufferSourceNode | undefined
    let cancelled = false
    void loadRecording(context, kind).then((buffer) => {
      if (!buffer || cancelled || context.state !== 'running' || !effectsEnabled) return
      const clip = context.createBufferSource()
      const volume = context.createGain()
      const now = context.currentTime
      clip.buffer = buffer
      volume.gain.value = level
      clip.connect(volume).connect(destination)
      if (duration) {
        clip.loop = true
        volume.gain.setValueAtTime(level, now + duration - 0.08)
        volume.gain.linearRampToValueAtTime(0, now + duration)
      }
      source = clip
      clip.onended = () => {
        clip.disconnect()
        volume.disconnect()
        source = undefined
      }
      clip.start(now)
      if (duration) clip.stop(now + duration)
    })
    return () => {
      cancelled = true
      source?.stop()
    }
  }

  switch (sound) {
    case 'pop':
      tone(0, 0.14, 170, 84, 0.23)
      tone(0.04, 0.17, 470, 760, 0.13)
      break
    case 'open':
      crunch(0, 0.11, 2800, 0.46)
      crunch(0.09, 0.12, 1900, 0.27)
      tone(0.04, 0.12, 550, 300, 0.12)
      break
    case 'catch':
      crunch(0, 0.085, 3200, 0.76)
      crunch(0.06, 0.13, 2100, 0.44)
      tone(0.015, 0.14, 365, 235, 0.18)
      break
    case 'eat':
      return playRecording(foodSound, 0.61, seconds)
    case 'thanks':
    case 'comfort':
    case 'yum':
      return playRecording(sound, 0.75)
    case 'grow':
      tone(0, 0.35, 310, 960, 0.17)
      tone(0.25, 0.38, 820, 1380, 0.11)
      tone(0.46, 0.28, 1318, 1318, 0.06)
      break
    case 'purr':
      tone(0, 0.22, 105, 116, 0.105)
      tone(0.15, 0.24, 130, 85, 0.11)
      tone(0.29, 0.24, 105, 77, 0.09)
      tone(0.09, 0.35, 523, 523, 0.08)
      tone(0.27, 0.42, 659, 659, 0.075)
      tone(0.46, 0.57, 784, 784, 0.07)
      break
  }
}
