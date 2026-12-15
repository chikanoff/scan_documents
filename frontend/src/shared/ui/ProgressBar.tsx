import type { Tone } from './Pill'

interface ProgressBarProps {
  percent: number
  tone?: Tone
  active?: boolean
  showLabel?: boolean
}

export function ProgressBar({ percent, tone = 'active', active = false, showLabel = true }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)))
  return (
    <div className="progress">
      <div className="progress__track">
        <div
          className={`progress__fill tone-${tone}${active ? ' is-active' : ''}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
      {showLabel && <span className="progress__pct">{clamped}%</span>}
    </div>
  )
}
