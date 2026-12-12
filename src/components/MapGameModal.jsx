import React, { useState, useEffect, useMemo } from 'react'
import Cover from './Cover'
import GamePickerDropdown from './GamePickerDropdown'
import { allowsHours } from '../constants'
import { formatShortDate } from '../utils/dateFormat'
import { useOverlayClose } from '../hooks/useOverlayClose'
import { ArrowRightIcon, CheckIcon, ClockIcon, CloseIcon, LinkIcon, RefreshIcon } from './PsnIcons'

function flattenLibraryGames(library) {
  if (!library) return []
  const list = []
  for (const [sectionKey, sec] of Object.entries(library)) {
    if (sectionKey.startsWith('_') || !sec?.games) continue
    for (let idx = 0; idx < sec.games.length; idx++) {
      const g = sec.games[idx]
      if (g && g.name) {
        list.push({
          _id: g._id,
          name: g.name,
          cover: g.cover || g.imageUrl || '',
          hoursPlayed: g.hoursPlayed || 0,
          firstPlayedAt: g.firstPlayedAt || null,
          lastPlayedAt: g.lastPlayedAt || null,
          sectionKey,
          sectionLabel: sec.label || sectionKey,
          sectionIcon: sec.icon || '',
          idx,
        })
      }
    }
  }
  return list.sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * Inline workspace for mapping a detected PlayStation title to an existing library game.
 */
export function MapGameWorkspace({ sourceGame, library, onCancel, onSaveMap }) {
  const [targetGame, setTargetGame] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const existingLibraryGames = useMemo(() => flattenLibraryGames(library), [library])

  const selectableGames = useMemo(() => {
    if (!sourceGame?.sourceGameId) return existingLibraryGames
    return existingLibraryGames.filter((g) => g._id !== sourceGame.sourceGameId)
  }, [existingLibraryGames, sourceGame])

  useEffect(() => {
    const preselectId = sourceGame?.targetGameId || ''
    const found = preselectId ? selectableGames.find((g) => g._id === preselectId) || null : null
    setTargetGame(found)
    setError('')
    setSaving(false)
  }, [sourceGame, selectableGames])

  if (!sourceGame) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!targetGame?._id) {
      setError('Please select an existing game from your library.')
      return
    }
    setSaving(true)
    try {
      await onSaveMap(sourceGame.name, targetGame._id, {
        cover: sourceGame.cover || '',
        hoursPlayed: sourceGame.hoursPlayed,
        sourceGameId: sourceGame.sourceGameId,
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="psn-subview" onSubmit={handleSubmit}>
      <div className="psn-subview-scroll">
        <p className="psn-subview-lead">
          Redirect future sync updates for <strong>{sourceGame.name}</strong> directly into an existing game in your library instead of creating a duplicate entry.
        </p>

        {/* Visual Link Bridge */}
        <div className="psn-map-bridge">
          <div className="psn-map-endpoint">
            <Cover
              src={sourceGame.cover}
              alt={sourceGame.name}
              className="psn-hub-mini-img"
              placeholderClassName="psn-hub-mini-placeholder"
            />
            <div className="psn-map-endpoint-meta">
              <span className="psn-map-endpoint-kicker">PSN Title</span>
              <span className="psn-map-endpoint-title">{sourceGame.name}</span>
              {sourceGame.hoursPlayed > 0 && (
                <span className="psn-map-endpoint-sub">{sourceGame.hoursPlayed}h on PSN</span>
              )}
            </div>
          </div>

          <div className="psn-map-connector" aria-hidden="true">
            <ArrowRightIcon size={16} />
          </div>

          <div className={`psn-map-endpoint ${targetGame ? 'psn-map-endpoint--linked' : 'psn-map-endpoint--empty'}`}>
            {targetGame ? (
              <>
                <Cover
                  src={targetGame.cover}
                  alt={targetGame.name}
                  className="psn-hub-mini-img"
                  placeholderClassName="psn-hub-mini-placeholder"
                />
                <div className="psn-map-endpoint-meta">
                  <span className="psn-map-endpoint-kicker">Library Target</span>
                  <span className="psn-map-endpoint-title">{targetGame.name}</span>
                  <span className="psn-map-endpoint-sub">
                    {targetGame.sectionIcon ? `${targetGame.sectionIcon} ` : ''}{targetGame.sectionLabel}
                  </span>
                </div>
              </>
            ) : (
              <div className="psn-map-endpoint-meta">
                <span className="psn-map-endpoint-kicker">Library Target</span>
                <span className="psn-map-endpoint-placeholder">Select a game below…</span>
              </div>
            )}
          </div>
        </div>

        <div className="form-group psn-map-picker-group">
          <span className="form-label">Select Library Game</span>
          <GamePickerDropdown
            selectedId={targetGame?._id}
            selectedName={targetGame?.name}
            libraryGames={selectableGames}
            onSelect={(g) => {
              setTargetGame(g)
              setError('')
            }}
            error={error}
            placeholder="Search your library…"
          />
          {error && <span className="form-error">{error}</span>}
        </div>
      </div>

      <footer className="psn-drawer-footer">
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button
          type="submit"
          className="btn btn-psn"
          disabled={selectableGames.length === 0 || saving}
        >
          <LinkIcon size={14} />
          <span>{saving ? 'Saving…' : 'Save Mapping'}</span>
        </button>
      </footer>
    </form>
  )
}

/**
 * Inline workspace for applying PSN stats once to an existing library game
 * without storing any mapping rule in the database.
 */
export function UpdateExistingWorkspace({ sourceItem, library, onCancel, onUpdateExisting }) {
  const [targetGame, setTargetGame] = useState(null)
  const [targetSection, setTargetSection] = useState('')
  const [useCombinedHours, setUseCombinedHours] = useState(false)
  const [overwriteHigherHours, setOverwriteHigherHours] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const existingLibraryGames = useMemo(() => flattenLibraryGames(library), [library])

  const sectionsList = useMemo(() => {
    if (!library) return []
    return Object.entries(library)
      .filter(([key, sec]) => !key.startsWith('_') && sec?.games)
      .map(([key, sec]) => ({ key, label: sec.label || key, icon: sec.icon || '' }))
  }, [library])

  useEffect(() => {
    const preselect = sourceItem?.preselectedGameId
      ? existingLibraryGames.find((g) => g._id === sourceItem.preselectedGameId) || null
      : null
    setTargetGame(preselect)
    if (preselect) {
      const autoMoveToPlayed =
        (preselect.sectionKey === 'wishlist' || preselect.sectionKey === 'bought') &&
        (sourceItem?.hoursPlayed || 0) > 0 &&
        sectionsList.some((s) => s.key === 'played')
      setTargetSection(autoMoveToPlayed ? 'played' : preselect.sectionKey)
    } else {
      setTargetSection('')
    }
    setUseCombinedHours(false)
    setOverwriteHigherHours(false)
    setError('')
    setSaving(false)
  }, [sourceItem?.id, sourceItem?.name, sourceItem?.preselectedGameId])

  if (!sourceItem) return null

  const hasPsnHours = sourceItem.hasPsnHours !== false
  const effectiveSection = targetSection || targetGame?.sectionKey || 'played'
  const trackHours = allowsHours(effectiveSection)
  const currentHours = targetGame && allowsHours(targetGame.sectionKey)
    ? (targetGame.hoursPlayed || 0)
    : 0
  const canCombine = Boolean(
    hasPsnHours && trackHours && sourceItem.hasMultipleVersions && sourceItem.sumHours > (sourceItem.hoursPlayed || 0)
  )
  const psnHours = !hasPsnHours || !trackHours
    ? null
    : (useCombinedHours && canCombine ? sourceItem.sumHours : (sourceItem.hoursPlayed || 0))
  const libraryHasMoreHours = Boolean(hasPsnHours && trackHours && targetGame && currentHours > (psnHours || 0) + 0.05)
  const newHours = !trackHours
    ? null
    : !hasPsnHours
    ? currentHours
    : (libraryHasMoreHours && !overwriteHigherHours ? currentHours : psnHours)
  const diffHours = trackHours ? Math.round(((newHours || 0) - currentHours) * 10) / 10 : 0
  const nextTitle = (sourceItem.name || '').trim() || targetGame?.name || ''
  const titleChanged = Boolean(targetGame && nextTitle && nextTitle !== (targetGame.name || '').trim())
  const coverChanged = Boolean(targetGame && sourceItem.cover && sourceItem.cover !== targetGame.cover)
  const coverMissing = Boolean(targetGame && !targetGame.cover && sourceItem.cover)
  const sectionChanged = Boolean(targetGame && effectiveSection !== targetGame.sectionKey)

  const savedLastMs = targetGame?.lastPlayedAt ? Date.parse(targetGame.lastPlayedAt) : 0
  const psnLastMs = sourceItem.lastPlayedAt ? Date.parse(sourceItem.lastPlayedAt) : 0
  const savedFirstMs = targetGame?.firstPlayedAt ? Date.parse(targetGame.firstPlayedAt) : 0
  const psnFirstMs = sourceItem.firstPlayedAt ? Date.parse(sourceItem.firstPlayedAt) : 0
  const dateWillUpdate = Boolean(
    targetGame && (
      (psnLastMs && (!savedLastMs || psnLastMs > savedLastMs + 1000)) ||
      (psnFirstMs && (!savedFirstMs || psnFirstMs < savedFirstMs - 1000))
    )
  )

  const handleSelectTarget = (picked) => {
    setTargetGame(picked)
    setOverwriteHigherHours(false)
    setError('')
    if (picked) {
      const autoMoveToPlayed =
        (picked.sectionKey === 'wishlist' || picked.sectionKey === 'bought') &&
        (sourceItem.hoursPlayed || 0) > 0 &&
        sectionsList.some((s) => s.key === 'played')
      setTargetSection(autoMoveToPlayed ? 'played' : picked.sectionKey)
    } else {
      setTargetSection('')
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!targetGame?._id) {
      setError('Please select an existing game from your library.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const omitHours = trackHours && (!hasPsnHours || (libraryHasMoreHours && !overwriteHigherHours))
      await onUpdateExisting(
        targetGame,
        {
          section: effectiveSection,
          name: nextTitle,
          coverUrl: coverChanged ? sourceItem.cover : undefined,
          hoursPlayed: trackHours && !omitHours ? newHours : undefined,
          omitHours,
          firstPlayedAt: sourceItem.firstPlayedAt || undefined,
          lastPlayedAt: sourceItem.lastPlayedAt || undefined,
        },
        sourceItem
      )
    } catch (err) {
      setError(err.message || 'Failed to update game.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="psn-subview" onSubmit={handleSubmit}>
      <div className="psn-subview-scroll">
        <p className="psn-subview-lead">
          Apply PSN stats from <strong>{sourceItem.name}</strong> directly to an existing game in your library instead of creating a new entry. No mapping rule will be saved.
        </p>

        {/* Visual Update Bridge */}
        <div className="psn-map-bridge">
          <div className="psn-map-endpoint">
            <Cover
              src={sourceItem.cover}
              alt={sourceItem.name}
              className="psn-hub-mini-img"
              placeholderClassName="psn-hub-mini-placeholder"
            />
            <div className="psn-map-endpoint-meta">
              <span className="psn-map-endpoint-kicker">PSN Title</span>
              <span className="psn-map-endpoint-title">{sourceItem.name}</span>
              <span className="psn-map-endpoint-sub">
                {sourceItem.hoursPlayed > 0 ? `${sourceItem.hoursPlayed}h on PSN` : 'Unplayed'}
                {sourceItem.lastPlayedAt ? ` · ${formatShortDate(sourceItem.lastPlayedAt)}` : ''}
              </span>
            </div>
          </div>

          <div className="psn-map-connector" aria-hidden="true">
            <ArrowRightIcon size={16} />
          </div>

          <div className={`psn-map-endpoint ${targetGame ? 'psn-map-endpoint--linked' : 'psn-map-endpoint--empty'}`}>
            {targetGame ? (
              <>
                <Cover
                  src={targetGame.cover}
                  alt={targetGame.name}
                  className="psn-hub-mini-img"
                  placeholderClassName="psn-hub-mini-placeholder"
                />
                <div className="psn-map-endpoint-meta">
                  <span className="psn-map-endpoint-kicker">Library Target</span>
                  <span className="psn-map-endpoint-title">{targetGame.name}</span>
                  <span className="psn-map-endpoint-sub">
                    {targetGame.sectionIcon ? `${targetGame.sectionIcon} ` : ''}{targetGame.sectionLabel}
                    {allowsHours(targetGame.sectionKey) ? ` · ${currentHours}h` : ''}
                  </span>
                </div>
              </>
            ) : (
              <div className="psn-map-endpoint-meta">
                <span className="psn-map-endpoint-kicker">Library Target</span>
                <span className="psn-map-endpoint-placeholder">Select a game below…</span>
              </div>
            )}
          </div>
        </div>

        <div className="form-group psn-map-picker-group">
          <span className="form-label">Select Library Game</span>
          <GamePickerDropdown
            selectedId={targetGame?._id}
            selectedName={targetGame?.name}
            libraryGames={existingLibraryGames}
            onSelect={handleSelectTarget}
            error={error}
            placeholder="Search your library…"
          />
          {error && <span className="form-error">{error}</span>}
        </div>

        {targetGame && (
          <div className="psn-update-preview">
            {titleChanged && (
              <div className="psn-update-preview-row">
                <span className="psn-update-preview-label">Title</span>
                <div className="psn-update-preview-control">
                  <span className="psn-hours-old">{targetGame.name}</span>
                  <ArrowRightIcon size={12} />
                  <span className="psn-hours-new">{nextTitle}</span>
                </div>
              </div>
            )}

            <div className="psn-update-preview-row">
              <span className="psn-update-preview-label">Shelf</span>
              <div className="psn-update-preview-control">
                <select
                  value={effectiveSection}
                  onChange={(e) => setTargetSection(e.target.value)}
                  className="psn-inline-select"
                  aria-label="Target shelf"
                >
                  {sectionsList.map((sec) => (
                    <option key={sec.key} value={sec.key}>
                      {sec.icon} {sec.label}
                    </option>
                  ))}
                </select>
                {sectionChanged && (
                  <span className="psn-delta-badge is-pos">Moving shelf</span>
                )}
              </div>
            </div>

            <div className="psn-update-preview-row">
              <span className="psn-update-preview-label">Playtime</span>
              <div className="psn-update-preview-control">
                {!trackHours ? (
                  <span className="psn-meta-hours">Not tracked on this shelf</span>
                ) : !hasPsnHours ? (
                  <span className="psn-meta-hours">{currentHours}h (kept)</span>
                ) : (
                  <>
                    <div className="psn-hours-delta-group">
                      <span className="psn-hours-old">{currentHours}h</span>
                      <ArrowRightIcon size={12} />
                      <span className="psn-hours-new">{newHours}h</span>
                      {diffHours > 0 && <span className="psn-delta-badge is-pos">+{diffHours}h</span>}
                      {diffHours < 0 && <span className="psn-delta-badge is-neg">{diffHours}h</span>}
                      {diffHours === 0 && <span className="psn-meta-hours is-synced">Unchanged</span>}
                    </div>
                    {canCombine && (
                      <button
                        type="button"
                        className="psn-version-toggle"
                        onClick={() => setUseCombinedHours((v) => !v)}
                      >
                        {useCombinedHours
                          ? `Use highest (${sourceItem.hoursPlayed}h)`
                          : `Combine versions (${sourceItem.sumHours}h)`}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {libraryHasMoreHours && (
              <label className="psn-update-overwrite">
                <input
                  type="checkbox"
                  checked={overwriteHigherHours}
                  onChange={(e) => setOverwriteHigherHours(e.target.checked)}
                />
                <span>
                  Overwrite higher library hours ({currentHours}h → {psnHours}h)
                </span>
              </label>
            )}

            {(dateWillUpdate || coverChanged) && (
              <div className="psn-update-preview-row">
                <span className="psn-update-preview-label">Extras</span>
                <div className="psn-update-preview-control">
                  {dateWillUpdate && sourceItem.lastPlayedAt && (
                    <span className="psn-meta-date">
                      <ClockIcon size={12} />
                      <span>Last played {formatShortDate(sourceItem.lastPlayedAt)}</span>
                    </span>
                  )}
                  {coverChanged && (
                    <span className="psn-art-badge">
                      {coverMissing ? 'Add PSN cover art' : 'Update cover art'}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <footer className="psn-drawer-footer">
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button
          type="submit"
          className="btn btn-psn"
          disabled={!targetGame?._id || saving}
        >
          {saving ? <RefreshIcon size={14} /> : <CheckIcon size={14} />}
          <span>{saving ? 'Updating…' : 'Update Game'}</span>
        </button>
      </footer>
    </form>
  )
}

export default function MapGameModal({ isOpen, sourceGame, library, onClose, onSaveMap }) {
  const overlayProps = useOverlayClose(onClose)

  if (!isOpen || !sourceGame) return null

  return (
    <div className="psn-drawer-backdrop" {...overlayProps}>
      <aside className="psn-drawer psn-drawer--sub" role="dialog" aria-modal="true" aria-label="Map Title">
        <header className="psn-drawer-header">
          <div className="psn-drawer-title-group">
            <span className="psn-drawer-emblem psn-drawer-emblem--accent" aria-hidden="true">
              <LinkIcon size={16} />
            </span>
            <div>
              <h2 className="psn-drawer-title">Map PSN Title</h2>
              <p className="psn-drawer-subtitle">Link to an existing library entry</p>
            </div>
          </div>
          <button type="button" className="psn-drawer-close" onClick={onClose} aria-label="Close">
            <CloseIcon size={16} />
          </button>
        </header>
        <div className="psn-drawer-body">
          <MapGameWorkspace
            sourceGame={sourceGame}
            library={library}
            onCancel={onClose}
            onSaveMap={async (psnTitle, targetId) => {
              await onSaveMap(psnTitle, targetId)
              onClose()
            }}
          />
        </div>
      </aside>
    </div>
  )
}
