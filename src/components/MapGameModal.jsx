import React, { useState, useEffect, useMemo } from 'react'
import Cover from './Cover'
import GamePickerDropdown from './GamePickerDropdown'
import { useOverlayClose } from '../hooks/useOverlayClose'
import { ArrowRightIcon, CloseIcon, LinkIcon } from './PsnIcons'

/**
 * Inline workspace for mapping a detected PlayStation title to an existing library game.
 */
export function MapGameWorkspace({ sourceGame, library, onCancel, onSaveMap }) {
  const [targetGame, setTargetGame] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const existingLibraryGames = useMemo(() => {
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
            sectionKey,
            sectionLabel: sec.label || sectionKey,
            sectionIcon: sec.icon || '',
            idx,
          })
        }
      }
    }
    return list.sort((a, b) => a.name.localeCompare(b.name))
  }, [library])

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
