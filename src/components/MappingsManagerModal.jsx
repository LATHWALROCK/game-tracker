import React, { useState, useMemo, useEffect } from 'react'
import { allowsHours } from '../constants'
import Cover from './Cover'
import { useOverlayClose } from '../hooks/useOverlayClose'

export default function MappingsManagerModal({ isOpen, library, rules, onClose, onRemoveRule }) {
  const [activeTab, setActiveTab] = useState('all') // 'all' | 'mappings' | 'splits' | 'ignored'
  const [search, setSearch] = useState('')
  const overlayProps = useOverlayClose(onClose)

  useEffect(() => {
    if (isOpen) {
      setActiveTab('all')
      setSearch('')
    }
  }, [isOpen])

  const effectiveRules = rules || library?._psn_rules || { ignored: [], splits: [], mappings: [] }
  const { ignored = [], splits = [], mappings = [] } = effectiveRules
  const totalRules = ignored.length + splits.length + mappings.length

  const sectionMeta = useMemo(() => {
    const map = {}
    if (!library) return map
    for (const [k, sec] of Object.entries(library)) {
      if (!k.startsWith('_') && sec) {
        map[k] = { label: sec.label || k, icon: sec.icon || '🎮' }
      }
    }
    return map
  }, [library])

  const q = search.trim().toLowerCase()

  const filteredMappings = useMemo(() => {
    if (activeTab !== 'all' && activeTab !== 'mappings') return []
    if (!q) return mappings
    return mappings.filter(
      (m) =>
        m.sourceName.toLowerCase().includes(q) ||
        m.targetName.toLowerCase().includes(q)
    )
  }, [mappings, activeTab, q])

  const filteredSplits = useMemo(() => {
    if (activeTab !== 'all' && activeTab !== 'splits') return []
    if (!q) return splits
    return splits.filter(
      (s) =>
        s.originalTitle.toLowerCase().includes(q) ||
        (s.games || []).some((g) => g.name.toLowerCase().includes(q))
    )
  }, [splits, activeTab, q])

  const filteredIgnored = useMemo(() => {
    if (activeTab !== 'all' && activeTab !== 'ignored') return []
    if (!q) return ignored
    return ignored.filter(
      (i) =>
        (i.psnTitle || '').toLowerCase().includes(q) ||
        (i.name || '').toLowerCase().includes(q)
    )
  }, [ignored, activeTab, q])

  const visibleCount = filteredMappings.length + filteredSplits.length + filteredIgnored.length

  if (!isOpen) return null

  return (
    <div className="modal-overlay" {...overlayProps}>
      <div className="modal modal--mappings-manager">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">⚙️ PlayStation Rules, Mappings & Ignored Games</h2>
            <p className="modal-subtitle">
              Inspect and manage every game ignored from PS Sync, mapped to another game, or divided from a parent collection.
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        {/* Summary Filter Tabs + Search */}
        {totalRules > 0 && (
          <div className="rules-toolbar">
            <div className="psn-filter-tabs" role="tablist">
              <button
                type="button"
                className={`psn-tab ${activeTab === 'all' ? 'psn-tab--active' : ''}`}
                onClick={() => setActiveTab('all')}
              >
                <span>All</span>
                <span className="psn-tab-badge">{totalRules}</span>
              </button>
              <button
                type="button"
                className={`psn-tab ${activeTab === 'ignored' ? 'psn-tab--active' : ''}`}
                onClick={() => setActiveTab('ignored')}
              >
                <span>🚫 Ignored</span>
                <span className="psn-tab-badge">{ignored.length}</span>
              </button>
              <button
                type="button"
                className={`psn-tab ${activeTab === 'mappings' ? 'psn-tab--active' : ''}`}
                onClick={() => setActiveTab('mappings')}
              >
                <span>🔗 Mapped</span>
                <span className="psn-tab-badge">{mappings.length}</span>
              </button>
              <button
                type="button"
                className={`psn-tab ${activeTab === 'splits' ? 'psn-tab--active' : ''}`}
                onClick={() => setActiveTab('splits')}
              >
                <span>✂️ Divided</span>
                <span className="psn-tab-badge">{splits.length}</span>
              </button>
            </div>

            <div className="psn-search-box" style={{ minWidth: '180px' }}>
              <span className="psn-search-icon" aria-hidden="true">🔍</span>
              <input
                type="text"
                className="psn-search-input"
                placeholder="Filter rules or games…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  className="psn-search-clear"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        )}

        {totalRules === 0 ? (
          <div className="psn-empty-state" style={{ padding: '2rem 1rem' }}>
            <span className="psn-empty-icon" aria-hidden="true">📋</span>
            <p className="psn-empty-title">No Custom Rules Yet</p>
            <p className="psn-empty-text">
              When running PlayStation Sync, use <strong>🔗 Map to Game</strong>, <strong>✂️ Split Collection</strong>, or <strong>🚫 Ignore</strong> to save rules here.
            </p>
          </div>
        ) : visibleCount === 0 ? (
          <div className="psn-empty-state" style={{ padding: '2rem 1rem' }}>
            <span className="psn-empty-icon" aria-hidden="true">🔍</span>
            <p className="psn-empty-title">No matching rules</p>
            <p className="psn-empty-text">Try clearing your search filter or switching tabs.</p>
          </div>
        ) : (
          <div className="mappings-list">
            {/* Mapped Games (mappedTo) */}
            {filteredMappings.map((item) => {
              const sec = sectionMeta[item.targetSection] || { label: item.targetSection, icon: '🎮' }
              return (
                <div key={`map-${item._id}`} className="mapping-card">
                  <div className="mapping-card-main">
                    <div className="mapping-card-header">
                      <span className="mapping-badge mapping-badge--map">🔗 Mapped Game</span>
                      <span className="mapping-title">{item.sourceName}</span>
                      <span className="mapping-meta-note">
                        {item.hiddenFromLibrary ? 'PSN Title Alias' : 'Library Game'}
                      </span>
                    </div>

                    <div className="mapping-target-preview">
                      <Cover
                        src={item.sourceCover}
                        alt={item.sourceName}
                        className="mapping-mini-thumb"
                        placeholderClassName="mapping-mini-thumb-placeholder"
                      />
                      <span className="mapping-arrow">→</span>
                      <Cover
                        src={item.targetCover}
                        alt={item.targetName}
                        className="mapping-mini-thumb"
                        placeholderClassName="mapping-mini-thumb-placeholder"
                      />
                      <div className="mapping-target-info">
                        <span className="mapping-target-name">{item.targetName}</span>
                        <span className="mapping-target-sec">
                          {sec.icon} {sec.label}
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-tiny btn-danger"
                    onClick={() => onRemoveRule(item._id, 'map')}
                    title="Remove this game mapping"
                  >
                    Unmap
                  </button>
                </div>
              )
            })}

            {/* Divided Collections (parent -> children) */}
            {filteredSplits.map((item) => (
              <div key={`split-${item._id}`} className="mapping-card">
                <div className="mapping-card-main">
                  <div className="mapping-card-header">
                    <span className="mapping-badge mapping-badge--split">✂️ Divided Parent</span>
                    {item.totalHours > 0 && (
                      <span className="mapping-meta-note">⏱ {item.totalHours}h total on PSN</span>
                    )}
                  </div>

                  <div className="mapping-target-preview" style={{ marginTop: '0.2rem' }}>
                    <Cover
                      src={item.cover}
                      alt={item.originalTitle}
                      className="mapping-mini-thumb"
                      placeholderClassName="mapping-mini-thumb-placeholder"
                    />
                    <div className="mapping-target-info">
                      <span className="mapping-target-name">{item.originalTitle}</span>
                    </div>
                  </div>

                  {Array.isArray(item.games) && item.games.length > 0 && (
                    <div className="mapping-subgames">
                      <span className="mapping-sub-label">
                        Divided into {item.games.length} {item.games.length === 1 ? 'game' : 'games'}:
                      </span>
                      <div className="mapping-children-grid">
                        {item.games.map((g, i) => {
                          const sec = sectionMeta[g.sectionKey] || { label: g.sectionKey, icon: '🎮' }
                          return (
                            <div key={g.gameId || i} className="mapping-child-chip">
                              <Cover
                                src={g.cover}
                                alt={g.name}
                                className="mapping-mini-thumb"
                                placeholderClassName="mapping-mini-thumb-placeholder"
                              />
                              <div className="mapping-child-info">
                                <span className="mapping-child-name">{g.name}</span>
                                <span className="mapping-child-meta">
                                  {sec.icon} {sec.label}
                                  {(!g.sectionKey || allowsHours(g.sectionKey)) && g.hours != null ? ` • ${g.hours}h` : ''}
                                </span>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-tiny btn-danger"
                  onClick={() => onRemoveRule(item._id, 'split')}
                  title="Remove parent division rule"
                >
                  Remove
                </button>
              </div>
            ))}

            {/* Ignored Games (ignoreFromPsnSync) */}
            {filteredIgnored.map((item) => {
              const sec = sectionMeta[item.section] || { label: item.section, icon: '🎮' }
              return (
                <div key={`ignore-${item._id}`} className="mapping-card">
                  <div className="mapping-card-main">
                    <div className="mapping-card-header">
                      <span className="mapping-badge mapping-badge--ignore">🚫 Ignored from PS Sync</span>
                    </div>

                    <div className="mapping-target-preview" style={{ marginTop: '0.2rem' }}>
                      <Cover
                        src={item.cover}
                        alt={item.psnTitle || item.name}
                        className="mapping-mini-thumb"
                        placeholderClassName="mapping-mini-thumb-placeholder"
                      />
                      <div className="mapping-target-info">
                        <span className="mapping-target-name">{item.psnTitle || item.name}</span>
                        <span className="mapping-target-sec">
                          {item.hiddenFromLibrary
                            ? 'PSN-only title (hidden from library)'
                            : `In Library • ${sec.icon} ${sec.label}${allowsHours(item.section) && item.hoursPlayed != null ? ` • ⏱ ${item.hoursPlayed}h` : ''}`}
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-tiny btn-danger"
                    onClick={() => onRemoveRule(item._id, 'ignore')}
                    title="Stop ignoring this game during PS Sync"
                  >
                    Restore
                  </button>
                </div>
              )
            })}
          </div>
        )}

        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
