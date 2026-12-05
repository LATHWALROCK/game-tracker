import React, { useState, useEffect, useMemo } from 'react'
import { allowsHours } from '../constants'
import Cover from './Cover'
import GamePickerDropdown from './GamePickerDropdown'
import { normalizeTitle } from '../utils/psnDiff'
import { useOverlayClose } from '../hooks/useOverlayClose'
import { CloseIcon, PlusIcon, SplitIcon } from './PsnIcons'

/**
 * Inline workspace for dividing a PlayStation bundle/collection into library games.
 */
export function SplitGameWorkspace({ bundleGame, library, onCancel, onSaveSplit }) {
  const [subGames, setSubGames] = useState([
    { gameId: '', name: '', cover: '', hours: '', sectionKey: 'played' },
    { gameId: '', name: '', cover: '', hours: '', sectionKey: 'played' },
  ])
  const [errors, setErrors] = useState({})
  const [openDropdownIdx, setOpenDropdownIdx] = useState(null)
  const [saving, setSaving] = useState(false)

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
            sectionIcon: sec.icon || '',
            idx,
          })
        }
      }
    }
    return list.sort((a, b) => a.name.localeCompare(b.name))
  }, [library])

  const defaultSectionKey = availableSections.length > 0 ? availableSections[0].key : 'played'

  useEffect(() => {
    if (!bundleGame) return
    setSaving(false)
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
  }, [bundleGame, library, defaultSectionKey])

  const totalBundleHours = bundleGame?.hoursPlayed || 0
  const allocatedHours = useMemo(() => {
    const sum = subGames.reduce((acc, g) => {
      if (!allowsHours(g.sectionKey)) return acc
      const n = Number(g.hours)
      return acc + (Number.isFinite(n) && n > 0 ? n : 0)
    }, 0)
    return Math.round(sum * 10) / 10
  }, [subGames])

  const allocationPct = totalBundleHours > 0
    ? Math.min(100, Math.round((allocatedHours / totalBundleHours) * 100))
    : 0
  const isBalanced = totalBundleHours > 0 && Math.abs(allocatedHours - totalBundleHours) < 0.15
  const isOver = totalBundleHours > 0 && allocatedHours - totalBundleHours >= 0.15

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
    const hourRows = subGames.filter((g) => allowsHours(g.sectionKey)).length
    if (totalBundleHours <= 0 || hourRows === 0) return
    const perGame = Math.round((totalBundleHours / hourRows) * 10) / 10
    setSubGames((prev) =>
      prev.map((g) => (allowsHours(g.sectionKey) ? { ...g, hours: String(perGame) } : { ...g, hours: '' }))
    )
  }

  const validate = () => {
    const errs = {}
    subGames.forEach((g, i) => {
      if (!g.gameId && !g.name.trim()) {
        errs[`name_${i}`] = 'Select a game from your library'
      }
    })
    return errs
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length > 0) {
      setErrors(errs)
      return
    }

    setSaving(true)
    try {
      await onSaveSplit({
        bundleTitle: bundleGame.name,
        bundleHours: totalBundleHours,
        bundleCover: bundleGame.cover || '',
        children: subGames.map((g) => ({
          gameId: g.gameId,
          hours: allowsHours(g.sectionKey) && g.hours !== '' ? Number(g.hours) : undefined,
          sectionKey: g.sectionKey,
        })),
      })
    } finally {
      setSaving(false)
    }
  }

  if (!bundleGame) return null

  return (
    <form className="psn-subview" onSubmit={handleSubmit}>
      <div className="psn-subview-scroll">
        {/* Source Collection Banner + Hours Meter */}
        <div className="psn-split-hero">
          <div className="psn-split-hero-top">
            <Cover
              src={bundleGame.cover}
              alt={bundleGame.name}
              className="psn-hub-mini-img"
              placeholderClassName="psn-hub-mini-placeholder"
            />
            <div className="psn-split-hero-meta">
              <span className="psn-map-endpoint-kicker">Source Collection</span>
              <span className="psn-map-endpoint-title">{bundleGame.name}</span>
              <span className="psn-map-endpoint-sub">
                {totalBundleHours > 0 ? `${totalBundleHours}h recorded on PSN` : 'No playtime recorded on PSN'}
              </span>
            </div>
            {totalBundleHours > 0 && subGames.length > 0 && (
              <button
                type="button"
                className="btn btn-tiny btn-ghost"
                onClick={handleSplitEvenly}
                title="Distribute total hours equally"
              >
                Split Evenly
              </button>
            )}
          </div>

          {totalBundleHours > 0 && (
            <div className="psn-hours-meter">
              <div className="psn-hours-meter-labels">
                <span>Allocated: <strong>{allocatedHours}h</strong> / {totalBundleHours}h</span>
                <span className={`psn-hours-meter-status ${isBalanced ? 'is-balanced' : isOver ? 'is-over' : ''}`}>
                  {isBalanced
                    ? 'Balanced'
                    : isOver
                    ? `+${Math.round((allocatedHours - totalBundleHours) * 10) / 10}h over`
                    : `${Math.round((totalBundleHours - allocatedHours) * 10) / 10}h unallocated`}
                </span>
              </div>
              <div className="psn-hours-meter-track">
                <div
                  className={`psn-hours-meter-fill ${isBalanced ? 'is-balanced' : isOver ? 'is-over' : ''}`}
                  style={{ width: `${allocationPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {existingLibraryGames.length === 0 ? (
          <div className="psn-hub-empty">
            <p className="psn-hub-empty-title">No games in your library yet</p>
            <p className="psn-hub-empty-desc">
              Add individual games to your library first, then divide collections into them.
            </p>
          </div>
        ) : (
          <>
            <div className="psn-split-list">
              {subGames.map((game, idx) => (
                <div
                  key={idx}
                  className={`psn-split-item ${openDropdownIdx === idx ? 'is-dropdown-open' : ''}`}
                >
                  <div className="psn-split-item-head">
                    <span className="psn-split-badge">Title {idx + 1}</span>
                    <button
                      type="button"
                      className="psn-split-remove"
                      onClick={() => handleRemoveRow(idx)}
                      disabled={subGames.length <= 2}
                      title="Remove game from split"
                      aria-label={`Remove title ${idx + 1}`}
                    >
                      <CloseIcon size={13} />
                    </button>
                  </div>

                  <div className="psn-split-item-body">
                    <div className="psn-split-picker">
                      <GamePickerDropdown
                        selectedId={game.gameId}
                        selectedName={game.name}
                        libraryGames={existingLibraryGames}
                        onSelect={(libGame) => handleSelectGame(idx, libGame)}
                        error={errors[`name_${idx}`]}
                        onOpenChange={(open) => setOpenDropdownIdx(open ? idx : null)}
                        placeholder="Choose existing library game…"
                      />
                      {errors[`name_${idx}`] && (
                        <span className="form-error">{errors[`name_${idx}`]}</span>
                      )}
                    </div>

                    <div className="psn-split-item-controls">
                      <div className="psn-split-hours-wrap">
                        {allowsHours(game.sectionKey) ? (
                          <>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              placeholder="0"
                              value={game.hours}
                              onChange={(e) => handleFieldChange(idx, 'hours', e.target.value)}
                              className="psn-split-input"
                              aria-label={`Hours for title ${idx + 1}`}
                            />
                            <span className="psn-split-unit">h</span>
                          </>
                        ) : (
                          <span className="psn-split-nohours" title="Playtime not tracked for this section">
                            No hours
                          </span>
                        )}
                      </div>

                      <select
                        value={game.sectionKey}
                        onChange={(e) => handleFieldChange(idx, 'sectionKey', e.target.value)}
                        className="psn-split-select"
                        aria-label={`Section for title ${idx + 1}`}
                      >
                        {availableSections.map((sec) => (
                          <option key={sec.key} value={sec.key}>
                            {sec.icon} {sec.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              className="btn btn-ghost psn-split-add"
              onClick={handleAddRow}
            >
              <PlusIcon size={14} />
              <span>Add Title to Collection Split</span>
            </button>
          </>
        )}
      </div>

      <footer className="psn-drawer-footer">
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button
          type="submit"
          className="btn btn-psn"
          disabled={existingLibraryGames.length === 0 || saving}
        >
          <SplitIcon size={14} />
          <span>{saving ? 'Saving…' : `Save Split (${subGames.length})`}</span>
        </button>
      </footer>
    </form>
  )
}

export default function SplitGameModal({ isOpen, bundleGame, library, onClose, onSaveSplit }) {
  const overlayProps = useOverlayClose(onClose)

  if (!isOpen || !bundleGame) return null

  return (
    <div className="psn-drawer-backdrop" {...overlayProps}>
      <aside className="psn-drawer psn-drawer--sub" role="dialog" aria-modal="true" aria-label="Divide Collection">
        <header className="psn-drawer-header">
          <div className="psn-drawer-title-group">
            <span className="psn-drawer-emblem psn-drawer-emblem--accent" aria-hidden="true">
              <SplitIcon size={16} />
            </span>
            <div>
              <h2 className="psn-drawer-title">Divide Collection</h2>
              <p className="psn-drawer-subtitle">Split bundle into individual library games</p>
            </div>
          </div>
          <button type="button" className="psn-drawer-close" onClick={onClose} aria-label="Close">
            <CloseIcon size={16} />
          </button>
        </header>
        <div className="psn-drawer-body">
          <SplitGameWorkspace
            bundleGame={bundleGame}
            library={library}
            onCancel={onClose}
            onSaveSplit={async (payload) => {
              await onSaveSplit(payload)
              onClose()
            }}
          />
        </div>
      </aside>
    </div>
  )
}
