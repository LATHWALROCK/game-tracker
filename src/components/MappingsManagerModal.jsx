import React, { useState, useMemo, useEffect } from 'react'
import { allowsHours } from '../constants'
import Cover from './Cover'
import PlayStationLogo from './PlayStationLogo'
import { MapGameWorkspace } from './MapGameModal'
import { SplitGameWorkspace } from './SplitGameModal'
import { useOverlayClose } from '../hooks/useOverlayClose'
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CloseIcon,
  EyeOffIcon,
  LinkIcon,
  RotateCcwIcon,
  SearchIcon,
  SlidersIcon,
  SplitIcon,
} from './PsnIcons'

/**
 * Reusable Rules Inspector body used both inside the standalone Rules Drawer
 * and inline inside the PlayStation Sync Hub.
 */
export function RulesWorkspace({ library, rules, onRemoveRule, onEditMap, onEditSplit }) {
  const [activeTab, setActiveTab] = useState('all') // 'all' | 'mappings' | 'splits' | 'ignored'
  const [search, setSearch] = useState('')
  const [removingKey, setRemovingKey] = useState(null)

  const effectiveRules = rules || library?._psn_rules || { ignored: [], splits: [], mappings: [] }
  const { ignored = [], splits = [], mappings = [] } = effectiveRules
  const totalRules = ignored.length + splits.length + mappings.length

  const sectionMeta = useMemo(() => {
    const map = {}
    if (!library) return map
    for (const [k, sec] of Object.entries(library)) {
      if (!k.startsWith('_') && sec) {
        map[k] = { label: sec.label || k, icon: sec.icon || '' }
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

  const toggleCategory = (cat) => {
    setActiveTab((prev) => (prev === cat ? 'all' : cat))
  }

  const handleRemove = async (id, ruleType) => {
    const key = `${ruleType}-${id}`
    setRemovingKey(key)
    try {
      await onRemoveRule(id, ruleType)
    } finally {
      setRemovingKey(null)
    }
  }

  return (
    <div className="psn-hub-rules">
      {/* Interactive 3-tile overview Bento */}
      <div className="psn-rules-bento" role="tablist" aria-label="Filter rules by type">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'mappings'}
          className={`psn-bento-card psn-bento-card--map ${activeTab === 'mappings' ? 'is-active' : ''}`}
          onClick={() => toggleCategory('mappings')}
        >
          <span className="psn-bento-icon"><LinkIcon size={15} /></span>
          <span className="psn-bento-val">{mappings.length}</span>
          <span className="psn-bento-label">Mapped</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'splits'}
          className={`psn-bento-card psn-bento-card--split ${activeTab === 'splits' ? 'is-active' : ''}`}
          onClick={() => toggleCategory('splits')}
        >
          <span className="psn-bento-icon"><SplitIcon size={15} /></span>
          <span className="psn-bento-val">{splits.length}</span>
          <span className="psn-bento-label">Divided</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ignored'}
          className={`psn-bento-card psn-bento-card--ignore ${activeTab === 'ignored' ? 'is-active' : ''}`}
          onClick={() => toggleCategory('ignored')}
        >
          <span className="psn-bento-icon"><EyeOffIcon size={15} /></span>
          <span className="psn-bento-val">{ignored.length}</span>
          <span className="psn-bento-label">Ignored</span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      {totalRules > 0 && (
        <div className="psn-hub-search-bar">
          <div className="psn-hub-search-wrap">
            <span className="psn-hub-search-icon"><SearchIcon size={14} /></span>
            <input
              type="text"
              className="psn-hub-search-input"
              placeholder="Search mapped, divided, or ignored titles…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                className="psn-hub-search-clear"
                onClick={() => setSearch('')}
                aria-label="Clear search"
              >
                <CloseIcon size={12} />
              </button>
            )}
          </div>
          {activeTab !== 'all' && (
            <button
              type="button"
              className="psn-hub-chip-reset"
              onClick={() => setActiveTab('all')}
            >
              Show All ({totalRules})
            </button>
          )}
        </div>
      )}

      {/* Feed */}
      <div className="psn-hub-scroll">
        {totalRules === 0 ? (
          <div className="psn-hub-empty">
            <div className="psn-hub-empty-orb">
              <SlidersIcon size={22} />
            </div>
            <p className="psn-hub-empty-title">No custom rules yet</p>
            <p className="psn-hub-empty-desc">
              Rules let you link PSN editions to existing library entries, split multi-game collections, or mute titles you do not track.
            </p>
          </div>
        ) : visibleCount === 0 ? (
          <div className="psn-hub-empty">
            <div className="psn-hub-empty-orb">
              <SearchIcon size={20} />
            </div>
            <p className="psn-hub-empty-title">No matching rules</p>
            <p className="psn-hub-empty-desc">Try clearing your search or showing all rule categories.</p>
            <button
              type="button"
              className="btn btn-tiny btn-ghost"
              onClick={() => {
                setSearch('')
                setActiveTab('all')
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="psn-rules-stream">
            {/* MAPPED BRIDGES */}
            {filteredMappings.map((item) => {
              const sec = sectionMeta[item.targetSection] || { label: item.targetSection, icon: '' }
              const busy = removingKey === `map-${item._id}`
              return (
                <article key={`map-${item._id}`} className="psn-rule-node psn-rule-node--map">
                  <div className="psn-rule-node-top">
                    <span className="psn-rule-kind psn-rule-kind--map">
                      <LinkIcon size={12} />
                      Mapped Alias
                    </span>
                    <div className="psn-rule-node-actions">
                      {onEditMap && (
                        <button
                          type="button"
                          className="psn-rule-action psn-rule-action--edit"
                          onClick={() => onEditMap(item)}
                          disabled={busy}
                          title="Edit target game for this mapping"
                        >
                          Edit
                        </button>
                      )}
                      <button
                        type="button"
                        className="psn-rule-action"
                        onClick={() => handleRemove(item._id, 'map')}
                        disabled={busy}
                        title="Remove mapping"
                      >
                        {busy ? 'Removing…' : 'Unlink'}
                      </button>
                    </div>
                  </div>

                  <div className="psn-rule-bridge">
                    <div className="psn-rule-source-pill">
                      <Cover
                        src={item.sourceCover}
                        alt={item.sourceName}
                        className="psn-hub-mini-img"
                        placeholderClassName="psn-hub-mini-placeholder"
                      />
                      <div className="psn-rule-target-meta">
                        <span className="psn-rule-source-kicker">PSN</span>
                        <span className="psn-rule-source-name">{item.sourceName}</span>
                      </div>
                    </div>

                    <span className="psn-rule-bridge-arrow" aria-hidden="true">
                      <ArrowRightIcon size={14} />
                    </span>

                    <div className="psn-rule-target-box">
                      <Cover
                        src={item.targetCover}
                        alt={item.targetName}
                        className="psn-hub-mini-img"
                        placeholderClassName="psn-hub-mini-placeholder"
                      />
                      <div className="psn-rule-target-meta">
                        <span className="psn-rule-target-name">{item.targetName}</span>
                        <span className="psn-rule-target-sub">
                          {sec.icon ? `${sec.icon} ` : ''}{sec.label}
                        </span>
                      </div>
                    </div>
                  </div>
                </article>
              )
            })}

            {/* DIVIDED TREE NODES */}
            {filteredSplits.map((item) => {
              const busy = removingKey === `split-${item._id}`
              return (
                <article key={`split-${item._id}`} className="psn-rule-node psn-rule-node--split">
                  <div className="psn-rule-node-top">
                    <span className="psn-rule-kind psn-rule-kind--split">
                      <SplitIcon size={12} />
                      Divided Collection
                    </span>
                    <div className="psn-rule-node-actions">
                      {onEditSplit && (
                        <button
                          type="button"
                          className="psn-rule-action psn-rule-action--edit"
                          onClick={() => onEditSplit(item)}
                          disabled={busy}
                          title="Edit divided titles and hours"
                        >
                          Edit
                        </button>
                      )}
                      <button
                        type="button"
                        className="psn-rule-action"
                        onClick={() => handleRemove(item._id, 'split')}
                        disabled={busy}
                        title="Remove division rule"
                      >
                        {busy ? 'Removing…' : 'Dissolve'}
                      </button>
                    </div>
                  </div>

                  <div className="psn-rule-parent-row">
                    <Cover
                      src={item.cover}
                      alt={item.originalTitle}
                      className="psn-hub-mini-img"
                      placeholderClassName="psn-hub-mini-placeholder"
                    />
                    <div className="psn-rule-target-meta">
                      <span className="psn-rule-target-name">{item.originalTitle}</span>
                      <span className="psn-rule-target-sub">
                        {item.totalHours > 0 ? `${item.totalHours}h recorded on PSN • ` : ''}
                        {item.games?.length || 0} linked {item.games?.length === 1 ? 'title' : 'titles'}
                      </span>
                    </div>
                  </div>

                  {Array.isArray(item.games) && item.games.length > 0 && (
                    <div className="psn-rule-branches">
                      {item.games.map((g, i) => {
                        const sec = sectionMeta[g.sectionKey] || { label: g.sectionKey, icon: '' }
                        return (
                          <div key={g.gameId || i} className="psn-rule-branch-chip">
                            <Cover
                              src={g.cover}
                              alt={g.name}
                              className="psn-hub-mini-img"
                              placeholderClassName="psn-hub-mini-placeholder"
                            />
                            <div className="psn-rule-branch-info">
                              <span className="psn-rule-branch-name">{g.name}</span>
                              <span className="psn-rule-branch-meta">
                                {sec.icon ? `${sec.icon} ` : ''}{sec.label}
                                {(!g.sectionKey || allowsHours(g.sectionKey)) && g.hours != null ? ` • ${g.hours}h` : ''}
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </article>
              )
            })}

            {/* IGNORED ARCHIVE */}
            {filteredIgnored.map((item) => {
              const sec = sectionMeta[item.section] || { label: item.section, icon: '' }
              const busy = removingKey === `ignore-${item._id}`
              return (
                <article key={`ignore-${item._id}`} className="psn-rule-node psn-rule-node--ignore">
                  <div className="psn-rule-node-top">
                    <span className="psn-rule-kind psn-rule-kind--ignore">
                      <EyeOffIcon size={12} />
                      Ignored
                    </span>
                    <button
                      type="button"
                      className="psn-rule-action psn-rule-action--restore"
                      onClick={() => handleRemove(item._id, 'ignore')}
                      disabled={busy}
                      title="Stop ignoring this title during sync"
                    >
                      <RotateCcwIcon size={12} />
                      <span>{busy ? 'Restoring…' : 'Restore'}</span>
                    </button>
                  </div>

                  <div className="psn-rule-ignore-row">
                    <Cover
                      src={item.cover}
                      alt={item.psnTitle || item.name}
                      className="psn-hub-mini-img"
                      placeholderClassName="psn-hub-mini-placeholder"
                    />
                    <div className="psn-rule-target-meta">
                      <span className="psn-rule-target-name">{item.psnTitle || item.name}</span>
                      <span className="psn-rule-target-sub">
                        {item.hiddenFromLibrary
                          ? 'Excluded from sync & library'
                          : `In library (${sec.icon ? `${sec.icon} ` : ''}${sec.label})${allowsHours(item.section) && item.hoursPlayed != null ? ` • ${item.hoursPlayed}h` : ''}`}
                      </span>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export default function MappingsManagerModal({
  isOpen,
  library,
  rules,
  onClose,
  onRemoveRule,
  onSaveSplit,
  onSaveMap,
}) {
  const [editingRule, setEditingRule] = useState(null) // null | { type: 'map', sourceGame } | { type: 'split', bundleGame }
  const overlayProps = useOverlayClose(onClose)

  useEffect(() => {
    if (isOpen) {
      setEditingRule(null)
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (editingRule) {
          e.stopPropagation()
          setEditingRule(null)
        } else {
          onClose()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, editingRule, onClose])

  if (!isOpen) return null

  const headerInfo = editingRule?.type === 'map'
    ? {
        title: 'Edit Mapping',
        subtitle: 'Change the linked library entry',
      }
    : editingRule?.type === 'split'
    ? {
        title: 'Edit Divided Collection',
        subtitle: 'Adjust split titles, sections & hours',
      }
    : {
        title: 'PlayStation Rules',
        subtitle: 'Aliases, collection splits & muted titles',
      }

  return (
    <div className="psn-drawer-backdrop" {...overlayProps}>
      <aside className="psn-drawer psn-drawer--rules" role="dialog" aria-modal="true" aria-label={headerInfo.title}>
        <header className="psn-drawer-header">
          <div className="psn-drawer-title-group">
            {editingRule ? (
              <button
                type="button"
                className="psn-drawer-back"
                onClick={() => setEditingRule(null)}
                aria-label="Back to rules"
                title="Back"
              >
                <ArrowLeftIcon size={16} />
              </button>
            ) : (
              <span className="psn-drawer-emblem" aria-hidden="true">
                <PlayStationLogo size={18} color="#ffffff" />
              </span>
            )}
            <div className="psn-drawer-headings">
              <h2 className="psn-drawer-title">{headerInfo.title}</h2>
              <p className="psn-drawer-subtitle">{headerInfo.subtitle}</p>
            </div>
          </div>
          <button type="button" className="psn-drawer-close" onClick={onClose} aria-label="Close rules drawer">
            <CloseIcon size={16} />
          </button>
        </header>

        <div className="psn-drawer-body">
          {editingRule?.type === 'map' ? (
            <MapGameWorkspace
              sourceGame={editingRule.sourceGame}
              library={library}
              onCancel={() => setEditingRule(null)}
              onSaveMap={async (psnTitle, targetGameId, extra = {}) => {
                if (!onSaveMap) return
                await onSaveMap({
                  psnTitle,
                  sourceGameId: extra.sourceGameId ?? editingRule.sourceGame?.sourceGameId,
                  targetGameId,
                  cover: extra.cover ?? editingRule.sourceGame?.cover ?? '',
                  hoursPlayed: extra.hoursPlayed ?? editingRule.sourceGame?.hoursPlayed,
                })
                setEditingRule(null)
              }}
            />
          ) : editingRule?.type === 'split' ? (
            <SplitGameWorkspace
              bundleGame={editingRule.bundleGame}
              library={library}
              onCancel={() => setEditingRule(null)}
              onSaveSplit={async (payload) => {
                if (!onSaveSplit) return
                await onSaveSplit(payload)
                setEditingRule(null)
              }}
            />
          ) : (
            <RulesWorkspace
              library={library}
              rules={rules}
              onRemoveRule={onRemoveRule}
              onEditMap={onSaveMap ? (item) => setEditingRule({
                type: 'map',
                sourceGame: {
                  name: item.sourceName,
                  cover: item.sourceCover || '',
                  hoursPlayed: item.sourceHours,
                  targetGameId: item.targetGameId,
                  sourceGameId: item.hiddenFromLibrary ? undefined : item._id,
                },
              }) : undefined}
              onEditSplit={onSaveSplit ? (item) => setEditingRule({
                type: 'split',
                bundleGame: {
                  name: item.originalTitle,
                  cover: item.cover || '',
                  hoursPlayed: item.totalHours || 0,
                },
              }) : undefined}
            />
          )}
        </div>

        {!editingRule && (
          <footer className="psn-drawer-footer psn-drawer-footer--end">
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Done
            </button>
          </footer>
        )}
      </aside>
    </div>
  )
}
