import { allowsHours } from '../constants.js'

const IGNORED_EDITION_PATTERN =
  "(?:definitive\\s+edition|director['’]?s?\\s+cut|remastered|remake|playstation\\s*[45]|ps[45])"

const PAREN_IGNORED_GROUP_RE = new RegExp(
  `(?:\\s*[:\\-–—]\\s*)?\\(\\s*(?:(?:playstation\\s*[45]|ps[45]|definitive\\s+edition|remastered|remake|director['’]?s?\\s+cut|version|edition)\\s*[,/&\\-–—]?\\s*)+\\)`,
  'gi'
)

const BRACKET_IGNORED_GROUP_RE = new RegExp(
  `(?:\\s*[:\\-–—]\\s*)?\\[\\s*(?:(?:playstation\\s*[45]|ps[45]|definitive\\s+edition|remastered|remake|director['’]?s?\\s+cut|version|edition)\\s*[,/&\\-–—]?\\s*)+\\]`,
  'gi'
)

const LEADING_IGNORED_TOKEN_RE = new RegExp(
  `^\\s*${IGNORED_EDITION_PATTERN}(?:\\s+(?:version|edition))?\\b\\s*[:\\-–—]?\\s*`,
  'i'
)

const INLINE_IGNORED_TOKEN_RE = new RegExp(
  `(?:\\s*[:\\-–—]\\s*|\\b)${IGNORED_EDITION_PATTERN}(?:\\s+(?:version|edition))?\\b(?:\\s*[:\\-–—]\\s*(?=$))?`,
  'gi'
)

/**
 * Strips trademark symbols (®, ™, ©) and ignored platform/edition markers
 * (Definitive Edition, Remake, Remastered, Director's Cut, PlayStation 4/5, PS4/PS5)
 * while keeping all remaining characters strictly case-sensitive and intact.
 */
export function exactMatchKey(title) {
  if (!title) return ''
  return title
    .replace(/[™®©]/g, '')
    .replace(PAREN_IGNORED_GROUP_RE, ' ')
    .replace(BRACKET_IGNORED_GROUP_RE, ' ')
    .replace(LEADING_IGNORED_TOKEN_RE, ' ')
    .replace(INLINE_IGNORED_TOKEN_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Normalizes title string for rule keys (_psn_rules) and store lookups.
 * Strips accents, trademarks, platform suffixes, and converts roman numerals in parts.
 */
export function normalizeTitle(title) {
  if (!title) return ''
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[™®©:]/g, '')
    .replace(/\b(ps4|ps5|playstation\s*5|playstation\s*4|edition|remastered|director'?s cut)\b/gi, '')
    .replace(/part\s+([0-9]+)/gi, (_, n) => `part ${n}`)
    .replace(/part\s+(i+)/gi, (_, r) => `part ${r.length}`)
    .replace(/[^a-z0-9]/g, '')
    .trim()
}

/**
 * Computes earliest firstPlayed and latest lastPlayed ISO strings across merged versions.
 */
function pickDateBounds(versions) {
  let minFirstMs = Infinity
  let minFirstIso = null
  let maxLastMs = -Infinity
  let maxLastIso = null

  for (const v of versions || []) {
    if (v.firstPlayed) {
      const ms = Date.parse(v.firstPlayed)
      if (!Number.isNaN(ms) && ms < minFirstMs) {
        minFirstMs = ms
        minFirstIso = new Date(ms).toISOString()
      }
    }
    if (v.lastPlayed) {
      const ms = Date.parse(v.lastPlayed)
      if (!Number.isNaN(ms) && ms > maxLastMs) {
        maxLastMs = ms
        maxLastIso = new Date(ms).toISOString()
      }
    }
  }

  return {
    firstPlayedAt: minFirstIso,
    lastPlayedAt: maxLastIso,
  }
}

/**
 * Looks up a library game by its MongoDB _id.
 */
export function findGameById(library, gameId) {
  if (!library || !gameId) return null
  for (const [sectionKey, section] of Object.entries(library)) {
    if (sectionKey.startsWith('_') || !section?.games) continue
    const games = section.games || []
    for (let idx = 0; idx < games.length; idx++) {
      if (games[idx]._id === gameId) {
        return { sectionKey, idx, game: games[idx] }
      }
    }
  }
  return null
}

/**
 * Searches the user's library for an existing game matching the PSN title
 * character-for-character (case-sensitive), ignoring only ™/®/© and edition/platform
 * suffixes (Definitive Edition, Remake, Remastered, Director's Cut, PlayStation 4/5, PS4/PS5).
 */
export function findMatchingGame(library, psnTitle) {
  if (!library || typeof library !== 'object' || !psnTitle) return null
  const rawPSN = psnTitle.trim()
  const keyPSN = exactMatchKey(psnTitle)
  if (!rawPSN && !keyPSN) return null

  let fallbackMatch = null
  for (const [sectionKey, section] of Object.entries(library)) {
    if (sectionKey.startsWith('_') || !section?.games) continue
    const games = section.games || []
    for (let idx = 0; idx < games.length; idx++) {
      const game = games[idx]
      const rawLib = (game?.name || '').trim()
      if (rawLib === rawPSN) {
        return { sectionKey, idx, game }
      }
      if (!fallbackMatch && keyPSN && exactMatchKey(rawLib) === keyPSN) {
        fallbackMatch = { sectionKey, idx, game }
      }
    }
  }
  return fallbackMatch
}

/**
 * Compares incoming PSN games against the MongoDB-backed library to generate a staging diff.
 * Respects schema rules from `_psn_rules`:
 *   - `ignoreFromPsnSync` (ignored titles & library games)
 *   - `parent` divisions (split collections)
 *   - `mappedTo` (PSN titles or games mapped to another existing game)
 */
export function generatePsnDiff(library, psnGames) {
  const changes = []
  let upToDateCount = 0
  let ignoredCount = 0

  if (!library || typeof library !== 'object') {
    return { changes, upToDateCount, ignoredCount }
  }

  const rules = library._psn_rules || { ignored: [], splits: [], mappings: [] }
  const ignoredNorms = new Set((rules.ignored || []).map((r) => r.psnTitleNorm || normalizeTitle(r.psnTitle || r.name)))
  const splitByNorm = new Map((rules.splits || []).map((s) => [s.psnTitleNorm || normalizeTitle(s.originalTitle), s]))
  const mapByNorm = new Map((rules.mappings || []).map((m) => [m.psnTitleNorm || normalizeTitle(m.sourceName), m]))

  const availableSections = Object.keys(library).filter((k) => !k.startsWith('_'))
  if (availableSections.length === 0) {
    return { changes, upToDateCount, ignoredCount }
  }

  const defaultPlayedSection = availableSections.includes('played') ? 'played' : availableSections[0]
  const grouped = new Map()

  for (const psnGame of psnGames || []) {
    const normPSN = normalizeTitle(psnGame.name)

    // 1. Check IGNORE rules (hidden PSN titles or library games with ignoreFromPsnSync)
    if (ignoredNorms.has(normPSN)) {
      ignoredCount++
      continue
    }

    // 2. Check SPLIT collection rule (parent -> children)
    const splitRule = splitByNorm.get(normPSN)
    if (splitRule && Array.isArray(splitRule.games)) {
      for (const sub of splitRule.games) {
        const subMatch = (sub.gameId && findGameById(library, sub.gameId)) || findMatchingGame(library, sub.name)
        if (subMatch?.game?.ignoreFromPsnSync) {
          ignoredCount++
          continue
        }

        const targetHours = sub.hours != null ? Number(sub.hours) : 0
        const key = subMatch ? `match:${subMatch.sectionKey}:${subMatch.idx}` : `split-new:${sub.name.trim()}`

        if (!grouped.has(key)) {
          grouped.set(key, {
            key,
            isSplit: true,
            fromBundle: splitRule.originalTitle || psnGame.name,
            match: subMatch,
            name: sub.name,
            cover: sub.cover || psnGame.cover || '',
            targetSection: sub.sectionKey || subMatch?.sectionKey || defaultPlayedSection,
            hoursList: [targetHours],
            versions: [{ name: sub.name, hours: targetHours, firstPlayed: psnGame.firstPlayedDateTime, lastPlayed: psnGame.lastPlayedDateTime }],
            originalPsnGame: psnGame,
          })
        }
      }
      continue
    }

    // 3. Check explicit MAPPED_TO rule, then normal library match (following game.mappedTo if set)
    let match = null
    let mappedFrom = null

    const mappedRule = mapByNorm.get(normPSN)
    if (mappedRule?.targetGameId) {
      match = findGameById(library, mappedRule.targetGameId)
      if (match) mappedFrom = psnGame.name
    }

    if (!match) {
      const directMatch = findMatchingGame(library, psnGame.name)
      if (directMatch?.game?.mappedTo?._id) {
        const redirected = findGameById(library, directMatch.game.mappedTo._id)
        if (redirected) {
          match = redirected
          mappedFrom = directMatch.game.name
        } else {
          match = directMatch
        }
      } else {
        match = directMatch
      }
    }

    if (match?.game?.ignoreFromPsnSync) {
      ignoredCount++
      continue
    }

    const key = match
      ? `match:${match.sectionKey}:${match.idx}`
      : `new:${exactMatchKey(psnGame.name) || psnGame.name.trim()}`

    const hours = psnGame.hoursPlayed || 0

    if (!grouped.has(key)) {
      grouped.set(key, {
        key,
        match,
        mappedFrom,
        name: match ? match.game.name : psnGame.name,
        cover: match?.game.cover || psnGame.cover || '',
        targetSection: defaultPlayedSection,
        hoursList: [hours],
        versions: [
          {
            name: psnGame.name,
            category: psnGame.category,
            hours,
            titleId: psnGame.titleId,
            firstPlayed: psnGame.firstPlayedDateTime,
            lastPlayed: psnGame.lastPlayedDateTime,
          },
        ],
        originalPsnGame: psnGame,
      })
    } else {
      const existing = grouped.get(key)
      existing.hoursList.push(hours)
      existing.versions.push({
        name: psnGame.name,
        category: psnGame.category,
        hours,
        titleId: psnGame.titleId,
        firstPlayed: psnGame.firstPlayedDateTime,
        lastPlayed: psnGame.lastPlayedDateTime,
      })
      if (!existing.cover && psnGame.cover) {
        existing.cover = psnGame.cover
      }
      if (!existing.mappedFrom && mappedFrom) {
        existing.mappedFrom = mappedFrom
      }
    }
  }

  for (const item of grouped.values()) {
    const maxHours = Math.max(...item.hoursList)
    const sumHours = Math.round(item.hoursList.reduce((a, b) => a + b, 0) * 10) / 10
    const hasMultipleVersions = item.versions.length > 1
    const { firstPlayedAt, lastPlayedAt } = pickDateBounds(item.versions)

    if (item.match) {
      const targetSection = item.isSplit ? (item.targetSection || item.match.sectionKey) : item.match.sectionKey
      const trackHours = allowsHours(targetSection)
      const currentHours = trackHours ? (item.match.game.hoursPlayed || 0) : null
      const psnHours = trackHours ? maxHours : null
      const hoursDiff = trackHours ? Math.round((psnHours - currentHours) * 10) / 10 : 0

      const hoursChanged = !trackHours
        ? false
        : item.isSplit
        ? Math.abs(hoursDiff) >= 0.05
        : (psnHours > currentHours && hoursDiff >= 0.1)

      const sectionChanged = item.isSplit && item.targetSection && item.targetSection !== item.match.sectionKey
      const coverMissing = !item.match.game.cover && !!item.cover

      const savedLastMs = item.match.game.lastPlayedAt ? Date.parse(item.match.game.lastPlayedAt) : 0
      const psnLastMs = lastPlayedAt ? Date.parse(lastPlayedAt) : 0
      const savedFirstMs = item.match.game.firstPlayedAt ? Date.parse(item.match.game.firstPlayedAt) : 0
      const psnFirstMs = firstPlayedAt ? Date.parse(firstPlayedAt) : 0

      const lastDateChanged = Boolean(psnLastMs && (!savedLastMs || psnLastMs > savedLastMs + 1000))
      const firstDateChanged = Boolean(psnFirstMs && (!savedFirstMs || psnFirstMs < savedFirstMs - 1000))
      const dateChanged = lastDateChanged || firstDateChanged

      if (hoursChanged || sectionChanged || coverMissing || dateChanged) {
        changes.push({
          id: `update-${item.match.sectionKey}-${item.match.game._id || item.match.game.name}`,
          type: 'UPDATE_HOURS',
          gameId: item.match.game._id,
          sectionKey: item.match.sectionKey,
          targetSection,
          trackHours,
          idx: item.match.idx,
          gameName: item.match.game.name,
          cover: item.match.game.cover || item.cover,
          currentHours,
          newHours: psnHours,
          diffHours: hoursDiff,
          hoursChanged,
          dateChanged,
          firstPlayedAt,
          lastPlayedAt,
          sumHours: trackHours && sumHours > psnHours ? sumHours : null,
          versions: item.versions,
          hasMultipleVersions,
          fromBundle: item.fromBundle || null,
          mappedFrom: item.mappedFrom || null,
          isSplit: item.isSplit || false,
          updateCover: coverMissing ? item.cover : null,
          selected: true,
          originalPsnGame: item.originalPsnGame,
        })
      } else {
        upToDateCount++
        changes.push({
          id: `uptodate-${item.match.sectionKey}-${item.match.game._id || item.match.game.name}`,
          type: 'UP_TO_DATE',
          gameId: item.match.game._id,
          sectionKey: item.match.sectionKey,
          sectionLabel: library[item.match.sectionKey]?.label || item.match.sectionKey,
          sectionIcon: library[item.match.sectionKey]?.icon || '🎮',
          trackHours,
          idx: item.match.idx,
          gameName: item.match.game.name,
          cover: item.match.game.cover || item.cover,
          currentHours,
          newHours: currentHours,
          hoursPlayed: currentHours,
          firstPlayedAt: item.match.game.firstPlayedAt || firstPlayedAt,
          lastPlayedAt: item.match.game.lastPlayedAt || lastPlayedAt,
          versions: item.versions,
          hasMultipleVersions,
          fromBundle: item.fromBundle || null,
          mappedFrom: item.mappedFrom || null,
          isSplit: item.isSplit || false,
          selected: false,
          originalPsnGame: item.originalPsnGame,
        })
      }
    } else {
      changes.push({
        id: item.isSplit
          ? `add-split-${item.name.trim()}`
          : `add-${item.originalPsnGame?.titleId || ''}-${item.name.trim()}`,
        type: 'ADD_GAME',
        name: item.name,
        cover: item.cover || '',
        hoursPlayed: maxHours,
        firstPlayedAt,
        lastPlayedAt,
        sumHours: sumHours > maxHours ? sumHours : null,
        targetSection: item.targetSection || defaultPlayedSection,
        versions: item.versions,
        hasMultipleVersions,
        fromBundle: item.fromBundle || null,
        isSplit: item.isSplit || false,
        selected: true,
        originalPsnGame: item.originalPsnGame,
      })
    }
  }

  return { changes, upToDateCount, ignoredCount }
}
