import React, { useState, useEffect, useMemo } from 'react'
import { allowsHours } from '../constants'
import GamePickerDropdown from './GamePickerDropdown'
import { normalizeTitle } from '../utils/psnDiff'
import { useOverlayClose } from '../hooks/useOverlayClose'

export default function SplitGameModal({ isOpen, bundleGame, library, onClose, onSaveSplit }) {
  const [subGames, setSubGames] = useState([
    { gameId: '', name: '', cover: '', hours: '', sectionKey: 'played' },
    { gameId: '', name: '', cover: '', hours: '', sectionKey: 'played' },
  ])
  const [errors, setErrors] = useState({})
  const [openDropdownIdx, setOpenDropdownIdx] = useState(null)
  const overlayProps = useOverlayClose(onClose)

  const availableSections = useMemo(() => {
    if (!library) return []
    return Object.entries(library)
      .filter(([k, sec]) => !k.startsWith('_') && sec?.games)
      .map(([key, sec]) => ({ key, label: sec.label, icon: sec.icon }))
  }, [library])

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

  const defaultSectionKey = availableSections.length > 0 ? availableSections[0].key : 'played'

  useEffect(() => {
    if (isOpen && bundleGame) {
      const norm = normalizeTitle(bundleGame.name)
      const existingSplit = (library?._psn_rules?.splits || []).find(
        (s) => s.psnTitleNorm === norm || normalizeTitle(s.originalTitle) === norm
      )

      if (existingSplit && Array.isArray(existingSplit.games) && existingSplit.games.length >= 2) {
        setSubGames(
          existingSplit.games.map((g) => ({
            gameId: g.gameId || '',
            name: g.name,
            cover: g.cover || '',
            hours: g.hours != null ? String(g.hours) : '',
            sectionKey: g.sectionKey || defaultSectionKey,
          }))
        )
      } else {
        const initialHours = bundleGame.hoursPlayed || 0
        const halfHours = initialHours > 0 ? Math.round((initialHours / 2) * 10) / 10 : ''

        setSubGames([
          { gameId: '', name: '', cover: '', hours: halfHours !== '' ? String(halfHours) : '', sectionKey: defaultSectionKey },
          { gameId: '', name: '', cover: '', hours: halfHours !== '' ? String(halfHours) : '', sectionKey: defaultSectionKey },
        ])
      }
      setErrors({})
    }
  }, [isOpen, bundleGame, library, defaultSectionKey])

  const handleAddRow = () => {
    setSubGames((prev) => [...prev, { gameId: '', name: '', cover: '', hours: '', sectionKey: defaultSectionKey }])
  }

  const handleRemoveRow = (idx) => {
    if (subGames.length <= 2) return
    setSubGames((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleFieldChange = (idx, field, value) => {
    setSubGames((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    )
  }

  const handleSelectGame = (idx, libGame) => {
    setSubGames((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item
        if (!libGame) {
          return { ...item, gameId: '', name: '', cover: '', sectionKey: defaultSectionKey }
        }
        return {
          ...item,
          gameId: libGame._id,
          name: libGame.name,
          cover: libGame.cover || '',
          sectionKey: libGame.sectionKey || item.sectionKey,
        }
      })
    )
    setErrors((prev) => {
      const next = { ...prev }
      delete next[`name_${idx}`]
      return next
    })
  }

  const handleSplitEvenly = () => {
    const totalHours = bundleGame?.hoursPlayed || 0
    const hourRows = subGames.filter((g) => allowsHours(g.sectionKey)).length
    if (totalHours <= 0 || hourRows === 0) return
    const perGame = Math.round((totalHours / hourRows) * 10) / 10
    setSubGames((prev) =>
      prev.map((g) => (allowsHours(g.sectionKey) ? { ...g, hours: String(perGame) } : { ...g, hours: '' }))
    )
  }

  const validate = () => {
    const errs = {}
    subGames.forEach((g, i) => {
      if (!g.gameId && !g.name.trim()) {
        errs[`name_${i}`] = 'Please select a game from your library'
      }
    })
    return errs
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length > 0) {
      setErrors(errs)
      return
    }

    onSaveSplit({
      bundleTitle: bundleGame.name,
      bundleHours: bundleGame.hoursPlayed || 0,
      bundleCover: bundleGame.cover || '',
      children: subGames.map((g) => ({
        gameId: g.gameId,
        hours: allowsHours(g.sectionKey) && g.hours !== '' ? Number(g.hours) : undefined,
        sectionKey: g.sectionKey,
      })),
    })
    onClose()
  }

  if (!isOpen || !bundleGame) return null

  return (
    <div className="modal-overlay" {...overlayProps}>
      <div className="modal modal--split-game">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              <span className="split-icon" aria-hidden="true">✂️</span> Divide Collection
            </h2>
            <p className="modal-subtitle">
              Divide <strong>"{bundleGame.name}"</strong> into games already in your library (stored via parent reference).
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div className="split-hours-banner">
          <div className="split-hours-stat">
            <span className="split-hours-label">Total Recorded on PSN:</span>
            <span className="split-hours-val">{bundleGame.hoursPlayed || 0}h</span>
          </div>
          {bundleGame.hoursPlayed > 0 && subGames.length > 0 && (
            <button
              type="button"
              className="btn btn-tiny btn-ghost"
              onClick={handleSplitEvenly}
              title="Evenly divide the total hours across all sub-games"
            >
              Divide Hours Evenly
            </button>
          )}
        </div>

        {existingLibraryGames.length === 0 ? (
          <div className="game-picker-empty" style={{ padding: '2rem 1rem' }}>
            <p style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text)', marginBottom: '0.4rem' }}>
              No games in your library yet
            </p>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Add individual games to your library first, then you can divide collections into them.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="split-games-list">
              {subGames.map((game, idx) => (
                <div key={idx} className={`split-game-row ${openDropdownIdx === idx ? 'split-game-row--open' : ''}`}>
                  <span className="split-row-num">{idx + 1}</span>

                  <div className="split-col-title">
                    <GamePickerDropdown
                      selectedId={game.gameId}
                      selectedName={game.name}
                      libraryGames={existingLibraryGames}
                      onSelect={(libGame) => handleSelectGame(idx, libGame)}
                      error={errors[`name_${idx}`]}
                      onOpenChange={(open) => setOpenDropdownIdx(open ? idx : null)}
                    />
                    {errors[`name_${idx}`] && (
                      <span className="form-error">{errors[`name_${idx}`]}</span>
                    )}
                  </div>

                  <div className="split-col-hours">
                    {allowsHours(game.sectionKey) ? (
                      <>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="Hours"
                          value={game.hours}
                          onChange={(e) => handleFieldChange(idx, 'hours', e.target.value)}
                          className="split-input split-input--hours"
                          title="Playtime hours for this title"
                        />
                        <span className="split-hours-unit">h</span>
                      </>
                    ) : (
                      <span className="split-hours-unit" title="Playtime is not tracked for Multiplayer games">—</span>
                    )}
                  </div>

                  <div className="split-col-section">
                    <select
                      value={game.sectionKey}
                      onChange={(e) => handleFieldChange(idx, 'sectionKey', e.target.value)}
                      className="split-select"
                      title="Library Section"
                    >
                      {availableSections.map((sec) => (
                        <option key={sec.key} value={sec.key}>
                          {sec.icon} {sec.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    className="split-del-btn"
                    onClick={() => handleRemoveRow(idx)}
                    disabled={subGames.length <= 2}
                    title="Remove game"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>

            <div className="split-add-btn-wrap">
              <button
                type="button"
                className="btn btn-tiny btn-ghost"
                onClick={handleAddRow}
              >
                + Add Another Game to Split
              </button>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save Split & Map ({subGames.length} Games)
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
