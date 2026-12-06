import React, { useState, useEffect, useMemo, useRef } from 'react'
import Cover from './Cover'
import PlayStationLogo from './PlayStationLogo'
import { findGameById, normalizeTitle } from '../utils/psnDiff'
import { formatShortDate } from '../utils/dateFormat'
import { THEMES, FALLBACK_THEME, allowsHours } from '../constants'
import { useOverlayClose } from '../hooks/useOverlayClose'
import {
  ArrowLeftIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
} from './PsnIcons'

function findStoreLibraryMatch(library, item) {
  if (!library || typeof library !== 'object' || !item?.name) return null
  const normItem = normalizeTitle(item.name)
  const normRaw = item.rawName ? normalizeTitle(item.rawName) : normItem
  if (!normItem && !normRaw) return null

  const mappings = library._psn_rules?.mappings || []
  for (const rule of mappings) {
    const ruleNorm = rule.psnTitleNorm || normalizeTitle(rule.sourceName)
    if (ruleNorm && (ruleNorm === normItem || ruleNorm === normRaw)) {
      const target = findGameById(library, rule.targetGameId)
      if (target) return { ...target, viaMapping: true }
    }
  }

  for (const [sectionKey, section] of Object.entries(library)) {
    if (sectionKey.startsWith('_') || !Array.isArray(section?.games)) continue
    for (let idx = 0; idx < section.games.length; idx++) {
      const game = section.games[idx]
      const gNorm = normalizeTitle(game?.name)
      if (!gNorm) continue
      if (gNorm === normItem || gNorm === normRaw) {
        if (game.mappedTo?._id) {
          const redirected = findGameById(library, game.mappedTo._id)
          if (redirected) return { ...redirected, viaMapping: true }
        }
        return { sectionKey, idx, game, viaMapping: false }
      }
    }
  }

  return null
}

function computeStoreUpdates(existing, item, targetSection) {
  const game = existing.game
  const psn = item.psnMatch
  const ignoreSync = Boolean(game.ignoreFromPsnSync)
  const trackHours = allowsHours(targetSection)

  let hasHoursUpdate = false
  let nextHours = undefined
  let hoursDiff = 0
  if (!ignoreSync && psn && trackHours) {
    const psnHours = Number(psn.hoursPlayed) || 0
    const curHours = Number(game.hoursPlayed) || 0
    const diff = Math.round((psnHours - curHours) * 10) / 10
    if (psnHours > curHours && diff >= 0.1) {
      hasHoursUpdate = true
      nextHours = psnHours
      hoursDiff = diff
    }
  }

  const savedLastMs = game.lastPlayedAt ? Date.parse(game.lastPlayedAt) : 0
  const psnLastMs = psn?.lastPlayedAt ? Date.parse(psn.lastPlayedAt) : 0
  const savedFirstMs = game.firstPlayedAt ? Date.parse(game.firstPlayedAt) : 0
  const psnFirstMs = psn?.firstPlayedAt ? Date.parse(psn.firstPlayedAt) : 0

  const hasLastDateUpdate = Boolean(!ignoreSync && psnLastMs && (!savedLastMs || psnLastMs > savedLastMs + 1000))
  const hasFirstDateUpdate = Boolean(!ignoreSync && psnFirstMs && (!savedFirstMs || psnFirstMs < savedFirstMs - 1000))
  const hasDateUpdate = hasLastDateUpdate || hasFirstDateUpdate

  const hasCoverUpdate = !game.cover && Boolean(item.cover)
  const hasTitleUpdate = Boolean(
    !existing.viaMapping &&
    item.name &&
    game.name.trim().toLowerCase() !== item.name.trim().toLowerCase()
  )

  return {
    hasAnyUpdate: hasHoursUpdate || hasDateUpdate || hasCoverUpdate || hasTitleUpdate,
    hasHoursUpdate,
    nextHours,
    hoursDiff,
    currentHours: Number(game.hoursPlayed) || 0,
    hasDateUpdate,
    hasLastDateUpdate,
    hasFirstDateUpdate,
    nextFirstPlayedAt: hasFirstDateUpdate ? psn.firstPlayedAt : undefined,
    nextLastPlayedAt: hasLastDateUpdate ? psn.lastPlayedAt : undefined,
    hasCoverUpdate,
    hasTitleUpdate,
  }
}

export default function PsnStoreModal({
  isOpen,
  library,
  fromSync = false,
  onClose,
  onAddGame,
  onUpdateGame,
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [error, setError] = useState('')
  const [rowSections, setRowSections] = useState({})
  const [savingKey, setSavingKey] = useState(null)

  const inputRef = useRef(null)
  const abortRef = useRef(null)
  const overlayProps = useOverlayClose(onClose)

  const sectionsList = useMemo(() => {
    if (!library) return []
    return Object.entries(library)
      .filter(([k, sec]) => !k.startsWith('_') && Array.isArray(sec?.games))
      .map(([key, sec]) => ({
        key,
        label: sec.label || key,
        icon: sec.icon || '',
      }))
  }, [library])

  const wantToPlaySection = useMemo(() => {
    if (sectionsList.some((s) => s.key === 'wishlist')) return 'wishlist'
    const byLabel = sectionsList.find((s) => s.label?.toLowerCase().includes('want to play'))
    return byLabel?.key || sectionsList[0]?.key || 'wishlist'
  }, [sectionsList])

  useEffect(() => {
    if (!isOpen) return
    abortRef.current?.abort()
    setQuery('')
    setResults([])
    setSearching(false)
    setHasSearched(false)
    setError('')
    setRowSections({})
    setSavingKey(null)

    const focusTimer = setTimeout(() => inputRef.current?.focus(), 60)
    return () => clearTimeout(focusTimer)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  useEffect(() => () => abortRef.current?.abort(), [])

  if (!isOpen) return null

  const runSearch = async (e) => {
    e?.preventDefault()
    const trimmed = query.trim()
    if (!trimmed) return

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setSearching(true)
    setHasSearched(true)
    setError('')
    try {
      const res = await fetch(`/api/psn/search?q=${encodeURIComponent(trimmed)}&limit=16`, {
        signal: controller.signal,
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(payload.error || `Search failed (${res.status})`)
      }
      setResults(Array.isArray(payload.results) ? payload.results : [])
    } catch (err) {
      if (err.name === 'AbortError') return
      setResults([])
      setError(err.message || 'Failed to search PlayStation Store')
    } finally {
      if (abortRef.current === controller) {
        setSearching(false)
      }
    }
  }

  const handleAdd = async (item, itemKey, targetSection) => {
    if (!onAddGame || savingKey) return
    setSavingKey(itemKey)
    try {
      const psn = item.psnMatch
      await onAddGame({
        section: targetSection,
        name: item.name,
        coverUrl: item.cover || '',
        hoursPlayed: allowsHours(targetSection) && psn?.hoursPlayed > 0 ? psn.hoursPlayed : undefined,
        firstPlayedAt: psn?.firstPlayedAt || undefined,
        lastPlayedAt: psn?.lastPlayedAt || undefined,
      })
    } finally {
      setSavingKey(null)
    }
  }

  const handleUpdate = async (existing, item, itemKey, targetSection, updates) => {
    if (!onUpdateGame || savingKey) return
    setSavingKey(itemKey)
    try {
      await onUpdateGame(existing.game._id, {
        section: targetSection,
        name: updates.hasTitleUpdate ? item.name : existing.game.name,
        coverUrl: updates.hasCoverUpdate ? item.cover : undefined,
        hoursPlayed: updates.hasHoursUpdate ? updates.nextHours : undefined,
        omitHours: !updates.hasHoursUpdate,
        firstPlayedAt: updates.nextFirstPlayedAt,
        lastPlayedAt: updates.nextLastPlayedAt,
      })
    } finally {
      setSavingKey(null)
    }
  }

  return (
    <div className="psn-drawer-backdrop psn-drawer-backdrop--stacked" {...overlayProps}>
      <aside
        className="psn-drawer psn-drawer--wide"
        role="dialog"
        aria-modal="true"
        aria-label="PlayStation Store Search"
      >
        {/* Top Console Header */}
        <header className="psn-drawer-header">
          <div className="psn-drawer-title-group">
            {fromSync ? (
              <button
                type="button"
                className="psn-drawer-back"
                onClick={onClose}
                aria-label="Back to PlayStation Sync"
                title="Back to PlayStation Sync"
              >
                <ArrowLeftIcon size={16} />
              </button>
            ) : (
              <span className="psn-drawer-emblem" aria-hidden="true">
                <PlayStationLogo size={18} color="#ffffff" />
              </span>
            )}
            <div className="psn-drawer-headings">
              <h2 className="psn-drawer-title">PlayStation Store</h2>
              <p className="psn-drawer-subtitle">
                Search full games by keyword to add or apply pending updates
              </p>
            </div>
          </div>

          <div className="psn-drawer-header-actions">
            <button
              type="button"
              className="psn-drawer-close"
              onClick={onClose}
              aria-label="Close PlayStation Store"
            >
              <CloseIcon size={16} />
            </button>
          </div>
        </header>

        {/* Search Controls */}
        <div className="psn-feed-controls">
          <form className="psn-store-search-form" onSubmit={runSearch}>
            <div className="psn-hub-search-wrap">
              <span className="psn-hub-search-icon" aria-hidden="true">
                <SearchIcon size={14} />
              </span>
              <input
                ref={inputRef}
                type="text"
                placeholder="Search full games (e.g. Elden Ring, Spider-Man)…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="psn-hub-search-input"
              />
              {query && (
                <button
                  type="button"
                  className="psn-hub-search-clear"
                  onClick={() => {
                    setQuery('')
                    setResults([])
                    setHasSearched(false)
                    setError('')
                    inputRef.current?.focus()
                  }}
                  aria-label="Clear search"
                >
                  <CloseIcon size={12} />
                </button>
              )}
            </div>

            <button
              type="submit"
              className="btn btn-psn psn-store-search-submit"
              disabled={!query.trim() || searching}
            >
              <SearchIcon size={14} />
              <span>{searching ? 'Searching…' : 'Search'}</span>
            </button>
          </form>

          {hasSearched && !searching && !error && (
            <div className="psn-store-toolbar-meta">
              <span className="psn-store-result-count">
                {results.length} full {results.length === 1 ? 'game' : 'games'}
              </span>
            </div>
          )}
        </div>

        {/* Results Stream */}
        <div className="psn-hub-scroll psn-feed-scroll">
          {searching ? (
            <div className="psn-hub-loading-inline">
              <div className="psn-radar-ring psn-radar-ring--sm" aria-hidden="true">
                <PlayStationLogo size={20} color="#60a5fa" />
              </div>
              <p className="psn-hub-loading-label">Searching PlayStation Store…</p>
            </div>
          ) : error ? (
            <div className="psn-hub-empty">
              <div className="psn-hub-alert" role="alert">
                <span>{error}</span>
              </div>
              <button type="button" className="btn btn-tiny btn-ghost" onClick={runSearch}>
                Try Again
              </button>
            </div>
          ) : !hasSearched ? (
            <div className="psn-hub-empty">
              <div className="psn-hub-empty-orb">
                <PlayStationLogo size={22} color="#60a5fa" />
              </div>
              <p className="psn-hub-empty-title">Search PlayStation Store</p>
              <p className="psn-hub-empty-desc">
                Find full games by keyword to add straight to Want to Play or apply new hours, play dates, and artwork to games already in your library.
              </p>
            </div>
          ) : results.length === 0 ? (
            <div className="psn-hub-empty">
              <div className="psn-hub-empty-orb">
                <SearchIcon size={18} />
              </div>
              <p className="psn-hub-empty-title">No full games found</p>
              <p className="psn-hub-empty-desc">
                No full PlayStation Store titles matched “{query.trim()}”.
              </p>
            </div>
          ) : (
            <div className="psn-diff-list">
              {results.map((item) => {
                const itemKey = `${item.type}-${item.id}`
                const existing = findStoreLibraryMatch(library, item)
                const existingSec = existing ? library?.[existing.sectionKey] : null
                const existingTheme = existing ? (THEMES[existing.sectionKey] || FALLBACK_THEME) : null
                const targetSection = rowSections[itemKey] || (existing ? existing.sectionKey : wantToPlaySection)
                const isSaving = savingKey === itemKey
                const updates = existing ? computeStoreUpdates(existing, item, targetSection) : null
                const psn = item.psnMatch

                const cardStateClass = existing
                  ? updates?.hasAnyUpdate
                    ? 'is-selected'
                    : 'is-synced'
                  : ''

                return (
                  <div key={itemKey} className={`psn-diff-card psn-store-card ${cardStateClass}`}>
                    <div className="psn-diff-card-main">
                      <div className="psn-diff-cover">
                        <Cover
                          src={item.cover}
                          alt={item.name}
                          className="psn-hub-thumb-img"
                          placeholderClassName="psn-hub-thumb-placeholder"
                        />
                      </div>

                      <div className="psn-diff-content">
                        <div className="psn-diff-title-row">
                          <span className="psn-diff-title">{item.name}</span>
                          {item.classification && (
                            <span className="psn-store-class-pill">{item.classification}</span>
                          )}
                        </div>

                        <div className="psn-diff-meta-row">
                          {item.platforms?.length > 0 && (
                            <span className="psn-store-platforms">
                              {item.platforms.join(' · ')}
                            </span>
                          )}

                          {existing ? (
                            <>
                              <span
                                className="psn-store-lib-badge"
                                style={{
                                  '--badge-color': existingTheme.color,
                                  '--badge-bg': existingTheme.border,
                                }}
                              >
                                <CheckIcon size={11} />
                                <span>
                                  In {existingSec?.icon ? `${existingSec.icon} ` : ''}
                                  {existingSec?.label || existing.sectionKey}
                                </span>
                              </span>

                              {updates?.hasHoursUpdate && (
                                <span className="psn-store-update-chip">
                                  {updates.currentHours}h → {updates.nextHours}h (+{updates.hoursDiff}h)
                                </span>
                              )}

                              {updates?.hasLastDateUpdate && (
                                <span className="psn-store-update-chip">
                                  Played {formatShortDate(updates.nextLastPlayedAt)}
                                </span>
                              )}

                              {updates?.hasCoverUpdate && (
                                <span className="psn-store-update-chip">Cover art</span>
                              )}

                              {updates?.hasTitleUpdate && (
                                <span className="psn-store-update-chip">Update title</span>
                              )}
                            </>
                          ) : psn ? (
                            <span className="psn-meta-hours">
                              <ClockIcon size={12} />
                              <span>
                                {psn.hoursPlayed > 0 ? `${psn.hoursPlayed}h on PSN` : 'Played on PSN'}
                                {psn.lastPlayedAt ? ` · ${formatShortDate(psn.lastPlayedAt)}` : ''}
                              </span>
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {!existing && (
                      <div className="psn-store-row-actions">
                        <select
                          value={targetSection}
                          onChange={(e) =>
                            setRowSections((prev) => ({ ...prev, [itemKey]: e.target.value }))
                          }
                          className="psn-inline-select"
                          aria-label={`Shelf for ${item.name}`}
                          disabled={isSaving}
                        >
                          {sectionsList.map((sec) => (
                            <option key={sec.key} value={sec.key}>
                              {sec.icon} {sec.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-tiny btn-primary psn-store-add-btn"
                          onClick={() => handleAdd(item, itemKey, targetSection)}
                          disabled={Boolean(savingKey)}
                        >
                          <PlusIcon size={12} />
                          <span>{isSaving ? 'Adding…' : 'Add'}</span>
                        </button>
                      </div>
                    )}

                    {existing && updates?.hasAnyUpdate && onUpdateGame && (
                      <div className="psn-store-row-actions">
                        <button
                          type="button"
                          className="btn btn-tiny btn-psn psn-store-add-btn"
                          onClick={() => handleUpdate(existing, item, itemKey, targetSection, updates)}
                          disabled={Boolean(savingKey)}
                        >
                          <RefreshIcon size={12} />
                          <span>{isSaving ? 'Updating…' : 'Update'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <footer className="psn-drawer-footer psn-drawer-footer--end">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            {fromSync ? (
              <>
                <ArrowLeftIcon size={14} />
                <span>Back to Sync</span>
              </>
            ) : (
              <span>Done</span>
            )}
          </button>
        </footer>
      </aside>
    </div>
  )
}
