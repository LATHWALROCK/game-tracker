import React from 'react'
import PlayStationLogo from './PlayStationLogo'

export default function Navbar({ onAddGame, onSyncPsn, onOpenRules, rulesCount = 0, saving }) {
  return (
    <nav className="navbar">
      <h1 className="brand">🎮 Game Tracker</h1>
      <div className="nav-actions">
        {/* Optimistic updates indicator */}
        {saving && (
          <span className="save-status" role="status">
            <span className="save-dot" aria-hidden="true" />
            Saving…
          </span>
        )}

        {/* View Ignored Games & Mapping Rules */}
        <button
          type="button"
          className="btn btn-ghost nav-rules-btn"
          onClick={onOpenRules}
          title="View ignored games, mapped titles, and split collections"
          aria-label="View PSN Mappings and Ignored Games"
        >
          <span>⚙️</span>
          <span>PSN Rules</span>
          {rulesCount > 0 && <span className="nav-rules-badge">{rulesCount}</span>}
        </button>

        {/* Sync PlayStation Button */}
        <button
          type="button"
          className="btn btn-psn"
          onClick={onSyncPsn}
          title="Sync with PlayStation Network"
          aria-label="Sync with PlayStation Network"
        >
          <PlayStationLogo size={19} className="ps-logo" />
          <span>Sync PSN</span>
        </button>

        {/* Add Game Button */}
        <button
          type="button"
          className="btn btn-primary"
          onClick={onAddGame}
        >
          + Add Game
        </button>
      </div>
    </nav>
  )
}
