import React from 'react'
import PlayStationLogo from './PlayStationLogo'

export default function Navbar({ onAddGame, onSyncPsn, onOpenRules, rulesCount = 0, saving }) {
  return (
    <nav className="navbar">
      <h1 className="brand">
        <span aria-hidden="true">🎮</span>
        <span>Game Tracker</span>
      </h1>
      <div className="nav-actions">
        {/* Optimistic updates indicator */}
        {saving && (
          <span className="save-status" role="status" aria-label="Saving">
            <span className="save-dot" aria-hidden="true" />
            <span className="save-status-label">Saving…</span>
          </span>
        )}

        {/* View Ignored Games & Mapping Rules */}
        <button
          type="button"
          className="btn btn-ghost nav-rules-btn nav-icon-btn"
          onClick={onOpenRules}
          title="View ignored games, mapped titles, and split collections"
          aria-label={rulesCount > 0 ? `PSN Rules (${rulesCount})` : 'PSN Rules'}
        >
          <svg
            className="nav-svg-icon"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="4" y1="21" x2="4" y2="14" />
            <line x1="4" y1="10" x2="4" y2="3" />
            <line x1="12" y1="21" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12" y2="3" />
            <line x1="20" y1="21" x2="20" y2="16" />
            <line x1="20" y1="12" x2="20" y2="3" />
            <line x1="1" y1="14" x2="7" y2="14" />
            <line x1="9" y1="8" x2="15" y2="8" />
            <line x1="17" y1="16" x2="23" y2="16" />
          </svg>
          <span className="nav-btn-label">PSN Rules</span>
          {rulesCount > 0 && <span className="nav-rules-badge">{rulesCount}</span>}
        </button>

        {/* Sync PlayStation Button */}
        <button
          type="button"
          className="btn btn-psn nav-icon-btn"
          onClick={onSyncPsn}
          title="Sync with PlayStation Network"
          aria-label="Sync with PlayStation Network"
        >
          <PlayStationLogo size={19} className="ps-logo" />
          <span className="nav-btn-label">Sync PSN</span>
        </button>

        {/* Add Game Button */}
        <button
          type="button"
          className="btn btn-primary nav-icon-btn"
          onClick={onAddGame}
          title="Add Game"
          aria-label="Add Game"
        >
          <svg
            className="nav-svg-icon"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          <span className="nav-btn-label">Add Game</span>
        </button>
      </div>
    </nav>
  )
}
