import React, { useEffect, useState, useCallback } from 'react'
import { allowsHours } from './constants'
import { useGames } from './hooks/useGames'
import { useToast } from './hooks/useToast'
import Navbar from './components/Navbar'
import StatsPanel from './components/StatsPanel'
import GameSection from './components/GameSection'
import GameModal from './components/GameModal'
import DetailModal from './components/DetailModal'
import PsnSyncModal from './components/PsnSyncModal'
import PsnStoreModal from './components/PsnStoreModal'
import RecapModal from './components/RecapModal'
import MappingsManagerModal from './components/MappingsManagerModal'
import Skeleton from './components/Skeleton'
import Toast from './components/Toast'

function buildGameFormData({
  section,
  name,
  imageFile,
  coverUrl,
  removeImage,
  hoursPlayed,
  omitHours = false,
  firstPlayedAt,
  lastPlayedAt,
}) {
  const fd = new FormData()
  fd.append('section', section)
  fd.append('name', name)
  if (!omitHours) {
    if (allowsHours(section) && hoursPlayed !== undefined && hoursPlayed !== '') {
      fd.append('hoursPlayed', String(hoursPlayed))
    } else {
      fd.append('hoursPlayed', '')
    }
  }
  if (firstPlayedAt) {
    fd.append('firstPlayedAt', String(firstPlayedAt))
  }
  if (lastPlayedAt) {
    fd.append('lastPlayedAt', String(lastPlayedAt))
  }
  if (imageFile) {
    fd.append('image', imageFile)
  } else if (coverUrl) {
    fd.append('coverUrl', coverUrl)
  } else if (removeImage) {
    fd.append('removeImage', 'true')
  }
  return fd
}

export default function App() {
  const {
    data,
    loading,
    error,
    saving,
    loadGames,
    createGame,
    updateGame,
    deleteGame,
    reorderGames,
    moveGame,
    mapGame,
    splitGame,
    ignoreGame,
    removeRule,
    applyPsnSync,
  } = useGames()
  const { toast, showToast } = useToast()

  const [gameModal, setGameModal] = useState({ open: false, mode: 'add', editData: null, presetSection: null })
  const [detailModal, setDetailModal] = useState({ open: false, game: null, sectionKey: null, idx: null })
  const [psnModalOpen, setPsnModalOpen] = useState(false)
  const [storeModalOpen, setStoreModalOpen] = useState(false)
  const [recapModalOpen, setRecapModalOpen] = useState(false)
  const [rulesModalOpen, setRulesModalOpen] = useState(false)
  const [focusedSection, setFocusedSection] = useState(null)
  const [dragItem, setDragItem] = useState(null) // { gameId, fromSection, fromIdx }
  const [dropSection, setDropSection] = useState(null)

  const psnRules = data?._psn_rules || { ignored: [], splits: [], mappings: [] }
  const rulesCount =
    (psnRules.ignored?.length || 0) +
    (psnRules.splits?.length || 0) +
    (psnRules.mappings?.length || 0)

  useEffect(() => { loadGames() }, [loadGames])

  // ADD GAME (uploads image to Cloudinary & persists in MongoDB)
  const handleAddSubmit = useCallback(async (payload) => {
    try {
      const fd = buildGameFormData(payload)
      await createGame(fd)
      setGameModal({ open: false, mode: 'add', editData: null, presetSection: null })
      showToast('Game added!', 'success')
    } catch (e) {
      showToast(e.message, 'error')
    }
  }, [createGame, showToast])

  // EDIT GAME
  const handleEditSubmit = useCallback(async (payload) => {
    const gameId = gameModal.editData?.game?._id
    if (!gameId) return
    try {
      const fd = buildGameFormData(payload)
      await updateGame(gameId, fd)
      setGameModal({ open: false, mode: 'add', editData: null, presetSection: null })
      setDetailModal({ open: false, game: null, sectionKey: null, idx: null })
      showToast('Game updated!', 'success')
    } catch (e) {
      showToast(e.message, 'error')
    }
  }, [gameModal, updateGame, showToast])

  // DELETE GAME
  const handleDelete = useCallback(async (sectionKey, idx) => {
    const target = data?.[sectionKey]?.games?.[idx]
    if (!target?._id) return
    try {
      await deleteGame(target._id)
      setDetailModal({ open: false, game: null, sectionKey: null, idx: null })
      showToast('Game deleted.', 'info')
    } catch (e) {
      showToast(e.message, 'error')
    }
  }, [data, deleteGame, showToast])

  // REORDER GAMES WITHIN A SECTION
  const handleReorder = useCallback(async (sectionKey, newGames) => {
    try {
      await reorderGames(sectionKey, newGames)
    } catch (e) {
      showToast(e.message, 'error')
    }
  }, [reorderGames, showToast])

  const handleToggleSectionFilter = useCallback((sectionKey) => {
    setFocusedSection((prev) => (prev === sectionKey ? null : sectionKey))
  }, [])

  // MOVE A GAME ACROSS SHELVES VIA DRAG & DROP
  const handleMoveGame = useCallback(async (gameId, fromSection, toSection, targetIndex = null) => {
    setDragItem(null)
    setDropSection(null)
    try {
      await moveGame(gameId, fromSection, toSection, targetIndex)
      const label = data?.[toSection]?.label || toSection
      showToast(`Moved to ${label}`, 'success')
    } catch (e) {
      showToast(e.message, 'error')
    }
  }, [moveGame, data, showToast])

  // APPLY MANUALLY APPROVED PSN CHANGES
  const handlePsnApply = useCallback(async (approvedChanges) => {
    if (!approvedChanges || approvedChanges.length === 0) return null
    try {
      const res = await applyPsnSync(approvedChanges)
      const count = approvedChanges.length
      showToast(`PlayStation sync applied! (${count} ${count === 1 ? 'change' : 'changes'})`, 'success')
      return res
    } catch (e) {
      showToast(e.message, 'error')
      throw e
    }
  }, [applyPsnSync, showToast])

  const handleAddFromStore = useCallback(async ({ section, name, coverUrl, hoursPlayed, firstPlayedAt, lastPlayedAt }) => {
    try {
      const fd = buildGameFormData({ section, name, coverUrl, hoursPlayed, firstPlayedAt, lastPlayedAt })
      await createGame(fd)
      showToast(`Added "${name}" to library!`, 'success')
    } catch (e) {
      showToast(e.message, 'error')
      throw e
    }
  }, [createGame, showToast])

  const handleUpdateFromStore = useCallback(async (gameId, payload) => {
    try {
      const fd = buildGameFormData(payload)
      const res = await updateGame(gameId, fd)
      showToast(`Updated "${payload.name}"!`, 'success')
      return res
    } catch (e) {
      showToast(e.message, 'error')
      throw e
    }
  }, [updateGame, showToast])

  const handleSaveSplit = useCallback(async (payload) => {
    try {
      const res = await splitGame(payload)
      showToast('Collection split saved!', 'success')
      return res
    } catch (e) {
      showToast(e.message, 'error')
      return null
    }
  }, [splitGame, showToast])

  const handleSaveMap = useCallback(async (payload) => {
    try {
      const res = await mapGame(payload)
      showToast('Game mapping saved!', 'success')
      return res
    } catch (e) {
      showToast(e.message, 'error')
      return null
    }
  }, [mapGame, showToast])

  const handleIgnoreGame = useCallback(async (payload) => {
    try {
      const res = await ignoreGame(payload)
      showToast('Ignored from PlayStation sync.', 'info')
      return res
    } catch (e) {
      showToast(e.message, 'error')
      return null
    }
  }, [ignoreGame, showToast])

  const handleRemoveRule = useCallback(async (id, ruleType) => {
    try {
      const res = await removeRule(id, ruleType)
      showToast('Rule removed.', 'info')
      return res
    } catch (e) {
      showToast(e.message, 'error')
      return null
    }
  }, [removeRule, showToast])

  return (
    <>
      <Navbar
        saving={saving}
        rulesCount={rulesCount}
        onOpenRules={() => setRulesModalOpen(true)}
        onAddGame={() => setGameModal({ open: true, mode: 'add', editData: null, presetSection: null })}
        onSyncPsn={() => setPsnModalOpen(true)}
      />

      <main className="main-content">
        {loading && <Skeleton />}

        {error && !loading && (
          <div className="state-panel state-panel--error">
            <span className="state-panel-icon" aria-hidden="true">⚠️</span>
            <p className="state-panel-title">Couldn’t load your library</p>
            <p className="state-panel-text">{error}</p>
            <button className="btn btn-primary" onClick={loadGames}>Try again</button>
          </div>
        )}

        {!loading && !error && data && (
          <>
            <StatsPanel
              data={data}
              focusedSection={focusedSection}
              onToggleSection={handleToggleSectionFilter}
              onOpenRecap={() => setRecapModalOpen(true)}
            />
            {Object.entries(data)
              .filter(([key, section]) =>
                !key.startsWith('_') &&
                section &&
                Array.isArray(section.games) &&
                (!focusedSection || key === focusedSection)
              )
              .map(([key, section]) => (
                <GameSection
                  key={key}
                  sectionKey={key}
                  section={section}
                  dragItem={dragItem}
                  isDropSection={dropSection === key && dragItem?.fromSection !== key}
                  onCardDragStart={setDragItem}
                  onCardDragEnd={() => { setDragItem(null); setDropSection(null) }}
                  onSectionDragOver={(secKey) => setDropSection(secKey)}
                  onSectionDragLeave={(secKey) => setDropSection((prev) => (prev === secKey ? null : prev))}
                  onDelete={(sectionKey, idx) => handleDelete(sectionKey, idx)}
                  onDetail={(game, sectionKey, idx) =>
                    setDetailModal({ open: true, game, sectionKey, idx })}
                  onReorder={handleReorder}
                  onMoveGame={handleMoveGame}
                  onAddToSection={() =>
                    setGameModal({ open: true, mode: 'add', editData: null, presetSection: key })}
                />
              ))}
          </>
        )}
      </main>

      <GameModal
        isOpen={gameModal.open}
        mode={gameModal.mode}
        sections={data}
        editData={gameModal.editData}
        presetSection={gameModal.presetSection}
        onClose={() => setGameModal({ open: false, mode: 'add', editData: null, presetSection: null })}
        onSubmit={gameModal.mode === 'edit' ? handleEditSubmit : handleAddSubmit}
      />

      <DetailModal
        isOpen={detailModal.open}
        game={detailModal.game}
        sectionKey={detailModal.sectionKey}
        sectionLabel={detailModal.sectionKey ? data?.[detailModal.sectionKey]?.label : null}
        onClose={() => setDetailModal({ open: false, game: null, sectionKey: null, idx: null })}
        onEdit={() => {
          setDetailModal((prev) => ({ ...prev, open: false }))
          setGameModal({
            open: true,
            mode: 'edit',
            presetSection: null,
            editData: {
              sectionKey: detailModal.sectionKey,
              idx: detailModal.idx,
              game: detailModal.game,
            },
          })
        }}
        onDelete={() => handleDelete(detailModal.sectionKey, detailModal.idx)}
      />

      <PsnSyncModal
        isOpen={psnModalOpen}
        isStoreOpen={storeModalOpen}
        library={data}
        onClose={() => {
          setStoreModalOpen(false)
          setPsnModalOpen(false)
        }}
        onOpenStoreSearch={() => setStoreModalOpen(true)}
        onApplyPsn={handlePsnApply}
        onUpdateGame={handleUpdateFromStore}
        onSaveSplit={handleSaveSplit}
        onSaveMap={handleSaveMap}
        onIgnoreGame={handleIgnoreGame}
        onRemoveRule={handleRemoveRule}
      />

      <PsnStoreModal
        isOpen={storeModalOpen}
        library={data}
        fromSync={psnModalOpen}
        onClose={() => setStoreModalOpen(false)}
        onAddGame={handleAddFromStore}
        onUpdateGame={handleUpdateFromStore}
      />

      <RecapModal
        isOpen={recapModalOpen}
        library={data}
        onClose={() => setRecapModalOpen(false)}
        onOpenSync={() => setPsnModalOpen(true)}
        onSelectGame={(game, sectionKey, idx) => {
          setRecapModalOpen(false)
          setDetailModal({ open: true, game, sectionKey, idx })
        }}
      />

      <MappingsManagerModal
        isOpen={rulesModalOpen}
        library={data}
        rules={psnRules}
        onClose={() => setRulesModalOpen(false)}
        onRemoveRule={handleRemoveRule}
        onSaveSplit={handleSaveSplit}
        onSaveMap={handleSaveMap}
      />

      <Toast message={toast.msg} type={toast.type} visible={toast.visible} />
    </>
  )
}
