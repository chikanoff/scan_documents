import type { ReactNode } from 'react'
import type { Tone } from './Pill'

interface StatCardProps {
  label: string
  value: ReactNode
  icon: ReactNode
  tone?: Tone
  hint?: string
  active?: boolean
  onClick?: () => void
}

export function StatCard({ label, value, icon, tone = 'neutral', hint, active, onClick }: StatCardProps) {
  const content = (
    <>
      <div className="stat-card__top">
        <span className="stat-card__label">{label}</span>
        <span className={`stat-card__icon tone-${tone}`}>{icon}</span>
      </div>
      <div className="stat-card__value">{value}</div>
      {hint && <div className="stat-card__hint">{hint}</div>}
    </>
  )

  if (!onClick) {
    return <div className="stat-card">{content}</div>
  }

  return (
    <button
      type="button"
      className={`stat-card${active ? ' is-active' : ''}`}
      onClick={onClick}
      aria-pressed={active}
    >
      {content}
    </button>
  )
}
