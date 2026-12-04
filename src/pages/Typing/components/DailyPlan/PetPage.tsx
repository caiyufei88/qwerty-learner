import type { DailyPlanDashboard } from '../../hooks/useDailyPlan'
import PetGardenAudio from './PetGardenAudio'
import PetGardenLandscape from './PetGardenLandscape'
import styles from './petGarden.module.css'
import { adultWeight, claimMeal, prepareMeal, slimStartWeight, slimTargetWeight, spendSlimmingCoin, weightLossPerCoin } from './progress'
import type { FoodId } from './progress'
import { enablePetAudio, playPetSound } from './sound'
import adult from '@/assets/daily-pet/adult.webp'
import biscuits from '@/assets/daily-pet/biscuits.webp'
import chicken from '@/assets/daily-pet/chicken.webp'
import eating from '@/assets/daily-pet/eating.webp'
import fish from '@/assets/daily-pet/fish.webp'
import foodBox from '@/assets/daily-pet/food-box.webp'
import freezeDried from '@/assets/daily-pet/freeze-dried.webp'
import kitten from '@/assets/daily-pet/kitten.webp'
import pettedCat from '@/assets/daily-pet/petted.webp'
import reaching from '@/assets/daily-pet/reaching.webp'
import salmon from '@/assets/daily-pet/salmon.webp'
import shrimp from '@/assets/daily-pet/shrimp.webp'
import surprised from '@/assets/daily-pet/surprised.webp'
import tin from '@/assets/daily-pet/tin.webp'
import { ArrowDown, ArrowRight, Check, Hand, LockKeyhole, PawPrint, Sprout } from 'lucide-react'
import type { CSSProperties } from 'react'
import { useEffect, useRef, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'

const meals: Record<FoodId, { name: string; image: string }> = {
  fish: { name: '小鱼', image: fish },
  chicken: { name: '鸡肉条', image: chicken },
  tin: { name: '猫罐头', image: tin },
  shrimp: { name: '小虾', image: shrimp },
  salmon: { name: '三文鱼', image: salmon },
  freezeDried: { name: '冻干肉粒', image: freezeDried },
  biscuits: { name: '猫爪饼干', image: biscuits },
}

type FeedingPhase = 'idle' | 'reveal' | 'reach' | 'eating' | 'finish'
type PetSnapshot = { weight: number; phase: DailyPlanDashboard['petPhase'] }
type FeedingSnapshot = { food: FoodId; start: PetSnapshot; finish?: PetSnapshot }

const revealMs = 1800
const reachMs = 860
const chewMs = 3000
const finishMs = 2100
const pettingMs = 2600
const animationTimes = {
  '--food-reveal-time': `${revealMs}ms`,
  '--food-reach-time': `${reachMs}ms`,
  '--petting-time': `${pettingMs}ms`,
} as CSSProperties
const activeCatFrames = {
  reveal: { image: surprised, alt: '惊喜地看着食物的小猫' },
  reach: { image: reaching, alt: '伸爪接食物的小猫' },
  eating: { image: eating, alt: '大口吃饭的小猫' },
}
const kittenFrame = { image: kitten, alt: '花园里的小猫' }
const adultFrame = { image: adult, alt: '成年猫' }
const catFrames = [kittenFrame, adultFrame, ...Object.values(activeCatFrames)]
const feedingFrameOrder = ['eating', 'reach', 'reveal'] as const
const gardenMilestones = [
  { days: 3, decoration: '一丛新花' },
  { days: 7, decoration: '小秋千' },
  { days: 14, decoration: '树上的果子' },
]

function catSizeAt(weight: number) {
  const kittenGrowth = Math.min(weight / adultWeight, 1)
  const adultGrowth = Math.max(0, (weight - adultWeight) / (slimStartWeight - adultWeight))
  return {
    width: 0.8 + 0.18 * kittenGrowth + (weight >= adultWeight ? 0.08 : 0) + 0.12 * adultGrowth,
    height: 0.8 + 0.17 * kittenGrowth + (weight >= adultWeight ? 0.04 : 0) + 0.035 * adultGrowth,
  }
}

function petSpeech({
  phase,
  slimming,
  mealName,
  becameAdult,
  growing,
  petted,
  dashboard,
  askedToFeed,
  slimmingMessage,
}: {
  phase: FeedingPhase
  slimming: boolean
  mealName?: string
  becameAdult: boolean
  growing: boolean
  petted: boolean
  dashboard?: DailyPlanDashboard
  askedToFeed: boolean
  slimmingMessage: string
}) {
  if (phase === 'finish') {
    if (becameAdult) return ['谢谢小主人！', '我变成大猫啦！']
    if (growing && slimming) return ['谢谢小主人！', `${slimStartWeight} 斤啦！接下来一起挣金币减重吧。`]
    return ['谢谢小主人！', growing ? '我吃饱啦，又变圆了一点～' : '我吃饱啦，接下来继续一起减重～']
  }
  if (phase === 'eating') return ['啊呜，真好吃！', mealName]
  if (phase === 'reach') return ['看我接住它！', mealName]
  if (phase === 'reveal' && mealName) return [`礼盒里是${mealName}！`, '闻起来好香呀！']
  if (petted) return ['啊～好舒服呀！', '呼噜呼噜～']
  if (slimmingMessage) return [slimmingMessage]
  if (askedToFeed && dashboard)
    return ['毛球还在等开饭', dashboard.plan ? '背词和默写都达标后，就能打开礼盒。' : '先从左边的「单词计划」设置今天的目标。']
  if (dashboard?.canFeed) return ['可以喂我啦！', '点一下礼盒，看看今天吃什么。']
  if (slimming) return ['来帮我减重吧！', '完成一轮单词计划就能挣减重金币，也能解锁食物礼盒。']
  if (dashboard?.fedToday) return ['我在花园里等你～', '再完成一轮单词计划，还能喂我一次。']
  if (!dashboard) return ['正在读取喂养记录…']
  return ['小主人，欢迎回来！', '完成背词和默写，就能给我开饭啦。']
}

export default function PetPage() {
  const dashboard = useOutletContext<DailyPlanDashboard | undefined>()
  const [phase, setPhase] = useState<FeedingPhase>('idle')
  const [message, setMessage] = useState('')
  const [askedToFeed, setAskedToFeed] = useState(false)
  const [petted, setPetted] = useState(false)
  const [decodedCatImages, setDecodedCatImages] = useState<ReadonlySet<string>>(() => new Set())
  const [feedingFrom, setFeedingFrom] = useState<FeedingSnapshot>()
  const [slimmingMessage, setSlimmingMessage] = useState('')
  const [spendingCoin, setSpendingCoin] = useState(false)
  const feeding = useRef(false)
  const timers = useRef<number[]>([])
  const pettingTimer = useRef<number>()
  const pettingSoundTimer = useRef<number>()
  const stopEating = useRef<() => void>()
  const stopVoice = useRef<() => void>()
  const mounted = useRef(false)
  const rewardFood = dashboard?.reward?.food

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      timers.current.forEach(window.clearTimeout)
      window.clearTimeout(pettingTimer.current)
      window.clearTimeout(pettingSoundTimer.current)
      stopEating.current?.()
      stopVoice.current?.()
    }
  }, [])

  useEffect(() => {
    if (rewardFood) new Image().src = meals[rewardFood].image
  }, [rewardFood])

  function decodeCatImage(element: HTMLImageElement, source: string) {
    void element.decode().then(
      () => {
        if (!mounted.current) return
        setDecodedCatImages((decoded) => (decoded.has(source) ? decoded : new Set(decoded).add(source)))
      },
      () => undefined,
    )
  }

  function speak(line: 'comfort' | 'yum' | 'thanks') {
    stopVoice.current?.()
    stopVoice.current = playPetSound(line)
  }

  function endFeeding() {
    setPhase('idle')
    setFeedingFrom(undefined)
    feeding.current = false
    timers.current = []
  }

  async function openMeal() {
    if (feeding.current || spendingCoin) return
    setSlimmingMessage('')
    if (!dashboard?.canFeed) {
      setAskedToFeed(true)
      return
    }
    feeding.current = true
    setMessage('')
    setAskedToFeed(false)
    enablePetAudio()

    let prepared: Awaited<ReturnType<typeof prepareMeal>>
    try {
      prepared = await prepareMeal()
    } catch {
      if (!mounted.current) return
      endFeeding()
      setMessage('食物礼盒暂时打不开，请再试一次。')
      return
    }
    if (!mounted.current) return
    if (!prepared) {
      endFeeding()
      setAskedToFeed(true)
      return
    }

    setPetted(false)
    window.clearTimeout(pettingSoundTimer.current)
    window.clearTimeout(pettingTimer.current)
    stopVoice.current?.()
    const { reward, weight, phase: petPhase } = prepared
    const meal = { food: reward.food, start: { weight, phase: petPhase } }
    setFeedingFrom(meal)
    setPhase('reveal')
    playPetSound('open')

    async function finishEating(rewardId: string) {
      try {
        const result = await claimMeal(rewardId)
        if (!mounted.current) return
        if (!result) {
          endFeeding()
          return
        }
        setFeedingFrom({ ...meal, finish: result })
        setPhase('finish')
        if (result.weight > meal.start.weight) playPetSound('grow')
        timers.current = [window.setTimeout(() => speak('thanks'), 450), window.setTimeout(endFeeding, finishMs)]
      } catch {
        if (!mounted.current) return
        endFeeding()
        setMessage('喂食记录保存失败，请再试一次。')
      }
    }

    const eatAt = revealMs + reachMs
    timers.current = [
      window.setTimeout(() => setPhase('reach'), revealMs),
      window.setTimeout(() => playPetSound('catch'), revealMs + 340),
      window.setTimeout(() => {
        setPhase('eating')
        speak('yum')
        stopEating.current = playPetSound('eat', {
          foodSound: reward.food === 'biscuits' || reward.food === 'freezeDried' ? 'dry' : 'wet',
          seconds: chewMs / 1000,
        })
      }, eatAt),
      window.setTimeout(() => void finishEating(reward.id), eatAt + chewMs),
    ]
  }

  async function helpSlim() {
    if (feeding.current || spendingCoin || !dashboard?.slimmingCoins) return
    setSpendingCoin(true)
    setMessage('')
    setAskedToFeed(false)
    try {
      const result = await spendSlimmingCoin()
      if (result && mounted.current) {
        setSlimmingMessage(
          result.phase === 'growing'
            ? `减到 ${slimTargetWeight} 斤啦，下次喂食又会开始增重！`
            : `减到 ${result.weight} 斤啦，谢谢你帮我减重！`,
        )
      }
    } catch {
      if (mounted.current) setMessage('减重记录保存失败，请再试一次。')
    } finally {
      if (mounted.current) setSpendingCoin(false)
    }
  }

  function petCat() {
    if (feeding.current || petted) return
    enablePetAudio()
    setAskedToFeed(false)
    setPetted(true)
    pettingSoundTimer.current = window.setTimeout(() => {
      playPetSound('purr')
      speak('comfort')
    }, 330)
    pettingTimer.current = window.setTimeout(() => setPetted(false), pettingMs)
  }

  const ready = dashboard?.canFeed ?? false
  const busyFeeding = phase !== 'idle'
  const growing = Boolean(feedingFrom?.finish && feedingFrom.finish.weight > feedingFrom.start.weight)
  const meal = feedingFrom && meals[feedingFrom.food]
  const mealInAir = meal && (phase === 'reveal' || phase === 'reach')
  const completedDays = dashboard?.gardenDays ?? 0
  const pet = feedingFrom?.finish ?? feedingFrom?.start ?? { weight: dashboard?.petWeight ?? 0, phase: dashboard?.petPhase ?? 'growing' }
  const isAdult = pet.weight >= adultWeight
  const becameAdult = growing && isAdult && (feedingFrom?.start.weight ?? pet.weight) < adultWeight
  const slimming = pet.phase === 'slimming'
  const unlocked = gardenMilestones.filter(({ days }) => completedDays >= days).length
  const previousMilestone = gardenMilestones[unlocked - 1]?.days ?? 0
  const nextMilestone = gardenMilestones[unlocked]
  const growthPercent = nextMilestone ? (100 * (completedDays - previousMilestone)) / (nextMilestone.days - previousMilestone) : 100
  const size = catSizeAt(pet.weight)
  const previousSize = catSizeAt(feedingFrom?.start.weight ?? pet.weight)
  const catSize = {
    '--cat-width': size.width,
    '--cat-height': size.height,
    '--cat-before-width': previousSize.width,
    '--cat-before-height': previousSize.height,
  } as CSSProperties
  const restingCat = isAdult && decodedCatImages.has(adult) ? adultFrame : kittenFrame
  // Keep the latest decoded pose in view while the next frame is loading.
  const feedingCat =
    isAdult || phase === 'idle' || phase === 'finish'
      ? undefined
      : feedingFrameOrder
          .slice(feedingFrameOrder.indexOf(phase))
          .map((name) => activeCatFrames[name])
          .find(({ image }) => decodedCatImages.has(image))
  const cat = feedingCat ?? restingCat
  const showPetting = petted && decodedCatImages.has(pettedCat)
  const [speech, subline] = petSpeech({
    phase,
    slimming,
    mealName: meal?.name,
    becameAdult,
    growing,
    petted,
    dashboard,
    askedToFeed,
    slimmingMessage,
  })
  const roundsToday = dashboard?.rewardsToday ?? 0

  return (
    <section
      className={styles.garden}
      aria-label="喂养我的宠物"
      data-phase={growing ? 'grow' : phase}
      data-petted={petted}
      style={animationTimes}
    >
      <PetGardenLandscape level={unlocked + 1} />
      <header className={styles.header}>
        <div className={styles.brand}>
          <span className={styles.brandIcon} aria-hidden>
            <PawPrint size={28} />
          </span>
          <div>
            <h1>毛球的小花园</h1>
            <p className={styles.petStage}>{isAdult ? (slimming ? '成年猫 · 减重中' : '成年猫 · 增重中') : '幼猫 · 成长中'}</p>
          </div>
        </div>
        <div className={styles.actions}>
          <PetGardenAudio />
          <div className={`${styles.pill} ${styles.coins}`} title="每完成一轮背词和默写，获得 1 金币">
            <span className={styles.coin} aria-hidden>
              ¥
            </span>
            <span>{dashboard?.coins ?? '—'} 金币</span>
          </div>
          <Link to="/" className={styles.continue}>
            继续背单词挣钱 <ArrowRight size={18} aria-hidden />
          </Link>
        </div>
      </header>

      <div className={styles.stage}>
        {dashboard && (
          <Link to="/word-plan" className={styles.dayBadge}>
            {roundsToday > 0 ? (
              <>
                <Check size={17} aria-hidden /> 今日完成 {roundsToday} 轮 <b>+{roundsToday} 金币</b>
              </>
            ) : (
              <>
                <LockKeyhole size={15} aria-hidden /> {dashboard.plan ? '查看单词计划' : '设置单词计划'}
              </>
            )}
          </Link>
        )}
        <div className={styles.speech} role="status">
          <strong>
            {speech}
            {phase === 'finish' && <span aria-hidden> ♥</span>}
          </strong>
          {subline && <span>{subline}</span>}
        </div>
        <div className={styles.actors}>
          <span className={styles.catShadow} aria-hidden />
          <div className={styles.sparkles} aria-hidden>
            <span>✦</span>
            <span>♥</span>
            <span>✧</span>
            <span>♥</span>
          </div>
          <button type="button" className={styles.catTap} aria-label="摸摸毛球" onClick={petCat} disabled={busyFeeding} style={catSize}>
            {catFrames.map(({ image, alt }) => (
              <img
                key={image}
                className={styles.cat}
                src={image}
                alt={alt}
                aria-hidden={showPetting || image !== cat.image}
                draggable={false}
                onLoad={(event) => decodeCatImage(event.currentTarget, image)}
              />
            ))}
            <span className={styles.pettingPose} aria-hidden={!showPetting}>
              <img className={styles.pettingBody} src={pettedCat} alt="" draggable={false} />
              <img
                className={styles.pettingHead}
                src={pettedCat}
                alt="被小胖手摸着头、眯眼微笑的毛球"
                draggable={false}
                onLoad={(event) => decodeCatImage(event.currentTarget, pettedCat)}
              />
            </span>
          </button>
          {mealInAir && <img className={styles.food} src={meal.image} alt={meal.name} draggable={false} />}
          <div className={styles.mealSpace}>
            {(!busyFeeding || phase === 'reveal') && (
              <button
                type="button"
                className={styles.foodBox}
                onClick={() => void openMeal()}
                aria-label={ready || busyFeeding ? '喂食，打开食物礼盒，喂小猫' : '喂食'}
                disabled={busyFeeding || spendingCoin}
              >
                {!busyFeeding && (
                  <span className={styles.feedPrompt}>
                    <span>喂食</span>
                    <ArrowDown aria-hidden className={styles.feedArrow} strokeWidth={3.5} />
                  </span>
                )}
                <img src={foodBox} alt="" draggable={false} />
                {!ready && !busyFeeding && (
                  <span className={styles.feedLock} title="礼盒未解锁">
                    <LockKeyhole size={20} strokeWidth={2.5} aria-hidden />
                  </span>
                )}
              </button>
            )}
            <div className={styles.bowl} aria-hidden>
              <span className={styles.bowlRim} />
              <span className={styles.bowlBody}>
                <PawPrint size={20} />
              </span>
            </div>
          </div>
        </div>
        {message && (
          <p className={styles.error} role="alert">
            {message}
          </p>
        )}
      </div>

      <footer className={styles.footer}>
        <button type="button" className={styles.petHint} onClick={petCat} disabled={busyFeeding}>
          <Hand size={17} aria-hidden /> 摸摸小猫
        </button>
        <section className={styles.growth} aria-label="小猫成长">
          <div className={styles.growthTop}>
            <strong>毛球 · {pet.weight} 斤</strong>
            <span>
              今天喂了 <b>{dashboard?.fedToday ?? '—'}</b> 次 · 累计喂养 <b>{dashboard?.fedDays ?? '—'}</b> 天
            </span>
          </div>
          <div className={styles.track} role="progressbar" aria-label="花园成长" aria-valuenow={Math.round(growthPercent)}>
            <div className={styles.fill} style={{ width: `${growthPercent}%` }} />
          </div>
          <p className={styles.growthNote}>
            {nextMilestone
              ? `再成长 ${nextMilestone.days - completedDays} 天，花园就会有${nextMilestone.decoration}`
              : '花园里的装饰都解锁啦！'}
          </p>
          {slimming && (
            <div className={styles.slimming}>
              <div>
                <strong>减重目标 {slimTargetWeight} 斤</strong>
                <p>
                  可用减重金币 {dashboard?.slimmingCoins ?? 0} 枚 · 每枚减 {weightLossPerCoin} 斤
                </p>
              </div>
              <button
                type="button"
                className={styles.pill}
                onClick={() => void helpSlim()}
                disabled={busyFeeding || spendingCoin || !dashboard?.slimmingCoins}
              >
                帮毛球减重
              </button>
            </div>
          )}
        </section>
        <span className={styles.level}>
          <Sprout size={18} aria-hidden /> 花园 Lv. {unlocked + 1}
        </span>
      </footer>
    </section>
  )
}
