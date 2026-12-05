import React, { useMemo, useState } from 'react'
import GameCard from './GameCard'
import Select from './Select'
import { ClockIcon, SortIcon } from './PsnIcons'
import { THEMES, FALLBACK_THEME, isSortable } from '../constants'
import { SORT_MODES, sortGames, arrayMove } from '../utils/gameOrdering'

export default function GameSection({
  sectionKey,
  section,
  dragItem,
  isDropSection,
  onCardDragStart,
  onCardDragEnd,
  onSectionDragOver,
  onSectionDragLeave,
  onDelete,
  onDetail,
  onReorder,
  onMoveGame,
  onAddToSection,
}) {
  const theme = THEMES[sectionKey] || FALLBACK_THEME
  const games = section.games || []
  const showSort = isSortable(sectionKey)

  const [sortMode, setSortMode] = useState('manual')
  const [showHoursOverlay, setShowHoursOverlay] = useState(false)
  const [overIdx, setOverIdx] = useState(null)

  const handleSortChange = (nextMode) => {
    setSortMode(nextMode)
    if (nextMode === 'hours') {
      setShowHoursOverlay(true)
    }
  }

  const displayGames = useMemo(() => sortGames(games, sortMode), [games, sortMode])
  const dragEnabled = games.length > 0

  const handleDragStart = (idx, game, e) => {
    // Firefox requires dataTransfer.setData to be called for the drag to proceed at all.
    e.dataTransfer.setData('text/plain', String(game._id || idx))
    e.dataTransfer.effectAllowed = 'move'
    onCardDragStart?.({ gameId: game._id, fromSection: sectionKey, fromIdx: idx })
  }

  const handleCardDragOver = (idx, e) => {
    if (!dragItem) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (dragItem.fromSection === sectionKey) {
      if (sortMode === 'manual') setOverIdx(idx)
    } else {
      setOverIdx(idx)
      onSectionDragOver?.(sectionKey)
    }
  }

  const handleCardDrop = (idx, e) => {
    e.preventDefault()
    e.stopPropagation()
    setOverIdx(null)
    if (!dragItem) return

    if (dragItem.fromSection === sectionKey) {
      if (sortMode === 'manual' && dragItem.fromIdx !== idx) {
        onReorder(sectionKey, arrayMove(games, dragItem.fromIdx, idx))
      }
      onCardDragEnd?.()
      return
    }

    const insertIdx = sortMode === 'manual' ? idx : null
    onMoveGame?.(dragItem.gameId, dragItem.fromSection, sectionKey, insertIdx)
  }

  const handleSectionDragOver = (e) => {
    if (!dragItem || dragItem.fromSection === sectionKey) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    onSectionDragOver?.(sectionKey)
  }

  const handleSectionDragLeave = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setOverIdx(null)
      onSectionDragLeave?.(sectionKey)
    }
  }

  const handleSectionDrop = (e) => {
    if (!dragItem || dragItem.fromSection === sectionKey) return
    e.preventDefault()
    e.stopPropagation()
    setOverIdx(null)
    onMoveGame?.(dragItem.gameId, dragItem.fromSection, sectionKey, null)
  }

  const handleDragEnd = () => {
    setOverIdx(null)
    onCardDragEnd?.()
  }

  const isDraggingWithinSelf = dragItem?.fromSection === sectionKey

  return (
    <section
      className={`game-section ${isDropSection ? 'game-section--drop-target' : ''}`}
      style={{ '--theme-color': theme.color, '--theme-border': theme.border }}
      onDragOver={handleSectionDragOver}
      onDragLeave={handleSectionDragLeave}
      onDrop={handleSectionDrop}
    >
      <header className="section-header">
        <div className="section-header-row">
          <span className="section-icon-tile" aria-hidden="true">{section.icon}</span>

          <div className="section-titles">
            <h2 className="section-title">{section.label}</h2>
            <span className="section-count">
              {games.length} {games.length === 1 ? 'game' : 'games'}
            </span>
          </div>

          {showSort && games.length > 0 && (
            <div className="section-controls">
              <button
                type="button"
                className={`section-hours-toggle ${showHoursOverlay ? 'is-active' : ''}`}
                aria-pressed={showHoursOverlay}
                onClick={() => setShowHoursOverlay((prev) => !prev)}
                title={showHoursOverlay ? 'Hide hours played' : 'Show hours played'}
                aria-label={showHoursOverlay ? `Hide hours played in ${section.label}` : `Show hours played in ${section.label}`}
              >
                <ClockIcon size={15} />
                <span className="section-hours-label">Hours</span>
              </button>

              <div className="section-sort">
                <Select
                  value={sortMode}
                  options={SORT_MODES}
                  onChange={handleSortChange}
                  label={`Sort ${section.label}`}
                  mobileIcon={<SortIcon size={15} />}
                  active={sortMode !== 'manual'}
                />
              </div>
            </div>
          )}
        </div>

        <div className="section-rule" />
      </header>

      {games.length === 0 ? (
        <div className={`section-empty ${isDropSection ? 'section-empty--drop' : ''}`}>
          <span className="section-empty-icon" aria-hidden="true">{section.icon}</span>
          <p className="section-empty-text">
            {isDropSection ? `Drop to move to ${section.label}` : `No games in ${section.label} yet`}
          </p>
          {!isDropSection && (
            <button className="btn btn-ghost" onClick={onAddToSection}>+ Add a game</button>
          )}
        </div>
      ) : (
        <div className="cards-grid">
          {displayGames.map((game, idx) => (
            <GameCard
              key={game._id || `${sectionKey}-${game.name}-${game.addedAt ?? idx}`}
              game={game}
              sectionKey={sectionKey}
              showHours={showHoursOverlay}
              onDetail={() => onDetail(game, sectionKey, games.indexOf(game))}
              draggable={dragEnabled}
              isDragging={isDraggingWithinSelf && dragItem?.gameId === game._id}
              isDropTarget={
                overIdx === idx &&
                (!isDraggingWithinSelf || dragItem?.fromIdx !== idx)
              }
              onDragStart={(e) => handleDragStart(idx, game, e)}
              onDragOver={(e) => handleCardDragOver(idx, e)}
              onDrop={(e) => handleCardDrop(idx, e)}
              onDragEnd={handleDragEnd}
            />
          ))}
        </div>
      )}
    </section>
  )
}
