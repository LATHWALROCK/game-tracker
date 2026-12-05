import React, { useState, useEffect, useMemo, useRef } from 'react'
import Cover from './Cover'
import { allowsHours } from '../constants'

/**
 * Dropdown selector that ONLY shows existing games from the user's library,
 * featuring cover art thumbnails, section badges, and quick search.
 */
export default function GamePickerDropdown({
  selectedId,
  selectedName,
  libraryGames,
  onSelect,
  error,
  onOpenChange,
  placeholder = '🎮 Choose an existing game from your library…',
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [openUpwards, setOpenUpwards] = useState(false)
  const dropdownRef = useRef(null)

  const handleToggle = (open) => {
    setIsOpen(open)
    if (onOpenChange) onOpenChange(open)
  }

  const selectedGame = useMemo(() => {
    if (selectedId) {
      const byId = libraryGames.find((g) => g._id === selectedId)
      if (byId) return byId
    }
    if (selectedName) {
      return libraryGames.find((g) => g.name.toLowerCase() === selectedName.toLowerCase()) || null
    }
    return null
  }, [selectedId, selectedName, libraryGames])

  const filteredGames = useMemo(() => {
    if (!search.trim()) return libraryGames
    const q = search.toLowerCase().trim()
    return libraryGames.filter((g) => g.name.toLowerCase().includes(q))
  }, [libraryGames, search])

  useEffect(() => {
    if (isOpen && dropdownRef.current) {
      const rect = dropdownRef.current.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      if (spaceBelow < 280 && rect.top > spaceBelow) {
        setOpenUpwards(true)
      } else {
        setOpenUpwards(false)
      }
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        handleToggle(false)
      }
    }
    document.addEventListener('pointerdown', handleClickOutside)
    return () => document.removeEventListener('pointerdown', handleClickOutside)
  }, [isOpen])

  return (
    <div
      className={`game-picker-dropdown ${isOpen ? 'game-picker-dropdown--open' : ''} ${error ? 'game-picker-dropdown--error' : ''}`}
      ref={dropdownRef}
    >
      <button
        type="button"
        className={`game-picker-trigger ${selectedGame ? 'game-picker-trigger--selected' : ''}`}
        onClick={() => handleToggle(!isOpen)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        {selectedGame ? (
          <div className="game-picker-selected-item">
            <Cover
              src={selectedGame.cover}
              alt={selectedGame.name}
              className="game-picker-thumb"
              placeholderClassName="game-picker-thumb-placeholder"
            />
            <div className="game-picker-item-details">
              <span className="game-picker-title">{selectedGame.name}</span>
              <span className="game-picker-sub">
                {selectedGame.sectionIcon} {selectedGame.sectionLabel}
                {allowsHours(selectedGame.sectionKey) ? ` • ⏱ ${selectedGame.hoursPlayed || 0}h` : ''}
              </span>
            </div>
          </div>
        ) : (
          <span className="game-picker-placeholder">{placeholder}</span>
        )}
        <span className="game-picker-arrow">{isOpen ? '▴' : '▾'}</span>
      </button>

      {isOpen && (
        <div
          className={`game-picker-popover ${openUpwards ? 'game-picker-popover--upwards' : ''}`}
          role="listbox"
        >
          <div className="game-picker-search-wrap">
            <input
              type="text"
              className="game-picker-search-input"
              placeholder="Search library games…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              autoFocus
              onClick={(e) => e.stopPropagation()}
            />
            {search && (
              <button
                type="button"
                className="game-picker-search-clear"
                onClick={(e) => {
                  e.stopPropagation()
                  setSearch('')
                }}
                aria-label="Clear search"
              >
                ✕
              </button>
            )}
          </div>

          <div className="game-picker-list">
            {filteredGames.length === 0 ? (
              <div className="game-picker-empty">
                {search ? 'No matching games found' : 'No games found in library'}
              </div>
            ) : (
              filteredGames.map((g) => {
                const isCurrent = selectedGame && g._id === selectedGame._id
                return (
                  <button
                    key={g._id || `${g.sectionKey}-${g.name}-${g.idx}`}
                    type="button"
                    className={`game-picker-option ${isCurrent ? 'game-picker-option--active' : ''}`}
                    onClick={() => {
                      onSelect(g)
                      handleToggle(false)
                      setSearch('')
                    }}
                    role="option"
                    aria-selected={isCurrent}
                  >
                    <Cover
                      src={g.cover}
                      alt={g.name}
                      className="game-picker-option-thumb"
                      placeholderClassName="game-picker-option-thumb-placeholder"
                    />
                    <div className="game-picker-option-info">
                      <span className="game-picker-option-title">{g.name}</span>
                      <span className="game-picker-option-meta">
                        {g.sectionIcon} {g.sectionLabel}
                        {allowsHours(g.sectionKey) ? ` • ⏱ ${g.hoursPlayed || 0}h in library` : ''}
                      </span>
                    </div>
                    {isCurrent && <span className="game-picker-check">✓</span>}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
