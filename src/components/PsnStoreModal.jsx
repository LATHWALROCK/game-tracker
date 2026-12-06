import React, { useState, useEffect, useMemo, useRef } from 'react'
import Cover from './Cover'
import PlayStationLogo from './PlayStationLogo'
import { findMatchingGame } from '../utils/psnDiff'
import { THEMES, FALLBACK_THEME } from '../constants'
import { useOverlayClose } from '../hooks/useOverlayClose'
import {
  ArrowLeftIcon,
  CheckIcon,
  CloseIcon,
  PlusIcon,
  SearchIcon,
} from './PsnIcons'

export default function PsnStoreModal({
  isOpen,
  library,
  fromSync = false,
  onClose,
  onAddGame,
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [error, setError] = useState('')
  const [rowSections, setRowSections] = useState({})
  const [addingKey, setAddingKey] = useState(null)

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
    setAddingKey(null)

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
    if (!onAddGame || addingKey) return
    setAddingKey(itemKey)
    try {
      await onAddGame({
        section: targetSection,
        name: item.name,
        coverUrl: item.cover || '',
      })
    } finally {
      setAddingKey(null)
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
                Search any Store game by keyword and add it straight to a shelf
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

        {/* Search & Shelf Controls */}
        <div className="psn-feed-controls">
          <form className="psn-store-search-form" onSubmit={runSearch}>
            <div className="psn-hub-search-wrap">
              <span className="psn-hub-search-icon" aria-hidden="true">
                <SearchIcon size={14} />
              </span>
              <input
                ref={inputRef}
                type="text"
                placeholder="Search PS Store (e.g. Elden Ring, Hollow Knight)…"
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
                {results.length} {results.length === 1 ? 'result' : 'results'}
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
                Find games you haven&apos;t bought or played yet and add them straight to Want to Play with official artwork.
              </p>
            </div>
          ) : results.length === 0 ? (
            <div className="psn-hub-empty">
              <div className="psn-hub-empty-orb">
                <SearchIcon size={18} />
              </div>
              <p className="psn-hub-empty-title">No titles found</p>
              <p className="psn-hub-empty-desc">
                No PlayStation Store matches came back for “{query.trim()}”.
              </p>
            </div>
          ) : (
            <div className="psn-diff-list">
              {results.map((item) => {
                const itemKey = `${item.type}-${item.id}`
                const existing = findMatchingGame(library, item.name)
                const existingSec = existing ? library?.[existing.sectionKey] : null
                const existingTheme = existing ? (THEMES[existing.sectionKey] || FALLBACK_THEME) : null
                const targetSection = rowSections[itemKey] || wantToPlaySection
                const isAdding = addingKey === itemKey

                return (
                  <div
                    key={itemKey}
                    className={`psn-diff-card psn-store-card ${existing ? 'is-synced' : ''}`}
                  >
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

                          {existing && (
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
                          )}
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
                          disabled={isAdding}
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
                          disabled={Boolean(addingKey)}
                        >
                          <PlusIcon size={12} />
                          <span>{isAdding ? 'Adding…' : 'Add'}</span>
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
