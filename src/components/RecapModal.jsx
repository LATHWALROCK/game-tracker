import React, { useEffect, useMemo, useState } from 'react'
import Cover from './Cover'
import { THEMES, FALLBACK_THEME } from '../constants'
import { buildYearRecaps } from '../utils/yearRecap'
import { formatCompactDate, formatShortDate } from '../utils/dateFormat'
import { useOverlayClose } from '../hooks/useOverlayClose'
import { CalendarIcon, ClockIcon, CloseIcon, RefreshIcon } from './PsnIcons'

export default function RecapModal({
  isOpen,
  library,
  onClose,
  onOpenSync,
  onSelectGame,
}) {
  const overlayProps = useOverlayClose(onClose)
  const { years, recapsByYear } = useMemo(() => buildYearRecaps(library), [library])
  const [selectedYear, setSelectedYear] = useState(null)

  useEffect(() => {
    if (!isOpen) return
    if (years.length > 0) {
      setSelectedYear((prev) => (prev && years.includes(prev) ? prev : years[0]))
    } else {
      setSelectedYear(null)
    }
  }, [isOpen, years])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const activeRecap = selectedYear != null ? recapsByYear[selectedYear] : null
  const topTheme = activeRecap?.topGame ? (THEMES[activeRecap.topGame.sectionKey] || FALLBACK_THEME) : FALLBACK_THEME

  const handleOpenGame = (item) => {
    if (!item || !onSelectGame) return
    onSelectGame(item.game, item.sectionKey, item.idx)
  }

  return (
    <div className="psn-drawer-backdrop" {...overlayProps}>
      <aside
        className="psn-drawer psn-drawer--wide"
        role="dialog"
        aria-modal="true"
        aria-label="Yearly Gaming Recap"
      >
        {/* Header */}
        <header className="psn-drawer-header recap-drawer-header">
          <div className="psn-drawer-title-group">
            <span className="psn-drawer-emblem recap-drawer-emblem" aria-hidden="true">
              <CalendarIcon size={17} />
            </span>
            <div className="psn-drawer-headings">
              <h2 className="psn-drawer-title">Yearly Recap</h2>
              <p className="psn-drawer-subtitle">
                {years.length > 0
                  ? `${years[years.length - 1]}${years.length > 1 ? `–${years[0]}` : ''} • Based on PSN last-played activity`
                  : 'Your PlayStation year-by-year breakdown'}
              </p>
            </div>
          </div>

          <div className="psn-drawer-header-actions">
            <button
              type="button"
              className="psn-drawer-close"
              onClick={onClose}
              aria-label="Close Yearly Recap"
            >
              <CloseIcon size={16} />
            </button>
          </div>
        </header>

        {/* Empty State (no lastPlayedAt dates yet) */}
        {!activeRecap ? (
          <div className="psn-drawer-body">
            <div className="psn-hub-empty">
              <div className="psn-hub-empty-orb">
                <CalendarIcon size={22} />
              </div>
              <p className="psn-hub-empty-title">No play dates synced yet</p>
              <p className="psn-hub-empty-desc">
                Run a quick PlayStation Sync to pull last-played dates for your games and unlock yearly recaps.
              </p>
              {onOpenSync && (
                <button
                  type="button"
                  className="btn btn-psn"
                  onClick={() => {
                    onClose()
                    onOpenSync()
                  }}
                >
                  <RefreshIcon size={15} />
                  <span>Open Sync PSN</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Year Selector Pills */}
            <div className="psn-feed-controls recap-controls">
              <div className="psn-seg-rail" role="tablist" aria-label="Select recap year">
                {years.map((yr) => {
                  const rec = recapsByYear[yr]
                  const active = yr === activeRecap.year
                  return (
                    <button
                      key={yr}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`psn-seg-tab ${active ? 'is-active' : ''}`}
                      onClick={() => setSelectedYear(yr)}
                    >
                      <span>{yr}</span>
                      <span className="psn-seg-count">{rec.gamesCount}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Recap Body */}
            <div className="psn-hub-scroll">
              <div className="recap-stack">
                {/* Top KPI Strip */}
              <div className="recap-kpi-grid">
                <div className="recap-kpi-card">
                  <span className="recap-kpi-val">{activeRecap.gamesCount}</span>
                  <span className="recap-kpi-lbl">
                    {activeRecap.gamesCount === 1 ? 'Game Played' : 'Games Played'}
                  </span>
                </div>
                <div className="recap-kpi-card">
                  <span className="recap-kpi-val">
                    {activeRecap.totalHours.toLocaleString()}
                    <span className="recap-kpi-unit">h</span>
                  </span>
                  <span className="recap-kpi-lbl">Hours Logged</span>
                </div>
                <div className="recap-kpi-card">
                  <span className="recap-kpi-val">{activeRecap.startedCount}</span>
                  <span className="recap-kpi-lbl">Started in {activeRecap.year}</span>
                </div>
              </div>

              {/* #1 Spotlight Game */}
              {activeRecap.topGame && (
                <button
                  type="button"
                  className="recap-spotlight"
                  style={{ '--spot-color': topTheme.color, '--spot-border': topTheme.border }}
                  onClick={() => handleOpenGame(activeRecap.topGame)}
                >
                  {activeRecap.topGame.game.cover && (
                    <img
                      src={activeRecap.topGame.game.cover}
                      alt=""
                      aria-hidden="true"
                      className="recap-spotlight-bg"
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <div className="recap-spotlight-scrim" aria-hidden="true" />
                  <div className="recap-spotlight-inner">
                    <div className="recap-spotlight-cover">
                      <Cover
                        src={activeRecap.topGame.game.cover}
                        alt={activeRecap.topGame.game.name}
                        className="psn-hub-thumb-img"
                        placeholderClassName="psn-hub-thumb-placeholder"
                      />
                    </div>
                    <div className="recap-spotlight-copy">
                      <span className="recap-spotlight-kicker">
                        {activeRecap.topGame.hours > 0
                          ? `Top Title of ${activeRecap.year}`
                          : `Latest Title of ${activeRecap.year}`}
                      </span>
                      <span className="recap-spotlight-title">{activeRecap.topGame.game.name}</span>
                      <div className="recap-spotlight-meta">
                        {activeRecap.topGame.hours > 0 && (
                          <span className="recap-spot-pill">
                            <ClockIcon size={12} />
                            <span>{activeRecap.topGame.hours}h</span>
                          </span>
                        )}
                        <span className="recap-spot-date">
                          Last played {formatShortDate(activeRecap.topGame.lastPlayedAt)}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              )}

              {/* Monthly Activity Timeline */}
              <section className="recap-block" aria-label={`Monthly activity in ${activeRecap.year}`}>
                <div className="recap-block-head">
                  <span className="recap-block-title">Activity by Month</span>
                  <span className="recap-block-sub">
                    {activeRecap.activeMonths} active {activeRecap.activeMonths === 1 ? 'month' : 'months'}
                  </span>
                </div>
                <div className="recap-months-chart">
                  {activeRecap.months.map((m) => {
                    const pct = m.count > 0 ? Math.max(18, Math.round((m.count / activeRecap.maxMonthCount) * 100)) : 6
                    return (
                      <div
                        key={m.monthIdx}
                        className={`recap-month-col ${m.count > 0 ? 'has-activity' : ''}`}
                        title={
                          m.count > 0
                            ? `${m.label} ${activeRecap.year}: ${m.count} ${m.count === 1 ? 'game' : 'games'}${m.hours > 0 ? ` (${m.hours}h)` : ''}`
                            : `${m.label} ${activeRecap.year}: No last-played activity`
                        }
                      >
                        <span className="recap-month-count">{m.count > 0 ? m.count : ''}</span>
                        <div className="recap-month-track">
                          <div className="recap-month-fill" style={{ height: `${pct}%` }} />
                        </div>
                        <span className="recap-month-lbl">{m.label}</span>
                      </div>
                    )
                  })}
                </div>
              </section>

              {/* Shelf Mix */}
              {activeRecap.sections.length > 0 && (
                <section className="recap-block" aria-label="Shelves in recap year">
                  <div className="recap-block-head">
                    <span className="recap-block-title">Shelf Mix</span>
                  </div>
                  <div className="split-bar">
                    {activeRecap.sections.map((s) => (
                      <div
                        key={s.key}
                        className="split-seg"
                        style={{
                          flexGrow: s.count,
                          background: (THEMES[s.key] || FALLBACK_THEME).color,
                          cursor: 'default',
                        }}
                        title={`${s.label}: ${s.count}`}
                      />
                    ))}
                  </div>
                  <div className="recap-shelf-pills">
                    {activeRecap.sections.map((s) => {
                      const theme = THEMES[s.key] || FALLBACK_THEME
                      return (
                        <span key={s.key} className="recap-shelf-chip">
                          <span className="recap-shelf-dot" style={{ background: theme.color }} aria-hidden="true" />
                          <span>{s.icon} {s.label}</span>
                          <strong>{s.count}</strong>
                        </span>
                      )
                    })}
                  </div>
                </section>
              )}

              {/* Ranked Games List */}
              <section className="recap-block" aria-label={`Games played in ${activeRecap.year}`}>
                <div className="recap-block-head">
                  <span className="recap-block-title">Titles Played in {activeRecap.year}</span>
                  <span className="recap-block-sub">{activeRecap.gamesCount} total</span>
                </div>
                <div className="recap-games-list">
                  {activeRecap.games.map((item, idx) => {
                    const theme = THEMES[item.sectionKey] || FALLBACK_THEME
                    return (
                      <button
                        key={item.game._id || `${item.sectionKey}-${item.game.name}-${idx}`}
                        type="button"
                        className="recap-game-row"
                        onClick={() => handleOpenGame(item)}
                      >
                        <span className="recap-game-rank">#{idx + 1}</span>
                        <div className="recap-game-cover">
                          <Cover
                            src={item.game.cover}
                            alt={item.game.name}
                            className="psn-hub-thumb-img"
                            placeholderClassName="psn-hub-thumb-placeholder"
                          />
                        </div>
                        <div className="recap-game-info">
                          <span className="recap-game-name">{item.game.name}</span>
                          <span className="recap-game-sub">
                            <span
                              className="recap-shelf-dot"
                              style={{ background: theme.color }}
                              aria-hidden="true"
                            />
                            <span>{item.sectionLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatCompactDate(item.lastPlayedAt)}</span>
                          </span>
                        </div>
                        {item.hours > 0 && (
                          <span className="recap-game-hours">{item.hours}h</span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </section>
              </div>
            </div>
          </>
        )}

        <footer className="psn-drawer-footer psn-drawer-footer--end">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </footer>
      </aside>
    </div>
  )
}
