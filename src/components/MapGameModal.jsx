import React, { useState, useEffect, useMemo } from 'react'
import Cover from './Cover'
import GamePickerDropdown from './GamePickerDropdown'
import { useOverlayClose } from '../hooks/useOverlayClose'

/**
 * Modal for mapping a detected PlayStation game to another game already present in the library.
 */
export default function MapGameModal({ isOpen, sourceGame, library, onClose, onSaveMap }) {
  const [targetGame, setTargetGame] = useState(null)
  const [error, setError] = useState('')
  const overlayProps = useOverlayClose(onClose)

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
            sectionIcon: sec.icon || '🎮',
            idx,
          })
        }
      }
    }
    return list.sort((a, b) => a.name.localeCompare(b.name))
  }, [library])

  useEffect(() => {
    if (isOpen) {
      setTargetGame(null)
      setError('')
    }
  }, [isOpen, sourceGame])

  if (!isOpen || !sourceGame) return null

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!targetGame?._id) {
      setError('Please select an existing game from your library.')
      return
    }
    onSaveMap(sourceGame.name, targetGame._id, sourceGame.cover || '')
    onClose()
  }

  return (
    <div className="modal-overlay" {...overlayProps}>
      <div className="modal modal--map-game">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              <span aria-hidden="true">🔗</span> Map to Existing Game
            </h2>
            <p className="modal-subtitle">
              Link <strong>"{sourceGame.name}"</strong> to a game already in your library so PlayStation sync updates that game instead of creating a duplicate.
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div className="map-source-preview">
          <Cover
            src={sourceGame.cover}
            alt={sourceGame.name}
            className="psn-thumb"
            placeholderClassName="psn-thumb-placeholder"
          />
          <div className="map-source-info">
            <span className="map-source-label">PlayStation Title</span>
            <span className="map-source-title">{sourceGame.name}</span>
            {sourceGame.hoursPlayed > 0 && (
              <span className="map-source-hours">⏱ {sourceGame.hoursPlayed}h on PSN</span>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <span className="form-label">Map to Library Game</span>
            <GamePickerDropdown
              selectedId={targetGame?._id}
              selectedName={targetGame?.name}
              libraryGames={existingLibraryGames}
              onSelect={(g) => {
                setTargetGame(g)
                setError('')
              }}
              error={error}
            />
            {error && <span className="form-error">{error}</span>}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={existingLibraryGames.length === 0}>
              Save Mapping
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
