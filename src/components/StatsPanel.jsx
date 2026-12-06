import React from 'react'
import { THEMES, FALLBACK_THEME } from '../constants'
import { computeStats } from '../utils/gameStats'
import { CalendarIcon } from './PsnIcons'

export default function StatsPanel({ data, focusedSection = null, onToggleSection, onOpenRecap }) {
  const stats = computeStats(data)
  const themeOf = key => THEMES[key] || FALLBACK_THEME

  // A zero-count section would render as a stray sliver between the 2px gaps.
  const segments = stats.sections.filter(s => s.count > 0)

  return (
    <div className="stats-panel">

      {/* Two headline numbers lead — they're the whole-library totals */}
      <div className="stats-headline">
        <div className="stat-lead">
          <span className="stat-lead-label">Total games</span>
          <span className="stat-lead-value">{stats.totalGames}</span>
        </div>
        <div className="stat-lead">
          <span className="stat-lead-label">Hours played</span>
          <span className="stat-lead-value">
            {stats.totalHours.toLocaleString()}<span className="stat-lead-unit">h</span>
          </span>
        </div>
      </div>

      {/* Part-to-whole: how the library splits across sections */}
      {stats.totalGames > 0 && (
        <div className={`stats-split ${focusedSection ? 'has-filter' : ''}`}>
          <div className="stats-split-head">
            <span className="stats-split-label">Library split</span>
            {onOpenRecap && (
              <button
                type="button"
                className="stats-recap-btn"
                onClick={onOpenRecap}
                title="View year-by-year gaming recap"
              >
                <CalendarIcon size={12} />
                <span>Yearly Recap</span>
              </button>
            )}
          </div>

          <div className="split-bar" role="group" aria-label="Filter library by section">
            {segments.map(s => {
              const isActive = focusedSection === s.key
              const isDimmed = Boolean(focusedSection && !isActive)
              return (
                <button
                  key={s.key}
                  type="button"
                  className={`split-seg ${isActive ? 'is-active' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                  style={{ flexGrow: s.count, background: themeOf(s.key).color }}
                  onClick={() => onToggleSection?.(s.key)}
                  aria-pressed={isActive}
                  aria-label={isActive ? `Show all shelves (currently ${s.label})` : `Show only ${s.label} (${s.count})`}
                  title={isActive ? `Show all shelves` : `Show only ${s.label}`}
                />
              )
            })}
          </div>

          {/* Legend carries identity and every value, so nothing is colour-only
              or hidden behind a hover */}
          <ul className="split-legend">
            {stats.sections.map(s => {
              const theme = themeOf(s.key)
              const isActive = focusedSection === s.key
              const isDimmed = Boolean(focusedSection && !isActive)
              return (
                <li key={s.key} className="split-legend-item">
                  <button
                    type="button"
                    className={`split-legend-btn ${isActive ? 'is-active' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                    style={{ '--seg-color': theme.color, '--seg-border': theme.border }}
                    onClick={() => onToggleSection?.(s.key)}
                    aria-pressed={isActive}
                    title={isActive ? 'Show all shelves' : `Show only ${s.label}`}
                  >
                    <span
                      className="split-legend-dot"
                      style={{ background: theme.color }}
                      aria-hidden="true"
                    />
                    <span className="split-legend-icon" aria-hidden="true">{s.icon}</span>
                    <span className="split-legend-name">{s.label}</span>
                    <span className="split-legend-count">{s.count}</span>
                    <span className="split-legend-pct">{Math.round(s.percent)}%</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
