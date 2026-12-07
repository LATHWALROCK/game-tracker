import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { allowsHours } from '../constants'
import Cover from './Cover'
import PlayStationLogo from './PlayStationLogo'
import { SplitGameWorkspace } from './SplitGameModal'
import { MapGameWorkspace, UpdateExistingWorkspace } from './MapGameModal'
import { RulesWorkspace } from './MappingsManagerModal'
import { findGameById, generatePsnDiff } from '../utils/psnDiff'
import { formatShortDate } from '../utils/dateFormat'
import { useOverlayClose } from '../hooks/useOverlayClose'
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  LinkIcon,
  RefreshIcon,
  SearchIcon,
  SlidersIcon,
  SplitIcon,
} from './PsnIcons'

export default function PsnSyncModal({
  isOpen,
  isStoreOpen = false,
  library,
  onClose,
  onOpenStoreSearch,
  onApplyPsn,
  onUpdateGame,
  onSaveSplit,
  onSaveMap,
  onIgnoreGame,
  onRemoveRule,
}) {
  const [step, setStep] = useState('input') // 'input' | 'loading' | 'review'
  const [subView, setSubView] = useState(null) // null | { type: 'map', sourceGame } | { type: 'updateExisting', sourceItem } | { type: 'split', bundleGame } | { type: 'rules' }
  const [session, setSession] = useState({ checking: true, loggedIn: false, onlineId: null })
  const [npsso, setNpsso] = useState('')
  const [showToken, setShowToken] = useState(false)
  const [error, setError] = useState(null)
  const [changes, setChanges] = useState([])
  const [rawPsnGames, setRawPsnGames] = useState([])
  const [sessionUpdatedKeys, setSessionUpdatedKeys] = useState({})
  const [applying, setApplying] = useState(false)

  // Review Filters & Tabs
  const [activeTab, setActiveTab] = useState('changes') // 'changes' | 'new' | 'update' | 'uptodate' | 'all'
  const [searchQuery, setSearchQuery] = useState('')
  const [onlyHours, setOnlyHours] = useState(false)
  const [onlySelected, setOnlySelected] = useState(false)

  const overlayProps = useOverlayClose(onClose)

  // Check persistent session on modal open
  const checkSession = useCallback(async () => {
    try {
      setSession((prev) => ({ ...prev, checking: true }))
      const res = await fetch('/api/psn')
      const data = await res.json()
      if (data.loggedIn) {
        setSession({ checking: false, loggedIn: true, onlineId: data.onlineId })
      } else {
        setSession({ checking: false, loggedIn: false, onlineId: null })
      }
    } catch (_) {
      setSession({ checking: false, loggedIn: false, onlineId: null })
    }
  }, [])

  useEffect(() => {
    if (isOpen) {
      setError(null)
      setStep('input')
      setSubView(null)
      setSessionUpdatedKeys({})
      setActiveTab('changes')
      setSearchQuery('')
      setOnlyHours(false)
      setOnlySelected(false)
      setShowToken(false)
      setApplying(false)
      checkSession()
    }
  }, [isOpen, checkSession])

  // Escape pops sub-view first, then closes drawer
  useEffect(() => {
    if (!isOpen || isStoreOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (subView) {
          e.stopPropagation()
          setSubView(subView.returnTo === 'rules' ? { type: 'rules' } : null)
        } else {
          onClose()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, isStoreOpen, subView, onClose])

  const handleFetch = async () => {
    setError(null)
    setSubView(null)
    setStep('loading')

    try {
      const res = await fetch('/api/psn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'sync',
          limit: 1000,
          npsso: npsso.trim() ? npsso.trim() : undefined,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || `Error ${res.status}: Failed to sync with PlayStation`)
      }

      const games = data.games || []
      setRawPsnGames(games)
      setSessionUpdatedKeys({})

      const diff = generatePsnDiff(library, games)
      setChanges(diff.changes)
      if (data.onlineId) {
        setSession((prev) => ({ ...prev, loggedIn: true, onlineId: data.onlineId }))
      }
      setStep('review')
    } catch (err) {
      setError(err.message)
      setStep('input')
    }
  }

  const handleLogin = async (e) => {
    if (e) e.preventDefault()
    if (!npsso.trim()) {
      setError('Please paste your 64-character NPSSO token to sign in.')
      return
    }

    setError(null)
    setStep('loading')

    try {
      const res = await fetch('/api/psn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'login',
          npsso: npsso.trim(),
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to sign in to PlayStation Network.')
      }

      setSession({ checking: false, loggedIn: true, onlineId: data.onlineId })
      setNpsso('')
      await handleFetch()
    } catch (err) {
      setError(err.message)
      setStep('input')
    }
  }

  const handleLogout = async () => {
    try {
      await fetch('/api/psn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      })
      setSession({ checking: false, loggedIn: false, onlineId: null })
      setChanges([])
      setError(null)
    } catch (err) {
      console.error('Logout error:', err)
    }
  }

  const applySessionOverrides = (diffChanges, overrides) => {
    if (!overrides || Object.keys(overrides).length === 0) return diffChanges
    return diffChanges.map((item) => {
      if (item.type !== 'ADD_GAME') return item
      const ov = overrides[item.id]
      if (!ov) return item
      return {
        ...item,
        type: 'UP_TO_DATE',
        gameId: ov.targetGameId,
        sectionKey: ov.sectionKey,
        sectionLabel: ov.sectionLabel,
        sectionIcon: ov.sectionIcon,
        trackHours: allowsHours(ov.sectionKey),
        gameName: ov.targetGameName,
        cover: ov.cover || item.cover,
        hoursPlayed: ov.hoursPlayed,
        currentHours: ov.hoursPlayed,
        newHours: ov.hoursPlayed,
        firstPlayedAt: ov.firstPlayedAt,
        lastPlayedAt: ov.lastPlayedAt,
        updatedFrom: ov.updatedFrom,
        selected: false,
      }
    })
  }

  const recomputeWithLibrary = (nextLib, overrides = sessionUpdatedKeys) => {
    if (nextLib && rawPsnGames.length > 0) {
      const diff = generatePsnDiff(nextLib, rawPsnGames)
      setChanges(applySessionOverrides(diff.changes, overrides))
    }
  }

  const handleUpdateExisting = async (targetGame, updatePayload, sourceItem) => {
    const res = await onUpdateGame(targetGame._id, updatePayload)
    const nextLib = res?.library || library
    const matchedTarget = findGameById(nextLib, targetGame._id)
    const sectionKey = matchedTarget?.sectionKey || updatePayload.section || targetGame.sectionKey
    const override = {
      targetGameId: targetGame._id,
      targetGameName: matchedTarget?.game?.name || updatePayload.name || targetGame.name,
      sectionKey,
      sectionLabel: nextLib?.[sectionKey]?.label || sectionKey,
      sectionIcon: nextLib?.[sectionKey]?.icon || '🎮',
      cover: matchedTarget?.game?.cover || targetGame.cover || sourceItem.cover || '',
      hoursPlayed: allowsHours(sectionKey)
        ? (matchedTarget?.game?.hoursPlayed ?? updatePayload.hoursPlayed ?? targetGame.hoursPlayed ?? 0)
        : 0,
      firstPlayedAt: matchedTarget?.game?.firstPlayedAt || updatePayload.firstPlayedAt || targetGame.firstPlayedAt || null,
      lastPlayedAt: matchedTarget?.game?.lastPlayedAt || updatePayload.lastPlayedAt || targetGame.lastPlayedAt || null,
      updatedFrom: sourceItem.name,
    }
    const nextOverrides = { ...sessionUpdatedKeys, [sourceItem.id]: override }
    setSessionUpdatedKeys(nextOverrides)
    recomputeWithLibrary(nextLib, nextOverrides)
    closeSubView()
  }

  const closeSubView = () => {
    setSubView((prev) => (prev?.returnTo === 'rules' ? { type: 'rules' } : null))
  }

  const handleSaveSplit = async (payload) => {
    const res = await onSaveSplit(payload)
    recomputeWithLibrary(res?.library)
    closeSubView()
  }

  const handleSaveMap = async (psnTitle, targetGameId, extra = {}) => {
    const cover = extra.cover ?? subView?.sourceGame?.cover ?? ''
    const hoursPlayed = extra.hoursPlayed ?? subView?.sourceGame?.hoursPlayed
    const sourceGameId = extra.sourceGameId ?? subView?.sourceGame?.sourceGameId
    const res = await onSaveMap({ psnTitle, sourceGameId, targetGameId, cover, hoursPlayed })
    recomputeWithLibrary(res?.library)
    closeSubView()
  }

  const handleIgnoreGame = async (item) => {
    const cover = item.cover || item.originalPsnGame?.cover || ''
    const payload = item.gameId
      ? { gameId: item.gameId, cover }
      : { psnTitle: item.originalPsnGame?.name || item.name || item.gameName, cover }
    const res = await onIgnoreGame(payload)
    recomputeWithLibrary(res?.library)
  }

  const handleRemoveRule = async (id, ruleType) => {
    const res = await onRemoveRule(id, ruleType)
    recomputeWithLibrary(res?.library)
  }

  const toggleChange = (id) => {
    setChanges((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          if (c.type === 'UP_TO_DATE') return c
          return { ...c, selected: !c.selected }
        }
        return c
      })
    )
  }

  const handleSectionChange = (id, newSection) => {
    setChanges((prev) =>
      prev.map((c) => (c.id === id ? { ...c, targetSection: newSection } : c))
    )
  }

  const handleBatchSetSection = (newSection) => {
    setChanges((prev) =>
      prev.map((c) => (c.type === 'ADD_GAME' ? { ...c, targetSection: newSection } : c))
    )
  }

  const selectVisible = (selected) => {
    const visibleIds = new Set(
      filteredChanges.filter((c) => c.type !== 'UP_TO_DATE').map((c) => c.id)
    )
    setChanges((prev) =>
      prev.map((c) => (visibleIds.has(c.id) ? { ...c, selected } : c))
    )
  }

  // Counts
  const newCount = useMemo(() => changes.filter((c) => c.type === 'ADD_GAME').length, [changes])
  const updateCount = useMemo(() => changes.filter((c) => c.type === 'UPDATE_HOURS').length, [changes])
  const upToDateCount = useMemo(() => changes.filter((c) => c.type === 'UP_TO_DATE').length, [changes])
  const changesCount = newCount + updateCount
  const allCount = changes.length
  const selectedCount = useMemo(
    () => changes.filter((c) => c.selected && c.type !== 'UP_TO_DATE').length,
    [changes]
  )

  const rules = library?._psn_rules || { ignored: [], splits: [], mappings: [] }
  const mappingsCount =
    (rules.ignored?.length || 0) +
    (rules.splits?.length || 0) +
    (rules.mappings?.length || 0)

  const filteredChanges = useMemo(() => {
    return changes.filter((item) => {
      if (activeTab === 'changes' && item.type === 'UP_TO_DATE') return false
      if (activeTab === 'new' && item.type !== 'ADD_GAME') return false
      if (activeTab === 'update' && item.type !== 'UPDATE_HOURS') return false
      if (activeTab === 'uptodate' && item.type !== 'UP_TO_DATE') return false

      const name = (item.name || item.gameName || '').toLowerCase()
      if (searchQuery.trim() && !name.includes(searchQuery.toLowerCase().trim())) {
        return false
      }

      const itemSection = item.type === 'ADD_GAME'
        ? item.targetSection
        : (item.targetSection || item.sectionKey)
      const hours = !allowsHours(itemSection)
        ? 0
        : item.type === 'ADD_GAME'
        ? (item.hoursPlayed || 0)
        : (item.newHours != null ? item.newHours : (item.hoursPlayed || 0))
      if (onlyHours && hours <= 0) return false

      if (onlySelected && !item.selected) return false

      return true
    })
  }, [changes, activeTab, searchQuery, onlyHours, onlySelected])

  const sectionsList = library
    ? Object.entries(library)
        .filter(([key, sec]) => !key.startsWith('_') && sec?.games)
        .map(([key, sec]) => ({ key, label: sec.label, icon: sec.icon }))
    : []

  const handleCommit = async (e) => {
    if (e) e.preventDefault()
    const approved = changes.filter((c) => c.selected && c.type !== 'UP_TO_DATE')
    setApplying(true)
    try {
      await onApplyPsn(approved)
      onClose()
    } catch (_) {
      // Error toast is handled by the parent mutation handler
    } finally {
      setApplying(false)
    }
  }

  if (!isOpen) return null

  const isWideDrawer = !subView && step === 'review'

  const headerMeta = (() => {
    if (subView?.type === 'updateExisting') {
      return {
        title: 'Update Library Game',
        subtitle: 'Apply PSN stats once without saving a mapping rule',
        icon: <RefreshIcon size={16} />,
      }
    }
    if (subView?.type === 'map') {
      return {
        title: 'Map Title to Library',
        subtitle: 'Redirect future sync updates to an existing entry',
        icon: <LinkIcon size={16} />,
      }
    }
    if (subView?.type === 'split') {
      return {
        title: 'Divide Collection',
        subtitle: 'Distribute bundle playtime across individual titles',
        icon: <SplitIcon size={16} />,
      }
    }
    if (subView?.type === 'rules') {
      return {
        title: 'PlayStation Rules',
        subtitle: 'Aliases, divided collections & muted titles',
        icon: <SlidersIcon size={16} />,
      }
    }
    return {
      title: 'PlayStation Sync',
      subtitle:
        step === 'review'
          ? `${changesCount} pending ${changesCount === 1 ? 'change' : 'changes'} • ${upToDateCount} in sync`
          : session.loggedIn
          ? `Connected as ${session.onlineId}`
          : 'Connect your account to pull playtime & wishlist',
      icon: <PlayStationLogo size={18} color="#ffffff" />,
    }
  })()

  return (
    <div className="psn-drawer-backdrop" {...overlayProps}>
      <aside
        className={`psn-drawer ${isWideDrawer ? 'psn-drawer--wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={headerMeta.title}
      >
        {/* Top Console Header */}
        <header className="psn-drawer-header">
          <div className="psn-drawer-title-group">
            {subView ? (
              <button
                type="button"
                className="psn-drawer-back"
                onClick={closeSubView}
                aria-label={subView.returnTo === 'rules' ? 'Back to rules' : 'Back to sync'}
                title="Back"
              >
                <ArrowLeftIcon size={16} />
              </button>
            ) : (
              <span className="psn-drawer-emblem" aria-hidden="true">
                {headerMeta.icon}
              </span>
            )}
            <div className="psn-drawer-headings">
              <h2 className="psn-drawer-title">{headerMeta.title}</h2>
              <p className="psn-drawer-subtitle">{headerMeta.subtitle}</p>
            </div>
          </div>

          <div className="psn-drawer-header-actions">
            {!subView && step !== 'loading' && onOpenStoreSearch && (
              <button
                type="button"
                className="psn-drawer-rules-pill psn-drawer-store-pill"
                onClick={onOpenStoreSearch}
                title="Search PlayStation Store by keyword"
                aria-label="Search PlayStation Store"
              >
                <SearchIcon size={13} />
                <span className="psn-drawer-pill-text">PS Store</span>
              </button>
            )}
            {!subView && step === 'review' && (
              <>
                <button
                  type="button"
                  className="psn-drawer-icon-btn"
                  onClick={handleFetch}
                  title="Rescan PlayStation Network"
                  aria-label="Rescan PlayStation Network"
                >
                  <RefreshIcon size={15} />
                </button>
                <button
                  type="button"
                  className="psn-drawer-rules-pill"
                  onClick={() => setSubView({ type: 'rules' })}
                  title="Manage PlayStation rules"
                >
                  <SlidersIcon size={13} />
                  <span className="psn-drawer-pill-text">Rules</span>
                  {mappingsCount > 0 && <span className="psn-drawer-pill-count">{mappingsCount}</span>}
                </button>
              </>
            )}
            <button
              type="button"
              className="psn-drawer-close"
              onClick={onClose}
              aria-label="Close"
            >
              <CloseIcon size={16} />
            </button>
          </div>
        </header>

        {/* INLINE SUB-VIEWS */}
        {subView?.type === 'updateExisting' && (
          <div className="psn-drawer-body">
            <UpdateExistingWorkspace
              sourceItem={subView.sourceItem}
              library={library}
              onCancel={closeSubView}
              onUpdateExisting={handleUpdateExisting}
            />
          </div>
        )}

        {subView?.type === 'map' && (
          <div className="psn-drawer-body">
            <MapGameWorkspace
              sourceGame={subView.sourceGame}
              library={library}
              onCancel={closeSubView}
              onSaveMap={handleSaveMap}
            />
          </div>
        )}

        {subView?.type === 'split' && (
          <div className="psn-drawer-body">
            <SplitGameWorkspace
              bundleGame={subView.bundleGame}
              library={library}
              onCancel={closeSubView}
              onSaveSplit={handleSaveSplit}
            />
          </div>
        )}

        {subView?.type === 'rules' && (
          <div className="psn-drawer-body">
            <RulesWorkspace
              library={library}
              rules={rules}
              onRemoveRule={handleRemoveRule}
              onEditMap={(item) => setSubView({
                type: 'map',
                returnTo: 'rules',
                sourceGame: {
                  name: item.sourceName,
                  cover: item.sourceCover || '',
                  hoursPlayed: item.sourceHours,
                  targetGameId: item.targetGameId,
                  sourceGameId: item.hiddenFromLibrary ? undefined : item._id,
                },
              })}
              onEditSplit={(item) => setSubView({
                type: 'split',
                returnTo: 'rules',
                bundleGame: {
                  name: item.originalTitle,
                  cover: item.cover || '',
                  hoursPlayed: item.totalHours || 0,
                },
              })}
            />
          </div>
        )}

        {/* MAIN STEP 1: ACCOUNT / CONNECT */}
        {!subView && step === 'input' && (
          <div className="psn-drawer-body">
            <div className="psn-hub-account-scroll">
              {error && (
                <div className="psn-hub-alert" role="alert">
                  <span>{error}</span>
                </div>
              )}

              {session.checking ? (
                <div className="psn-hub-loading-inline">
                  <div className="psn-radar-ring psn-radar-ring--sm" aria-hidden="true">
                    <PlayStationLogo size={20} color="#60a5fa" />
                  </div>
                  <p className="psn-hub-loading-label">Checking PlayStation session…</p>
                </div>
              ) : session.loggedIn ? (
                <div className="psn-account-view">
                  {/* Profile Hero Card */}
                  <div className="psn-profile-hero">
                    <div className="psn-profile-top">
                      <div className="psn-profile-id">
                        <div className="psn-profile-avatar" aria-hidden="true">
                          <PlayStationLogo size={24} color="#ffffff" />
                        </div>
                        <div>
                          <div className="psn-profile-name">{session.onlineId}</div>
                          <div className="psn-profile-status">
                            <span className="psn-live-dot" aria-hidden="true" />
                            <span>Session Active</span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="psn-signout-link"
                        onClick={handleLogout}
                      >
                        Disconnect
                      </button>
                    </div>

                    <p className="psn-profile-desc">
                      Scan your played history, trophy playtime, and PlayStation Store wishlist into a staging feed before saving anything.
                    </p>

                    <button
                      type="button"
                      className="btn btn-psn psn-scan-cta"
                      onClick={handleFetch}
                    >
                      <RefreshIcon size={16} />
                      <span>Scan PlayStation Library</span>
                      <ArrowRightIcon size={15} />
                    </button>
                  </div>

                  {/* Active Rules Quick Strip */}
                  <div className="psn-rules-snapshot">
                    <div className="psn-rules-snapshot-head">
                      <span className="psn-rules-snapshot-title">Active Sync Rules</span>
                      <button
                        type="button"
                        className="psn-rules-snapshot-link"
                        onClick={() => setSubView({ type: 'rules' })}
                      >
                        <span>Manage ({mappingsCount})</span>
                        <ArrowRightIcon size={13} />
                      </button>
                    </div>
                    <div className="psn-rules-snapshot-grid">
                      <div className="psn-snap-stat">
                        <span className="psn-snap-val">{rules.mappings?.length || 0}</span>
                        <span className="psn-snap-lbl">Mapped</span>
                      </div>
                      <div className="psn-snap-stat">
                        <span className="psn-snap-val">{rules.splits?.length || 0}</span>
                        <span className="psn-snap-lbl">Divided</span>
                      </div>
                      <div className="psn-snap-stat">
                        <span className="psn-snap-val">{rules.ignored?.length || 0}</span>
                        <span className="psn-snap-lbl">Ignored</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <form className="psn-connect-flow" onSubmit={handleLogin}>
                  <div className="psn-connect-timeline">
                    <div className="psn-timeline-step">
                      <span className="psn-timeline-num">01</span>
                      <div className="psn-timeline-body">
                        <p className="psn-timeline-title">Sign in to PlayStation</p>
                        <p className="psn-timeline-sub">Authenticate in Sony&apos;s official browser portal first.</p>
                        <a
                          href="https://www.playstation.com"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="psn-timeline-link"
                        >
                          <span>Open PlayStation.com</span>
                          <ExternalLinkIcon size={12} />
                        </a>
                      </div>
                    </div>

                    <div className="psn-timeline-step">
                      <span className="psn-timeline-num">02</span>
                      <div className="psn-timeline-body">
                        <p className="psn-timeline-title">Copy your NPSSO session token</p>
                        <p className="psn-timeline-sub">Copy the 64-character `npsso` value returned by Sony&apos;s cookie endpoint.</p>
                        <a
                          href="https://ca.account.sony.com/api/v1/ssocookie"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="psn-timeline-link"
                        >
                          <span>Get NPSSO Cookie</span>
                          <ExternalLinkIcon size={12} />
                        </a>
                      </div>
                    </div>

                    <div className="psn-timeline-step">
                      <span className="psn-timeline-num">03</span>
                      <div className="psn-timeline-body">
                        <label htmlFor="psn-token" className="psn-timeline-title">
                          Paste token to connect
                        </label>
                        <div className="psn-token-input-wrap">
                          <input
                            id="psn-token"
                            type={showToken ? 'text' : 'password'}
                            value={npsso}
                            onChange={(e) => setNpsso(e.target.value)}
                            placeholder="Paste 64-character NPSSO token…"
                            className="psn-token-input"
                            autoFocus
                          />
                          <button
                            type="button"
                            className="psn-token-toggle"
                            onClick={() => setShowToken((s) => !s)}
                            aria-label={showToken ? 'Hide token' : 'Show token'}
                            title={showToken ? 'Hide token' : 'Show token'}
                          >
                            {showToken ? <EyeOffIcon size={15} /> : <EyeIcon size={15} />}
                          </button>
                        </div>
                        <div className="psn-token-meta">
                          <span>Stored as an auto-refreshing session</span>
                          <span>{npsso.trim().length} / 64</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="psn-connect-actions">
                    <button type="button" className="btn btn-ghost" onClick={onClose}>
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-psn" disabled={!npsso.trim()}>
                      <PlayStationLogo size={16} />
                      <span>Connect &amp; Scan</span>
                    </button>
                  </div>
                </form>
              )}

              {!session.checking && onOpenStoreSearch && (
                <div className="psn-profile-hero psn-store-hero">
                  <div className="psn-profile-top">
                    <div className="psn-profile-id">
                      <div className="psn-profile-avatar" aria-hidden="true">
                        <SearchIcon size={22} />
                      </div>
                      <div>
                        <div className="psn-profile-name">PlayStation Store Search</div>
                        <div className="psn-profile-status psn-store-hero-status">
                          <span className="psn-store-hero-dot" aria-hidden="true" />
                          <span>Catalog Lookup</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <p className="psn-profile-desc">
                    Find games you haven&apos;t bought or played yet by keyword and add them straight to Want to Play.
                  </p>

                  <button
                    type="button"
                    className="btn btn-psn psn-scan-cta"
                    onClick={onOpenStoreSearch}
                  >
                    <SearchIcon size={16} />
                    <span>Search PlayStation Store</span>
                    <ArrowRightIcon size={15} />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* MAIN STEP 2: RADAR SCANNER */}
        {!subView && step === 'loading' && (
          <div className="psn-drawer-body psn-radar-stage">
            <div className="psn-radar-orb" aria-hidden="true">
              <span className="psn-radar-pulse psn-radar-pulse--1" />
              <span className="psn-radar-pulse psn-radar-pulse--2" />
              <div className="psn-radar-core">
                <PlayStationLogo size={28} color="#ffffff" />
              </div>
            </div>
            <p className="psn-radar-title">Scanning PlayStation Network…</p>
            <p className="psn-radar-sub">Pulling played titles, recorded hours, and wishlist items</p>
          </div>
        )}

        {/* MAIN STEP 3: STAGED DIFF FEED */}
        {!subView && step === 'review' && (
          <>
            <div className="psn-feed-controls">
              {/* Filter Segment Rail */}
              <div className="psn-seg-rail" role="tablist" aria-label="Filter sync results">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'changes'}
                  className={`psn-seg-tab ${activeTab === 'changes' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('changes')}
                >
                  <span>Changes</span>
                  <span className="psn-seg-count">{changesCount}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'new'}
                  className={`psn-seg-tab ${activeTab === 'new' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('new')}
                >
                  <span>New</span>
                  <span className="psn-seg-count psn-seg-count--new">{newCount}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'update'}
                  className={`psn-seg-tab ${activeTab === 'update' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('update')}
                >
                  <span>Updates</span>
                  <span className="psn-seg-count psn-seg-count--update">{updateCount}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'uptodate'}
                  className={`psn-seg-tab ${activeTab === 'uptodate' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('uptodate')}
                >
                  <span>Synced</span>
                  <span className="psn-seg-count psn-seg-count--sync">{upToDateCount}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'all'}
                  className={`psn-seg-tab ${activeTab === 'all' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('all')}
                >
                  <span>All</span>
                  <span className="psn-seg-count">{allCount}</span>
                </button>
              </div>

              {/* Search + Chip Controls */}
              <div className="psn-feed-toolbar">
                <div className="psn-hub-search-wrap">
                  <span className="psn-hub-search-icon"><SearchIcon size={14} /></span>
                  <input
                    type="text"
                    placeholder="Filter detected titles…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="psn-hub-search-input"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="psn-hub-search-clear"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                    >
                      <CloseIcon size={12} />
                    </button>
                  )}
                </div>

                <div className="psn-feed-chips">
                  {activeTab !== 'uptodate' && (
                    <div className="psn-chip-pair">
                      <button
                        type="button"
                        className="psn-chip-btn"
                        onClick={() => selectVisible(true)}
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        className="psn-chip-btn"
                        onClick={() => selectVisible(false)}
                      >
                        Clear
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    className={`psn-filter-chip ${onlyHours ? 'is-active' : ''}`}
                    onClick={() => setOnlyHours((p) => !p)}
                  >
                    <ClockIcon size={12} />
                    <span>&gt;0h</span>
                  </button>

                  {activeTab !== 'uptodate' && (
                    <button
                      type="button"
                      className={`psn-filter-chip ${onlySelected ? 'is-active' : ''}`}
                      onClick={() => setOnlySelected((p) => !p)}
                    >
                      <CheckIcon size={12} />
                      <span>Selected</span>
                    </button>
                  )}

                  {newCount > 0 && activeTab !== 'update' && activeTab !== 'uptodate' && (
                    <label className="psn-batch-target">
                      <span>New →</span>
                      <select
                        className="psn-inline-select"
                        onChange={(e) => {
                          if (e.target.value) handleBatchSetSection(e.target.value)
                        }}
                        defaultValue=""
                      >
                        <option value="" disabled>Section…</option>
                        {sectionsList.map((sec) => (
                          <option key={sec.key} value={sec.key}>
                            {sec.icon} {sec.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              </div>
            </div>

            {/* Feed Stream */}
            <div className="psn-hub-scroll psn-feed-scroll">
              {filteredChanges.length === 0 ? (
                <div className="psn-hub-empty">
                  <div className="psn-hub-empty-orb">
                    {activeTab === 'uptodate' ? <PlayStationLogo size={22} color="#60a5fa" /> : <CheckIcon size={20} />}
                  </div>
                  <p className="psn-hub-empty-title">
                    {activeTab === 'uptodate'
                      ? 'No synced titles here'
                      : changesCount === 0
                      ? 'Library is up to date'
                      : 'No matching games'}
                  </p>
                  <p className="psn-hub-empty-desc">
                    {activeTab === 'uptodate'
                      ? 'All detected titles currently have pending updates or additions.'
                      : changesCount === 0
                      ? 'Your library already reflects your latest PlayStation playtime and wishlist.'
                      : 'Try clearing your search or toggling off active filter chips.'}
                  </p>
                  {(searchQuery || onlyHours || onlySelected || activeTab !== 'changes') && (
                    <button
                      type="button"
                      className="btn btn-tiny btn-ghost"
                      onClick={() => {
                        setSearchQuery('')
                        setOnlyHours(false)
                        setOnlySelected(false)
                        setActiveTab('changes')
                      }}
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="psn-diff-list">
                  {filteredChanges.map((item) => {
                    const isUpToDate = item.type === 'UP_TO_DATE'
                    const isNew = item.type === 'ADD_GAME'
                    const effectiveSection = isNew ? item.targetSection : (item.targetSection || item.sectionKey)
                    const trackHours = allowsHours(effectiveSection)
                    const titleName = item.name || item.gameName
                    const hoursNum = isNew
                      ? (item.hoursPlayed || 0)
                      : (item.newHours != null ? item.newHours : (item.hoursPlayed || 0))

                    return (
                      <div
                        key={item.id}
                        className={`psn-diff-card ${
                          isUpToDate
                            ? 'is-synced'
                            : item.selected
                            ? 'is-selected'
                            : ''
                        }`}
                        onClick={() => {
                          if (!isUpToDate) toggleChange(item.id)
                        }}
                        role={isUpToDate ? undefined : 'button'}
                        tabIndex={isUpToDate ? undefined : 0}
                        onKeyDown={(e) => {
                          if (!isUpToDate && (e.key === ' ' || e.key === 'Enter')) {
                            e.preventDefault()
                            toggleChange(item.id)
                          }
                        }}
                      >
                        <div className="psn-diff-card-main">
                          {/* Tactile Check Pill */}
                          <div
                            className={`psn-diff-check ${
                              isUpToDate
                                ? 'is-synced'
                                : item.selected
                                ? 'is-checked'
                                : ''
                            }`}
                            aria-hidden="true"
                          >
                            {(isUpToDate || item.selected) && <CheckIcon size={12} />}
                          </div>

                          {/* Cover */}
                          <div className="psn-diff-cover">
                            <Cover
                              src={item.cover}
                              alt={titleName}
                              className="psn-hub-thumb-img"
                              placeholderClassName="psn-hub-thumb-placeholder"
                            />
                          </div>

                          {/* Content */}
                          <div className="psn-diff-content">
                            <div className="psn-diff-title-row">
                              <span className="psn-diff-title">{titleName}</span>

                              <span
                                className={`psn-kind-pill ${
                                  isUpToDate
                                    ? 'is-synced'
                                    : isNew
                                    ? 'is-new'
                                    : 'is-update'
                                }`}
                              >
                                {isUpToDate
                                  ? 'Synced'
                                  : isNew
                                  ? 'New'
                                  : item.hoursChanged
                                  ? 'Update'
                                  : item.updateCover
                                  ? 'Cover'
                                  : item.dateChanged
                                  ? 'Last Played'
                                  : trackHours
                                  ? 'Update'
                                  : 'Cover'}
                              </span>

                              {item.fromBundle && (
                                <span className="psn-prov-pill psn-prov-pill--split" title={`Divided from "${item.fromBundle}"`}>
                                  <SplitIcon size={11} />
                                  <span>{item.fromBundle}</span>
                                </span>
                              )}

                              {item.mappedFrom && (
                                <span className="psn-prov-pill psn-prov-pill--map" title={`Mapped from PSN title "${item.mappedFrom}"`}>
                                  <LinkIcon size={11} />
                                  <span>{item.mappedFrom}</span>
                                </span>
                              )}

                              {item.updatedFrom && (
                                <span className="psn-prov-pill psn-prov-pill--map" title={`Updated from PSN title "${item.updatedFrom}"`}>
                                  <RefreshIcon size={11} />
                                  <span>{item.updatedFrom}</span>
                                </span>
                              )}
                            </div>

                            <div className="psn-diff-meta-row">
                              {isUpToDate ? (
                                <>
                                  {trackHours && (
                                    <span className="psn-meta-hours is-synced">
                                      <ClockIcon size={12} />
                                      <span>{item.hoursPlayed || 0}h</span>
                                    </span>
                                  )}
                                  {item.lastPlayedAt && (
                                    <span className="psn-meta-date">
                                      Played {formatShortDate(item.lastPlayedAt)}
                                    </span>
                                  )}
                                  <span className="psn-meta-section">
                                    {item.sectionIcon ? `${item.sectionIcon} ` : ''}{item.sectionLabel || item.sectionKey}
                                  </span>
                                </>
                              ) : isNew ? (
                                <>
                                  <span className="psn-meta-hours">
                                    <ClockIcon size={12} />
                                    <span>
                                      {!trackHours
                                        ? 'No hours tracked'
                                        : item.hoursPlayed > 0
                                        ? `${item.hoursPlayed}h on PSN`
                                        : 'Unplayed'}
                                      {item.lastPlayedAt ? ` · ${formatShortDate(item.lastPlayedAt)}` : ''}
                                    </span>
                                  </span>

                                  <div className="psn-target-select-wrap" onClick={(e) => e.stopPropagation()}>
                                    <span className="psn-target-label">Add to</span>
                                    <select
                                      value={item.targetSection}
                                      onChange={(e) => handleSectionChange(item.id, e.target.value)}
                                      className="psn-inline-select"
                                      aria-label={`Target section for ${titleName}`}
                                    >
                                      {sectionsList.map((sec) => (
                                        <option key={sec.key} value={sec.key}>
                                          {sec.icon} {sec.label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                </>
                              ) : (
                                <>
                                  {trackHours && item.newHours != null ? (
                                    item.hoursChanged || item.isSplit || item.diffHours !== 0 ? (
                                      <div className="psn-hours-delta-group">
                                        <span className="psn-hours-old">{item.currentHours}h</span>
                                        <ArrowRightIcon size={12} />
                                        <span className="psn-hours-new">{item.newHours}h</span>
                                        {item.diffHours > 0 && (
                                          <span className="psn-delta-badge is-pos">+{item.diffHours}h</span>
                                        )}
                                        {item.diffHours < 0 && (
                                          <span className="psn-delta-badge is-neg">{item.diffHours}h</span>
                                        )}
                                      </div>
                                    ) : (
                                      <span className="psn-meta-hours is-synced">
                                        <ClockIcon size={12} />
                                        <span>{item.currentHours}h</span>
                                      </span>
                                    )
                                  ) : (
                                    <span className="psn-meta-hours">Playtime not tracked</span>
                                  )}
                                  {item.lastPlayedAt && (
                                    <span className="psn-meta-date">
                                      Last played {formatShortDate(item.lastPlayedAt)}
                                    </span>
                                  )}
                                  {item.updateCover && (
                                    <span className="psn-art-badge">New cover art</span>
                                  )}
                                </>
                              )}

                              {trackHours && item.hasMultipleVersions && item.versions && item.versions.length > 1 && (
                                <div className="psn-version-pill-row" onClick={(e) => e.stopPropagation()}>
                                  <span className="psn-version-breakdown">
                                    {item.versions
                                      .map((v) => {
                                        const cat = v.category
                                          ? v.category.includes('ps5')
                                            ? 'PS5'
                                            : v.category.includes('ps4')
                                            ? 'PS4'
                                            : 'PS'
                                          : 'PS'
                                        return `${cat} ${v.hours}h`
                                      })
                                      .join(' • ')}
                                  </span>
                                  {item.sumHours && item.type === 'UPDATE_HOURS' && (
                                    <button
                                      type="button"
                                      className="psn-version-toggle"
                                      onClick={() => {
                                        const isCombined = item.newHours === item.sumHours
                                        const target = isCombined
                                          ? Math.max(...item.versions.map((v) => v.hours))
                                          : item.sumHours
                                        setChanges((prev) =>
                                          prev.map((c) =>
                                            c.id === item.id
                                              ? {
                                                  ...c,
                                                  newHours: target,
                                                  diffHours: Math.round((target - c.currentHours) * 10) / 10,
                                                }
                                              : c
                                          )
                                        )
                                      }}
                                      title="Switch between combined sum and highest single platform version"
                                    >
                                      {item.newHours === item.sumHours
                                        ? `Use ${Math.max(...item.versions.map((v) => v.hours))}h`
                                        : `Combine ${item.sumHours}h`}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Action Rail */}
                        <div
                          className={`psn-diff-actions ${isNew ? 'psn-diff-actions--four' : ''}`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {isNew && (
                            <button
                              type="button"
                              className="psn-diff-action-btn psn-diff-action-btn--update"
                              onClick={() => setSubView({ type: 'updateExisting', sourceItem: item })}
                              title="Update an existing game in your library without saving a mapping"
                            >
                              <RefreshIcon size={13} />
                              <span>Update</span>
                            </button>
                          )}

                          <button
                            type="button"
                            className="psn-diff-action-btn"
                            onClick={() => {
                              const psnSrc = item.originalPsnGame
                              setSubView({
                                type: 'map',
                                sourceGame: psnSrc
                                  ? { ...psnSrc, cover: psnSrc.cover || item.cover || '' }
                                  : {
                                      name: titleName,
                                      hoursPlayed: hoursNum,
                                      cover: item.cover || '',
                                    },
                              })
                            }}
                            title="Map to an existing game in your library"
                          >
                            <LinkIcon size={13} />
                            <span>Map</span>
                          </button>

                          <button
                            type="button"
                            className="psn-diff-action-btn"
                            onClick={() => {
                              setSubView({
                                type: 'split',
                                bundleGame: item.originalPsnGame || {
                                  name: item.fromBundle || titleName,
                                  hoursPlayed: item.originalPsnGame?.hoursPlayed || hoursNum,
                                  cover: item.cover || '',
                                },
                              })
                            }}
                            title={item.fromBundle ? `Edit split for "${item.fromBundle}"` : 'Divide collection into multiple titles'}
                          >
                            <SplitIcon size={13} />
                            <span>{item.fromBundle ? 'Edit Split' : 'Split'}</span>
                          </button>

                          <button
                            type="button"
                            className="psn-diff-action-btn psn-diff-action-btn--mute"
                            onClick={() => handleIgnoreGame(item)}
                            title="Ignore this title from future syncs"
                          >
                            <EyeOffIcon size={13} />
                            <span>Ignore</span>
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Glass Action Dock */}
            <footer className="psn-drawer-footer psn-drawer-footer--dock">
              <div className="psn-dock-left">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setStep('input')}
                  disabled={applying}
                >
                  <ArrowLeftIcon size={14} />
                  <span>Account</span>
                </button>
                <span className="psn-dock-count">
                  <strong>{selectedCount}</strong> of {changesCount} selected
                </span>
              </div>

              <div className="psn-dock-right">
                <button type="button" className="btn btn-ghost" onClick={onClose} disabled={applying}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-psn"
                  disabled={selectedCount === 0 || applying}
                  onClick={handleCommit}
                >
                  <CheckIcon size={14} />
                  <span>{applying ? 'Applying…' : `Apply (${selectedCount})`}</span>
                </button>
              </div>
            </footer>
          </>
        )}
      </aside>
    </div>
  )
}
