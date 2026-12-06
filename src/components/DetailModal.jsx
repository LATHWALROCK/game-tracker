import React, { useEffect, useState } from 'react'
import { THEMES, FALLBACK_THEME, allowsHours } from '../constants'
import Cover from './Cover'
import { useOverlayClose } from '../hooks/useOverlayClose'
import { formatShortDate, formatRelativeDays } from '../utils/dateFormat'
import { EyeOffIcon, LinkIcon, SplitIcon } from './PsnIcons'

function EditIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
    </svg>
  )
}

function TrashIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  )
}

export default function DetailModal({
  isOpen,
  game,
  sectionKey,
  sectionLabel,
  onClose,
  onEdit,
  onDelete,
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const overlayProps = useOverlayClose(onClose)

  useEffect(() => {
    setConfirmingDelete(false)
  }, [isOpen, game])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (confirmingDelete) setConfirmingDelete(false)
        else onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, confirmingDelete, onClose])

  if (!isOpen || !game) return null

  const theme = THEMES[sectionKey] || FALLBACK_THEME
  const showHours = allowsHours(sectionKey) && game.hoursPlayed != null
  const lastPlayedLabel = formatShortDate(game.lastPlayedAt)
  const firstPlayedLabel = formatShortDate(game.firstPlayedAt)
  const relDays = formatRelativeDays(game.lastPlayedAt)
  const hasRules = Boolean(game.ignoreFromPsnSync || game.parent || game.mappedTo)

  return (
    <div className="modal-overlay" {...overlayProps}>
      <div
        className="modal modal--game-detail"
        style={{
          '--gd-color': theme.color,
          '--gd-border': theme.border,
        }}
        role="dialog"
        aria-modal="true"
        aria-label={game.name}
      >
        {/* Atmospheric Stage + Top-Right Icon Action Bar */}
        <div className="gd-stage">
          {game.cover && (
            <img
              src={game.cover}
              alt=""
              aria-hidden="true"
              className="gd-stage-bg"
              referrerPolicy="no-referrer"
            />
          )}
          <div className="gd-stage-scrim" aria-hidden="true" />

          <div className="gd-top-actions">
            <button
              type="button"
              className="gd-icon-btn gd-icon-btn--edit"
              onClick={onEdit}
              aria-label="Edit game"
              title="Edit game"
            >
              <EditIcon size={15} />
            </button>
            <button
              type="button"
              className={`gd-icon-btn gd-icon-btn--delete ${confirmingDelete ? 'is-armed' : ''}`}
              onClick={() => setConfirmingDelete((prev) => !prev)}
              aria-label="Delete game"
              title="Delete game"
            >
              <TrashIcon size={15} />
            </button>
          </div>
        </div>

        {/* Large Centered Cover Artwork Showcase */}
        <div className="gd-main">
          <div className="gd-cover-wrap">
            <div className="gd-cover-tile">
              <Cover
                src={game.cover}
                alt={game.name}
                className="gd-cover-img"
                placeholderClassName="gd-poster-placeholder"
              />
            </div>
          </div>

          {/* Title */}
          <div className="gd-header">
            <h2 className="gd-title">{game.name}</h2>
          </div>

          {/* Telemetry Cards (Shelf & Time Played + Separate Last Played) */}
          <div className="gd-telemetry-stack">
            <div className={`gd-telemetry ${showHours ? 'is-split' : 'is-single'}`}>
              <div className="gd-telemetry-cell">
                <span className="gd-telemetry-label">Shelf</span>
                <div className="gd-telemetry-value">
                  <span
                    className="gd-status-dot"
                    style={{ backgroundColor: theme.color, boxShadow: `0 0 8px ${theme.color}` }}
                    aria-hidden="true"
                  />
                  <span>{sectionLabel || 'Game'}</span>
                </div>
              </div>

              {showHours && (
                <div className="gd-telemetry-cell">
                  <span className="gd-telemetry-label">Time Played</span>
                  <div className="gd-telemetry-value gd-telemetry-value--hours">
                    <span>{game.hoursPlayed}</span>
                    <span className="gd-telemetry-unit">hrs</span>
                  </div>
                </div>
              )}
            </div>

            {lastPlayedLabel && (
              <div
                className="gd-telemetry is-single"
                title={firstPlayedLabel ? `First played ${firstPlayedLabel} • Last played ${lastPlayedLabel}` : `Last played ${lastPlayedLabel}`}
              >
                <div className="gd-telemetry-cell">
                  <span className="gd-telemetry-label">Last Played</span>
                  <div className="gd-telemetry-value gd-telemetry-value--date">
                    <span>{lastPlayedLabel}</span>
                    {relDays && <span className="gd-telemetry-rel">{relDays}</span>}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* PSN Sync Lineage */}
          {hasRules && (
            <div className="gd-relations">
              {game.parent && (
                <div className="gd-relation-row gd-relation-row--split">
                  <span className="gd-relation-icon"><SplitIcon size={13} /></span>
                  <div className="gd-relation-text">
                    <span className="gd-relation-kicker">Divided Collection</span>
                    <span className="gd-relation-val">
                      From {game.parent.psnTitle || game.parent.name}
                    </span>
                  </div>
                </div>
              )}

              {game.mappedTo && (
                <div className="gd-relation-row gd-relation-row--map">
                  <span className="gd-relation-icon"><LinkIcon size={13} /></span>
                  <div className="gd-relation-text">
                    <span className="gd-relation-kicker">Mapped Alias</span>
                    <span className="gd-relation-val">
                      Links into {game.mappedTo.name}
                    </span>
                  </div>
                </div>
              )}

              {game.ignoreFromPsnSync && (
                <div className="gd-relation-row gd-relation-row--ignore">
                  <span className="gd-relation-icon"><EyeOffIcon size={13} /></span>
                  <div className="gd-relation-text">
                    <span className="gd-relation-kicker">PlayStation Sync</span>
                    <span className="gd-relation-val">Ignored from future updates</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Delete Confirmation Banner (shown only after tapping Delete icon) */}
          {confirmingDelete && (
            <div className="gd-delete-confirm">
              <p className="gd-delete-prompt">
                Delete <strong>{game.name}</strong> from your library?
              </p>
              <div className="gd-delete-btns">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setConfirmingDelete(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-danger--armed"
                  onClick={onDelete}
                >
                  <TrashIcon size={14} />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
