import type { ReactNode } from 'react'

export type Tone = 'neutral' | 'active' | 'success' | 'warning' | 'error'

interface PillProps {
  tone?: Tone
  dot?: boolean
  children: ReactNode
}

export function Pill({ tone = 'neutral', dot = true, children }: PillProps) {
  return (
    <span className={`pill pill--${tone}`}>
      {dot && <span className="pill__dot" />}
      {children}
    </span>
  )
}
