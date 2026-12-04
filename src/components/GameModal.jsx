import React, { useState, useEffect, useRef } from 'react'
import { allowsHours } from '../constants'
import Select from './Select'
import Cover from './Cover'
import { useOverlayClose } from '../hooks/useOverlayClose'

export default function GameModal({ isOpen, mode, sections, editData, presetSection, onClose, onSubmit }) {
  const [section, setSection]         = useState('')
  const [name, setName]               = useState('')
  const [imageFile, setImageFile]     = useState(null)
  const [previewUrl, setPreviewUrl]   = useState('')
  const [removeImage, setRemoveImage] = useState(false)
  const [hoursPlayed, setHours]       = useState('')
  const [errors, setErrors]           = useState({})
  const [submitting, setSubmitting]   = useState(false)

  const fileInputRef = useRef(null)
  const overlayProps = useOverlayClose(onClose)

  useEffect(() => {
    if (!isOpen) return
    setSubmitting(false)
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

  // Clean up object URLs to avoid memory leaks
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  if (!isOpen) return null

  const showHours = allowsHours(section)

  const sectionOptions = sections
    ? Object.entries(sections)
        .filter(([key, sec]) => !key.startsWith('_') && sec?.games)
        .map(([key, sec]) => ({ value: key, label: `${sec.icon} ${sec.label}` }))
    : []

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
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

  const handleClearImage = () => {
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
    if (!name.trim()) e.name = 'Game name is required'
    return e
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length > 0) {
      setErrors(errs)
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
      <div className="modal modal--form">
        <div className="modal-header">
          <h2 className="modal-title">{mode === 'edit' ? 'Edit Game' : 'Add Game'}</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <span className="form-label">Section</span>
            <Select
              value={section}
              options={sectionOptions}
              onChange={setSection}
              label="Section"
              align="left"
            />
          </div>

          <div className="form-group">
            <label htmlFor="gm-name">Game Name</label>
            <input
              id="gm-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. The Witcher 3"
            />
            {errors.name && <span className="form-error">{errors.name}</span>}
          </div>

          {/* Direct image upload to Cloudinary — no external link input */}
          <div className="form-group">
            <label htmlFor="gm-image">Cover Image <span className="form-optional">optional</span></label>
            <div className="cover-upload-field">
              <div className="cover-preview cover-preview--lg">
                <Cover
                  src={previewUrl}
                  alt={name || 'Cover preview'}
                  className="cover-preview-img"
                  placeholderClassName="cover-preview-placeholder"
                />
              </div>

              <div className="cover-upload-controls">
                <input
                  ref={fileInputRef}
                  id="gm-image"
                  type="file"
                  accept="image/*"
                  className="cover-file-input-hidden"
                  onChange={handleFileChange}
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-tiny"
                  onClick={() => fileInputRef.current?.click()}
                >
                  📁 {previewUrl ? 'Change Image' : 'Upload Image'}
                </button>

                {previewUrl && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-tiny cover-remove-btn"
                    onClick={handleClearImage}
                  >
                    🗑 Remove
                  </button>
                )}

                <span className="form-help">
                  {imageFile ? `Selected: ${imageFile.name}` : 'Uploaded directly to Cloudinary.'}
                </span>
              </div>
            </div>
            {errors.image && <span className="form-error">{errors.image}</span>}
          </div>

          {showHours && (
            <div className="form-group">
              <label htmlFor="gm-hours">Hours Played <span className="form-optional">optional</span></label>
              <input
                id="gm-hours"
                type="number"
                min="0"
                step="any"
                value={hoursPlayed}
                onChange={(e) => setHours(e.target.value)}
                placeholder="e.g. 42"
              />
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving…' : mode === 'edit' ? 'Save Changes' : 'Add Game'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
