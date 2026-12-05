import React, { useEffect, useState } from 'react'
import { THEMES, FALLBACK_THEME, allowsHours } from '../constants'
import Cover from './Cover'
import { useOverlayClose } from '../hooks/useOverlayClose'

export default function DetailModal({ isOpen, game, sectionKey, sectionLabel, onClose, onEdit, onDelete }) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [photoExpanded, setPhotoExpanded] = useState(false)
  const [imgRatio, setImgRatio] = useState(1)
  const overlayProps = useOverlayClose(onClose)

  useEffect(() => {
    setConfirmingDelete(false)
    setPhotoExpanded(false)
    setImgRatio(1)
  }, [isOpen, game])

  if (!isOpen || !game) return null

  const theme = THEMES[sectionKey] || FALLBACK_THEME
  const showHours = allowsHours(sectionKey) && game.hoursPlayed != null

  const handlePhotoClick = (e) => {
    e.stopPropagation()
    const { naturalWidth, naturalHeight } = e.currentTarget
    if (naturalWidth && naturalHeight) {
      setImgRatio(naturalWidth / naturalHeight)
    }
    setPhotoExpanded(true)
  }

  return (
    <>
      <div className="modal-overlay" {...overlayProps}>
        <div className="modal modal--detail">
          <button
            type="button"
            className="modal-close detail-modal-close"
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>

          {/* Hero: the cover doubles as its own blurred backdrop */}
          <div className="detail-hero">
            {game.cover && (
              <img className="detail-backdrop" src={game.cover} alt="" aria-hidden="true"
                   referrerPolicy="no-referrer" />
            )}
            <div className="detail-scrim" aria-hidden="true" />

            <div className="detail-hero-body">
              <div className="detail-cover-wrap">
                <Cover
                  src={game.cover}
                  alt={game.name}
                  className="detail-cover detail-cover--clickable"
                  placeholderClassName="detail-cover-placeholder"
                  onClick={handlePhotoClick}
                  title="Click to enlarge photo"
                />
              </div>

              <h2 className="detail-title">{game.name}</h2>

              <div className="detail-meta">
                <span
                  className="detail-badge"
                  style={{
                    backgroundColor: theme.border,
                    color: theme.color,
                    borderColor: theme.color
                  }}
                >
                  {sectionLabel || 'Game'}
                </span>

                {showHours && (
                  <div className="detail-hours">
                    <span className="detail-hours-icon">⏱</span>
                    <span>{game.hoursPlayed}h played</span>
                  </div>
                )}

                {game.ignoreFromPsnSync && (
                  <span className="detail-rule-pill detail-rule-pill--ignore">
                    🚫 Ignored in PS Sync
                  </span>
                )}

                {game.parent && (
                  <span className="detail-rule-pill detail-rule-pill--parent">
                    ✂️ Part of: {game.parent.psnTitle || game.parent.name}
                  </span>
                )}

                {game.mappedTo && (
                  <span className="detail-rule-pill detail-rule-pill--map">
                    🔗 Mapped to: {game.mappedTo.name}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="detail-layout">
            <div className="detail-info">

              {/* Actions */}
              <div className="detail-actions">
                <button
                  className="btn btn-primary detail-action-btn"
                  onClick={onEdit}
                >
                  <span>✏️</span> Edit Game
                </button>
                {confirmingDelete ? (
                  <div className="detail-actions-row">
                    <button
                      className="btn btn-ghost detail-action-btn"
                      onClick={() => setConfirmingDelete(false)}
                    >
                      Cancel
                    </button>
                    <button
                      className="btn btn-danger btn-danger--armed detail-action-btn"
                      onClick={onDelete}
                    >
                      <span>⚠️</span> Confirm Delete?
                    </button>
                  </div>
                ) : (
                  <button
                    className="btn btn-danger detail-action-btn"
                    onClick={() => setConfirmingDelete(true)}
                  >
                    <span>🗑</span> Delete
                  </button>
                )}
              </div>

            </div>
          </div>
        </div>
      </div>

      {/* Enlarged photo lightbox: collapses ONLY when clicking the photo itself */}
      {photoExpanded && game.cover && (
        <div
          className="photo-lightbox-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`${game.name} enlarged cover photo`}
          onPointerDown={e => e.stopPropagation()}
          onClick={e => e.stopPropagation()}
        >
          <img
            src={game.cover}
            alt={game.name}
            className="photo-lightbox-img"
            style={{ '--img-ratio': imgRatio }}
            draggable={false}
            referrerPolicy="no-referrer"
            onLoad={(e) => {
              const { naturalWidth, naturalHeight } = e.currentTarget
              if (naturalWidth && naturalHeight) {
                setImgRatio(naturalWidth / naturalHeight)
              }
            }}
            onClick={(e) => {
              e.stopPropagation()
              setPhotoExpanded(false)
            }}
            title="Click photo to collapse"
          />
        </div>
      )}
    </>
  )
}
