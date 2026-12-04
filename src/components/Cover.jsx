import React, { useEffect, useState } from 'react'

const FALLBACK_PALETTES = [
  { bg: 'linear-gradient(145deg, #1d163b 0%, #11111c 100%)', glow: 'rgba(139, 92, 246, 0.28)', accent: '#a78bfa' },
  { bg: 'linear-gradient(145deg, #0f253d 0%, #0e121e 100%)', glow: 'rgba(56, 189, 248, 0.25)', accent: '#38bdf8' },
  { bg: 'linear-gradient(145deg, #0f2b25 0%, #0d1518 100%)', glow: 'rgba(52, 211, 153, 0.24)', accent: '#34d399' },
  { bg: 'linear-gradient(145deg, #331426 0%, #15101a 100%)', glow: 'rgba(244, 63, 94, 0.25)', accent: '#fb7185' },
  { bg: 'linear-gradient(145deg, #302012 0%, #151218 100%)', glow: 'rgba(245, 158, 11, 0.25)', accent: '#fbbf24' },
  { bg: 'linear-gradient(145deg, #16203d 0%, #0f121d 100%)', glow: 'rgba(96, 165, 250, 0.26)', accent: '#60a5fa' },
]

function hashTitle(str) {
  let h = 0
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0
  }
  return h
}

function getTitleSizeClass(len) {
  if (len <= 12) return 'cover-title-text--xl'
  if (len <= 24) return 'cover-title-text--lg'
  if (len <= 40) return 'cover-title-text--md'
  return 'cover-title-text--sm'
}

/**
 * Cover art with a typographic name fallback.
 * When no image is available or loading fails, renders a styled poster card
 * displaying the game's name instead of a generic icon.
 */
export default function Cover({
  src, alt = '', className, placeholderClassName, placeholder = '', ...rest
}) {
  const [failed, setFailed] = useState(false)

  useEffect(() => { setFailed(false) }, [src])

  if (!src || failed) {
    const label = (alt || placeholder || 'Untitled').trim()
    const palette = FALLBACK_PALETTES[hashTitle(label) % FALLBACK_PALETTES.length]
    const sizeClass = getTitleSizeClass(label.length)

    return (
      <div
        className={`${placeholderClassName || ''} cover-title-fallback`}
        style={{
          '--ph-bg': palette.bg,
          '--ph-glow': palette.glow,
          '--ph-accent': palette.accent,
        }}
        title={label}
      >
        <span className="cover-title-glow" aria-hidden="true" />
        <div className="cover-title-lockup">
          <span className="cover-title-bar" aria-hidden="true" />
          <span className={`cover-title-text ${sizeClass}`}>{label}</span>
        </div>
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading="lazy"
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      {...rest}
    />
  )
}
