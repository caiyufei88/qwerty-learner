import styles from './practiceHeatmap.module.css'
import { localDay } from './progress'
import type { PracticeMode } from './progress'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { CSSProperties } from 'react'
import { useState } from 'react'

type View = 'month' | 'year'
type Period = { year: number; month: number }
type CalendarDay = { day: string; count: number }

const weekdays = ['一', '二', '三', '四', '五', '六', '日']
const bands = ['0 词', '1–5 词', '6–10 词', '11–20 词', '21 词以上']

function mondayIndex(date: Date) {
  return (date.getDay() + 6) % 7
}

function intensity(count: number) {
  if (count === 0) return 0
  if (count <= 5) return 1
  if (count <= 10) return 2
  if (count <= 20) return 3
  return 4
}

function DayCell({
  date,
  day,
  count,
  today,
  practiceLabel,
  showDate,
  style,
}: CalendarDay & { date: Date; today: string; practiceLabel: string; showDate?: boolean; style?: CSSProperties }) {
  const label = `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日，${practiceLabel} ${count} 个`
  return (
    <span
      className={styles.day}
      role="img"
      aria-label={label}
      aria-current={day === today ? 'date' : undefined}
      title={label}
      data-date={day}
      data-level={intensity(count)}
      style={style}
    >
      {showDate && (
        <>
          <span>{date.getDate()}</span>
          {count > 0 && <span className={styles.count}>{count} 词</span>}
        </>
      )}
    </span>
  )
}

export default function PracticeHeatmap({
  today,
  history,
  mode,
  yearOnly = false,
}: {
  today: string
  history: CalendarDay[]
  mode: PracticeMode
  yearOnly?: boolean
}) {
  const practiceLabel = mode === 'reading' ? '背词' : '默写'
  const titleId = `${mode}-heatmap-title`
  const [selectedView, setView] = useState<View>('month')
  const view = yearOnly ? 'year' : selectedView
  const [selected, setSelected] = useState<Period>()
  const [thisYear, thisMonth] = today.split('-').map(Number)
  const { year, month } = selected ?? { year: thisYear, month: thisMonth }
  const startMonth = view === 'year' ? 0 : month - 1
  const endMonth = view === 'year' ? 12 : month
  const lastDay = new Date(year, endMonth, 0)
  const counts = new Map(history.map(({ day, count }) => [day, count]))
  const days: (CalendarDay & { date: Date })[] = []

  // Construct calendar dates in local time. A week grid should not lose days when the clock changes.
  for (let offset = 1; ; offset += 1) {
    const date = new Date(year, startMonth, offset)
    if (date > lastDay) break
    const day = localDay(date)
    days.push({ date, day, count: counts.get(day) ?? 0 })
  }

  const firstWeekday = mondayIndex(new Date(year, startMonth, 1))
  const weeks = Math.ceil((firstWeekday + days.length) / 7)
  const total = days.reduce((sum, day) => sum + day.count, 0)
  const activeDays = days.filter(({ count }) => count > 0).length
  const latestYear = yearOnly ? thisYear + 1 : thisYear
  const canGoForward = year < latestYear || (view === 'month' && year === thisYear && month < thisMonth)

  function changePeriod(step: number) {
    const next = view === 'year' ? new Date(year + step, month - 1, 1) : new Date(year, month - 1 + step, 1)
    const nextYear = next.getFullYear()
    const nextMonth = nextYear === thisYear ? Math.min(next.getMonth() + 1, thisMonth) : next.getMonth() + 1
    setSelected({ year: nextYear, month: nextMonth })
  }

  return (
    <section className={`${styles.card} ${view === 'year' ? styles.yearCard : ''}`} aria-labelledby={titleId}>
      <header className={styles.heading}>
        <h2 id={titleId}>{practiceLabel}热力图</h2>
        {!yearOnly && (
          <div className={styles.switcher} role="group" aria-label="显示范围">
            <button type="button" aria-pressed={view === 'month'} onClick={() => setView('month')}>
              按月
            </button>
            <button type="button" aria-pressed={view === 'year'} onClick={() => setView('year')}>
              按年
            </button>
          </div>
        )}
      </header>

      <div className={styles.toolbar}>
        <div className={styles.periodControls}>
          <button
            type="button"
            className={styles.arrow}
            aria-label={view === 'month' ? '上个月' : '上一年'}
            onClick={() => changePeriod(-1)}
          >
            <ChevronLeft size={17} aria-hidden />
          </button>
          <h3 aria-live="polite">
            {year} 年{view === 'month' ? ` ${month} 月` : ''}
          </h3>
          <button
            type="button"
            className={styles.arrow}
            aria-label={view === 'month' ? '下个月' : '下一年'}
            disabled={!canGoForward}
            onClick={() => changePeriod(1)}
          >
            <ChevronRight size={17} aria-hidden />
          </button>
        </div>
        <p className={styles.summary}>
          累计{practiceLabel} <b>{total}</b> 个 · {practiceLabel} <b>{activeDays}</b> 天
        </p>
      </div>

      {view === 'month' ? (
        <div className={styles.month} role="group" aria-label="月度日历">
          {weekdays.map((weekday) => (
            <span className={styles.weekday} key={weekday} aria-hidden>
              {weekday}
            </span>
          ))}
          {days.map((day, index) => (
            <DayCell
              key={day.day}
              {...day}
              today={today}
              practiceLabel={practiceLabel}
              showDate
              style={index === 0 ? { gridColumnStart: firstWeekday + 1 } : undefined}
            />
          ))}
        </div>
      ) : (
        <div className={styles.yearScroll} role="region" aria-label="年度日历" tabIndex={0}>
          <div className={styles.year} style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}>
            {days.map(({ date, day }, index) => {
              if (date.getDate() !== 1) return null
              const column = Math.floor((firstWeekday + index) / 7) + 1
              return (
                <span className={styles.monthLabel} key={day} style={{ gridColumn: `${column} / span 4`, gridRow: 1 }} aria-hidden>
                  {date.getMonth() + 1}月
                </span>
              )
            })}
            {days.map((day, index) => {
              const position = firstWeekday + index
              return (
                <DayCell
                  key={day.day}
                  {...day}
                  today={today}
                  practiceLabel={practiceLabel}
                  style={{ gridColumn: Math.floor(position / 7) + 1, gridRow: (position % 7) + 2 }}
                />
              )
            })}
          </div>
        </div>
      )}

      <div className={styles.legend} aria-label={`颜色和${practiceLabel}量`}>
        <span>{practiceLabel}少</span>
        {bands.map((band, level) => (
          <span className={styles.swatch} role="img" aria-label={band} title={band} data-level={level} key={band} />
        ))}
        <span>{practiceLabel}多</span>
      </div>
    </section>
  )
}
