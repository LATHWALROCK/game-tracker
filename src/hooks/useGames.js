import { useState, useCallback, useEffect, useRef } from 'react'
import { allowsHours } from '../constants'

async function safeJson(res) {
  try { return await res.json() } catch { return { error: `HTTP ${res.status}` } }
}

export function useGames() {
  const [data, setData]       = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState(null)
  const [saving, setSaving]   = useState(false)

  const dataRef    = useRef(null)
  const chainRef   = useRef(Promise.resolve())
  const timerRef   = useRef(null)

  const apply = useCallback((next) => {
    dataRef.current = next
    setData(next)
  }, [])

  const loadGames = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/library')
      if (!res.ok) {
        const err = await safeJson(res)
        throw new Error(err.error || `Error ${res.status}`)
      }
      apply(await res.json())
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [apply])

  const enqueue = useCallback((fn) => {
    const run = chainRef.current.then(fn, fn)
    chainRef.current = run.catch(() => {})
    return run
  }, [])

  const runMutation = useCallback((requestFn) => enqueue(async () => {
    setSaving(true)
    try {
      const res = await requestFn()
      const payload = await safeJson(res)
      if (!res.ok) {
        throw new Error(payload.error || `Save failed: ${res.status}`)
      }
      if (payload.library) {
        apply(payload.library)
      }
      return payload
    } finally {
      setSaving(false)
    }
  }), [enqueue, apply])

  const createGame = useCallback((formData) => {
    return runMutation(() => fetch('/api/games', { method: 'POST', body: formData }))
  }, [runMutation])

  const updateGame = useCallback((id, formData) => {
    return runMutation(() => fetch(`/api/games/${id}`, { method: 'PUT', body: formData }))
  }, [runMutation])

  const deleteGame = useCallback((id) => {
    return runMutation(() => fetch(`/api/games/${id}`, { method: 'DELETE' }))
  }, [runMutation])

  const reorderGames = useCallback((sectionKey, newGames) => {
    const prev = dataRef.current
    if (!prev) return Promise.resolve()
    const optimistic = {
      ...prev,
      [sectionKey]: { ...prev[sectionKey], games: newGames },
    }
    apply(optimistic)
    clearTimeout(timerRef.current)

    const orderedIds = newGames.map((g) => g._id).filter(Boolean)
    return new Promise((resolve, reject) => {
      timerRef.current = setTimeout(() => {
        runMutation(() =>
          fetch('/api/games/reorder', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sectionKey, orderedIds }),
          })
        ).then(resolve, async (err) => {
          await loadGames()
          reject(err)
        })
      }, 600)
    })
  }, [apply, runMutation, loadGames])

  const moveGame = useCallback(async (gameId, fromSection, toSection, targetIndex = null) => {
    const prev = dataRef.current
    if (!prev || !gameId || !fromSection || !toSection || fromSection === toSection) {
      return Promise.resolve()
    }
    const sourceGames = prev[fromSection]?.games || []
    const destGames = prev[toSection]?.games || []
    const moving = sourceGames.find((g) => g._id === gameId)
    if (!moving) return Promise.resolve()

    const movedCopy = allowsHours(toSection)
      ? { ...moving, section: toSection }
      : { ...moving, section: toSection, hoursPlayed: undefined }

    const nextSource = sourceGames.filter((g) => g._id !== gameId)
    const nextDest = [...destGames]
    const insertAt = targetIndex != null && targetIndex >= 0 && targetIndex <= nextDest.length
      ? targetIndex
      : nextDest.length
    nextDest.splice(insertAt, 0, movedCopy)

    apply({
      ...prev,
      [fromSection]: { ...prev[fromSection], games: nextSource },
      [toSection]: { ...prev[toSection], games: nextDest },
    })

    const orderedIds = nextDest.map((g) => g._id).filter(Boolean)
    try {
      return await runMutation(() =>
        fetch('/api/games/move', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ gameId, toSection, orderedIds }),
        })
      )
    } catch (err) {
      await loadGames()
      throw err
    }
  }, [apply, runMutation, loadGames])

  const mapGame = useCallback((payload) => {
    return runMutation(() =>
      fetch('/api/games/map', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    )
  }, [runMutation])

  const splitGame = useCallback((payload) => {
    return runMutation(() =>
      fetch('/api/games/split', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    )
  }, [runMutation])

  const ignoreGame = useCallback((payload) => {
    return runMutation(() =>
      fetch('/api/games/ignore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    )
  }, [runMutation])

  const removeRule = useCallback((id, ruleType) => {
    const qs = ruleType ? `?ruleType=${encodeURIComponent(ruleType)}` : ''
    return runMutation(() => fetch(`/api/games/rules/${id}${qs}`, { method: 'DELETE' }))
  }, [runMutation])

  const applyPsnSync = useCallback((changes) => {
    return runMutation(() =>
      fetch('/api/psn/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ changes }),
      })
    )
  }, [runMutation])

  useEffect(() => () => clearTimeout(timerRef.current), [])

  return {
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
  }
}
