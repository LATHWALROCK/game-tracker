import React, { useState, useEffect, useMemo, useRef } from 'react'
import { THEMES, FALLBACK_THEME, allowsHours } from '../constants'
import { normalizeTitle } from '../utils/psnDiff'
import Cover from './Cover'
import { useOverlayClose } from '../hooks/useOverlayClose'
import { CheckIcon, ClockIcon, CloseIcon, PlusIcon } from './PsnIcons'

function TrashMiniIcon({ size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  )
}

export default function GameModal({ isOpen, mode, sections, editData, presetSection, onClose, onSubmit }) {
  const [section, setSection]           = useState('')
  const [name, setName]                 = useState('')
  const [imageFile, setImageFile]       = useState(null)
  const [previewUrl, setPreviewUrl]     = useState('')
  const [removeImage, setRemoveImage]   = useState(false)
  const [hoursPlayed, setHours]         = useState('')
  const [isDraggingOver, setIsDraggingOver] = useState(false)
  const [errors, setErrors]             = useState({})
  const [submitting, setSubmitting]     = useState(false)

  const fileInputRef = useRef(null)
  const nameInputRef = useRef(null)
  const overlayProps = useOverlayClose(onClose)

  useEffect(() => {
    if (!isOpen) return
    setSubmitting(false)
    setIsDraggingOver(false)
    if (mode === 'edit' && editData) {
      setSection(editData.sectionKey || '')
      setName(editData.game.name || '')
      setImageFile(null)
      setPreviewUrl(editData.game.cover || editData.game.imageUrl || '')
      setRemoveImage(false)
      setHours(editData.game.hoursPlayed != null ? String(editData.game.hoursPlayed) : '')
    } else {
      const firstSec = sections
        ? Object.keys(sections).find((k) => !k.startsWith('_') && sections[k]?.games)
        : ''
      setSection(presetSection || firstSec || 'played')
      setName('')
      setImageFile(null)
      setPreviewUrl('')
      setRemoveImage(false)
      setHours('')
    }
    setErrors({})
  }, [isOpen, mode, editData, sections, presetSection])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  const duplicateMatch = useMemo(() => {
    const raw = name.trim()
    if (!raw || !sections) return null
    const rawLower = raw.toLowerCase()
    const normInput = normalizeTitle(raw)
    const editId = mode === 'edit' ? editData?.game?._id : null
    const inputNum = normInput.match(/\d+$/)?.[0] || null

    let partialMatch = null

    for (const [secKey, sec] of Object.entries(sections)) {
      if (secKey.startsWith('_') || !Array.isArray(sec?.games)) continue
      for (const g of sec.games) {
        if (!g?.name) continue
        if (editId && g._id === editId) continue

        const gLower = g.name.trim().toLowerCase()
        const normG = normalizeTitle(g.name)
        if (gLower === rawLower || (normInput && normG && normG === normInput)) {
          return {
            name: g.name,
            sectionLabel: sec.label || secKey,
            theme: THEMES[secKey] || FALLBACK_THEME,
          }
        }

        if (!partialMatch && normInput.length >= 6 && normG.length >= 6) {
          const gNum = normG.match(/\d+$/)?.[0] || null
          if (inputNum === gNum && (normG.includes(normInput) || normInput.includes(normG))) {
            partialMatch = {
              name: g.name,
              sectionLabel: sec.label || secKey,
              theme: THEMES[secKey] || FALLBACK_THEME,
            }
          }
        }
      }
    }

    return partialMatch
  }, [name, sections, mode, editData])

  if (!isOpen) return null

  const showHours = allowsHours(section)
  const activeTheme = THEMES[section] || FALLBACK_THEME

  const sectionOptions = sections
    ? Object.entries(sections)
        .filter(([key, sec]) => !key.startsWith('_') && sec?.games)
        .map(([key, sec]) => ({
          key,
          label: sec.label || key,
          theme: THEMES[key] || FALLBACK_THEME,
        }))
    : []

  const applySelectedFile = (file) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setErrors((prev) => ({ ...prev, image: 'Please select a valid image file' }))
      return
    }
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl)
    }
    setImageFile(file)
    setPreviewUrl(URL.createObjectURL(file))
    setRemoveImage(false)
    setErrors((prev) => {
      const next = { ...prev }
      delete next.image
      return next
    })
  }

  const handleFileChange = (e) => {
    applySelectedFile(e.target.files?.[0])
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDraggingOver(false)
    applySelectedFile(e.dataTransfer.files?.[0])
  }

  const handleClearImage = (e) => {
    e.stopPropagation()
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl)
    }
    setImageFile(null)
    setPreviewUrl('')
    setRemoveImage(true)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const validate = () => {
    const e = {}
    if (!name.trim()) e.name = 'Game title is required'
    return e
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length > 0) {
      setErrors(errs)
      nameInputRef.current?.focus()
      return
    }
    setSubmitting(true)
    try {
      await onSubmit({
        section,
        name: name.trim(),
        imageFile,
        removeImage,
        hoursPlayed: showHours && hoursPlayed !== '' ? Number(hoursPlayed) : undefined,
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="modal-overlay" {...overlayProps}>
      <div
        className="modal modal--game-studio"
        style={{
          '--gm-color': activeTheme.color,
          '--gm-border': activeTheme.border,
        }}
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'edit' ? 'Edit Game' : 'Add Game'}
      >
        <input
          ref={fileInputRef}
          id="gm-image"
          type="file"
          accept="image/*"
          className="cover-file-input-hidden"
          onChange={handleFileChange}
        />

        {/* Atmospheric Stage Header */}
        <div
          className={`gm-stage ${isDraggingOver ? 'is-dragging' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true) }}
          onDragLeave={() => setIsDraggingOver(false)}
          onDrop={handleDrop}
        >
          {previewUrl && (
            <img
              className="gm-stage-bg"
              src={previewUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
            />
          )}
          <div className="gm-stage-scrim" aria-hidden="true" />
          <span className="gm-stage-title">
            {mode === 'edit' ? 'Edit Game' : 'Add Game'}
          </span>
        </div>

        {/* Centered Overlapping Cover Picker */}
        <form className="gm-main" onSubmit={handleSubmit} noValidate>
          <div
            className="gm-cover-wrap"
            onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true) }}
            onDragLeave={() => setIsDraggingOver(false)}
            onDrop={handleDrop}
          >
            <div className={`gm-cover-box ${isDraggingOver ? 'is-dragging' : ''}`}>
              <button
                type="button"
                className="gm-cover-trigger"
                onClick={() => fileInputRef.current?.click()}
                aria-label={previewUrl ? 'Replace cover art' : 'Upload cover art'}
                title={previewUrl ? 'Tap or drop image to replace' : 'Tap or drop image to upload'}
              >
                <Cover
                  src={previewUrl}
                  alt={name.trim() || 'Game Title'}
                  className="gm-cover-img"
                  placeholderClassName="gm-cover-placeholder"
                />
              </button>

              {previewUrl && (
                <button
                  type="button"
                  className="gm-cover-remove"
                  onClick={handleClearImage}
                  aria-label="Remove cover art"
                  title="Remove cover art"
                >
                  <TrashMiniIcon size={13} />
                </button>
              )}
            </div>
            {errors.image && <span className="form-error">{errors.image}</span>}
          </div>

          {/* Game Title */}
          <div className="gm-field">
            <label htmlFor="gm-name" className="gm-label">Title</label>
            <div className="gm-input-wrap">
              <input
                ref={nameInputRef}
                id="gm-name"
                type="text"
                className={`gm-input ${errors.name ? 'is-error' : ''}`}
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  if (errors.name && e.target.value.trim()) {
                    setErrors((prev) => {
                      const next = { ...prev }
                      delete next.name
                      return next
                    })
                  }
                }}
                placeholder="e.g. Elden Ring"
                autoFocus={mode === 'add'}
              />
              {name && (
                <button
                  type="button"
                  className="gm-input-clear"
                  onClick={() => {
                    setName('')
                    nameInputRef.current?.focus()
                  }}
                  aria-label="Clear title"
                >
                  <CloseIcon size={12} />
                </button>
              )}
            </div>
            {errors.name && <span className="form-error">{errors.name}</span>}
            {!errors.name && duplicateMatch && (
              <div className="gm-dup-warning" role="status">
                <span
                  className="gm-dup-dot"
                  style={{ backgroundColor: duplicateMatch.theme.color }}
                  aria-hidden="true"
                />
                <span>
                  Already in <strong>{duplicateMatch.sectionLabel}</strong> ({duplicateMatch.name})
                </span>
              </div>
            )}
          </div>

          {/* Shelf Selector (Colored Status Dots) */}
          <div className="gm-field">
            <span className="gm-label">Shelf</span>
            <div className="gm-shelf-grid" role="radiogroup" aria-label="Library Shelf">
              {sectionOptions.map((opt) => {
                const selected = opt.key === section
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`gm-shelf-pill ${selected ? 'is-active' : ''}`}
                    style={{
                      '--pill-color': opt.theme.color,
                      '--pill-bg': opt.theme.border,
                    }}
                    onClick={() => setSection(opt.key)}
                  >
                    <span
                      className="gm-shelf-dot"
                      style={{
                        backgroundColor: opt.theme.color,
                        boxShadow: selected ? `0 0 8px ${opt.theme.color}` : 'none',
                      }}
                      aria-hidden="true"
                    />
                    <span className="gm-shelf-label">{opt.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Time Played */}
          {showHours && (
            <div className="gm-field">
              <label htmlFor="gm-hours" className="gm-label">
                Time Played <span className="form-optional">optional</span>
              </label>
              <div className="gm-hours-input-box">
                <span className="gm-hours-icon" aria-hidden="true">
                  <ClockIcon size={14} />
                </span>
                <input
                  id="gm-hours"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  className="gm-input gm-input--hours"
                  value={hoursPlayed}
                  onChange={(e) => setHours(e.target.value)}
                  placeholder="0"
                />
                <span className="gm-hours-unit">hrs</span>
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="gm-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary gm-submit-btn" disabled={submitting}>
              {mode === 'edit' ? <CheckIcon size={14} /> : <PlusIcon size={14} />}
              <span>{submitting ? 'Saving…' : mode === 'edit' ? 'Save Changes' : 'Add Game'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
