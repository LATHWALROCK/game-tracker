import {
  exchangeNpssoForAccessCode,
  exchangeAccessCodeForAuthTokens,
  exchangeRefreshTokenForAuthTokens,
  getUserPlayedGames,
  getUserTrophyProfileSummary,
} from 'psn-api'
import PsnSession from '../models/PsnSession.js'
import { normalizeTitle } from '../utils/titleNorm.js'

const PSN_CACHE_TTL_MS = 5 * 60 * 1000
let psnTitlesCache = { games: null, fetchedAt: 0 }

function setPsnCache(games) {
  psnTitlesCache = { games: Array.isArray(games) ? games : null, fetchedAt: Date.now() }
}

function clearPsnCache() {
  psnTitlesCache = { games: null, fetchedAt: 0 }
}

async function loadSession() {
  try {
    const doc = await PsnSession.findOne({ key: 'default' }).lean()
    if (doc && doc.refreshToken) return doc
  } catch (e) {
    console.error('[PSN Session Load Error]', e.message)
  }
  return null
}

async function saveSession(data) {
  try {
    await PsnSession.findOneAndUpdate(
      { key: 'default' },
      { ...data, key: 'default' },
      { upsert: true, new: true }
    )
  } catch (e) {
    console.error('[PSN Session Save Error]', e.message)
  }
}

async function clearSession() {
  try {
    await PsnSession.deleteOne({ key: 'default' })
  } catch (e) {
    console.error('[PSN Session Clear Error]', e.message)
  }
}

function parsePlayDuration(duration) {
  if (!duration) return 0
  const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/)
  if (!match) return 0
  const hours = parseInt(match[1] || '0', 10)
  const minutes = parseInt(match[2] || '0', 10)
  return Math.round((hours + minutes / 60) * 10) / 10
}

async function getAuthorization(npssoInput) {
  let session = await loadSession()

  // 1. Try to refresh existing rolling token in MongoDB
  if (session?.refreshToken) {
    try {
      const auth = await exchangeRefreshTokenForAuthTokens(session.refreshToken)
      const updated = {
        onlineId: session.onlineId,
        accessToken: auth.accessToken,
        refreshToken: auth.refreshToken,
        expiresAt: Date.now() + auth.expiresIn * 1000,
        savedAt: session.savedAt,
        lastRefreshedAt: new Date().toISOString(),
      }
      await saveSession(updated)
      return { authorization: { accessToken: auth.accessToken }, session: updated }
    } catch (refreshErr) {
      console.warn('[PSN] Refresh token renewal failed:', refreshErr.message)
    }
  }

  // 2. Otherwise authenticate via NPSSO token
  const npsso = npssoInput || process.env.PSN_NPSSO
  if (!npsso) return null

  const accessCode = await exchangeNpssoForAccessCode(npsso)
  const auth = await exchangeAccessCodeForAuthTokens(accessCode)

  let onlineId = 'PlayStation Gamer'
  try {
    const trophySummary = await getUserTrophyProfileSummary({ accessToken: auth.accessToken }, 'me')
    if (trophySummary?.onlineId) onlineId = trophySummary.onlineId
  } catch (e) {
    if (auth.idToken) {
      try {
        const payload = JSON.parse(Buffer.from(auth.idToken.split('.')[1], 'base64').toString())
        if (payload?.online_id) onlineId = payload.online_id
      } catch (_) {}
    }
  }

  const created = {
    onlineId,
    accessToken: auth.accessToken,
    refreshToken: auth.refreshToken,
    expiresAt: Date.now() + auth.expiresIn * 1000,
    savedAt: new Date().toISOString(),
  }
  await saveSession(created)

  return { authorization: { accessToken: auth.accessToken }, session: created }
}

export async function getPsnSessionStatus(req, res) {
  let session = await loadSession()
  if (!session && process.env.PSN_NPSSO) {
    try {
      const authResult = await getAuthorization()
      session = authResult?.session
    } catch (_) {}
  }

  if (session?.refreshToken) {
    return res.status(200).json({
      loggedIn: true,
      onlineId: session.onlineId || 'PlayStation Gamer',
      savedAt: session.savedAt,
    })
  }
  return res.status(200).json({ loggedIn: false })
}

export async function fetchAllPsnTitles({ npsso, limit = 1000 } = {}) {
  const authResult = await getAuthorization(npsso)
  if (!authResult) return null

  const { authorization, session } = authResult
  const targetLimit = Number(limit) || 800
  const pageSize = 100
  const allTitles = []
  let offset = 0
  let totalAvailable = null

  while (allTitles.length < targetLimit) {
    const fetchLimit = Math.min(pageSize, targetLimit - allTitles.length)
    const response = await getUserPlayedGames(authorization, 'me', {
      limit: fetchLimit,
      offset,
      categories: 'ps4_game,ps5_native_game,pspc_game,unknown',
    })

    const pageTitles = response?.titles || []
    if (pageTitles.length === 0) break

    allTitles.push(...pageTitles)

    if (typeof response.totalItemCount === 'number') {
      totalAvailable = response.totalItemCount
    }

    if (response.nextOffset != null && response.nextOffset > offset) {
      offset = response.nextOffset
    } else {
      offset += pageTitles.length
    }

    if (
      (totalAvailable != null && allTitles.length >= totalAvailable) ||
      pageTitles.length < fetchLimit
    ) {
      break
    }
  }

  const games = allTitles.map((t) => ({
    titleId: t.titleId,
    name: t.name,
    cover: t.imageUrl || '',
    hoursPlayed: parsePlayDuration(t.playDuration),
    category: t.category,
    playCount: t.playCount,
    firstPlayedDateTime: t.firstPlayedDateTime,
    lastPlayedDateTime: t.lastPlayedDateTime,
  }))

  setPsnCache(games)

  return { games, session }
}

const PS_STORE_GRAPHQL_URL = 'https://web.np.playstation.com/api/graphql/v1/op'
const PS_STORE_SEARCH_HASH = '4df6284f982e57bec70f23c77e2c219dc792eb19af7fb3d3a81767aa3f1958aa'

const COVER_ROLE_PRIORITY = [
  'MASTER',
  'GAMEHUB_COVER_ART',
  'EDITION_KEY_ART',
  'FOUR_BY_THREE_BANNER',
  'PORTRAIT_BANNER',
]

function pickStoreCover(item) {
  const mediaList = [
    ...(Array.isArray(item?.media) ? item.media : []),
    ...(Array.isArray(item?.personalizedMeta?.media) ? item.personalizedMeta.media : []),
  ].filter((m) => m?.type === 'IMAGE' && m?.url)

  for (const role of COVER_ROLE_PRIORITY) {
    const found = mediaList.find((m) => m.role === role)
    if (found?.url) return found.url
  }
  return mediaList[0]?.url || ''
}

function cleanStoreTitle(rawName = '') {
  return String(rawName)
    .replace(/[™®]/g, '')
    .replace(/\s*\((?:PS4|PS5)(?:\s*(?:&|and|\/|,)\s*(?:PS4|PS5))*\)\s*$/i, '')
    .replace(/\s+(?:for\s+)?(?:PS4|PS5)(?:\s*(?:&|and|\/|,)\s*(?:PS4|PS5))*\s*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function classificationRank(item) {
  const cls = (item.classification || '').toLowerCase()
  if (cls === 'full game' || item.type === 'Concept') return 0
  if (cls === 'game bundle' || cls === 'premium edition') return 1
  if (cls === 'map' || cls === 'expansion' || cls === 'add-on' || cls === 'episode') return 2
  return 3
}

async function getCachedPsnPlayed() {
  if (psnTitlesCache.games && Date.now() - psnTitlesCache.fetchedAt < PSN_CACHE_TTL_MS) {
    return psnTitlesCache.games
  }
  try {
    const session = await loadSession()
    if (!session?.refreshToken && !process.env.PSN_NPSSO) return []
    const res = await fetchAllPsnTitles({ limit: 800 })
    return res?.games || []
  } catch (_) {
    return []
  }
}

function buildPsnLookup(psnGames) {
  const byTitleId = new Map()
  const byNorm = new Map()

  const mergeEntry = (map, key, g) => {
    if (!key) return
    const hours = Number(g.hoursPlayed) || 0
    const firstMs = g.firstPlayedDateTime ? Date.parse(g.firstPlayedDateTime) : NaN
    const lastMs = g.lastPlayedDateTime ? Date.parse(g.lastPlayedDateTime) : NaN
    const prev = map.get(key)
    if (!prev) {
      map.set(key, {
        hoursPlayed: hours,
        firstPlayedAt: Number.isNaN(firstMs) ? null : new Date(firstMs).toISOString(),
        lastPlayedAt: Number.isNaN(lastMs) ? null : new Date(lastMs).toISOString(),
      })
      return
    }
    if (hours > prev.hoursPlayed) prev.hoursPlayed = hours
    if (!Number.isNaN(firstMs) && (!prev.firstPlayedAt || firstMs < Date.parse(prev.firstPlayedAt))) {
      prev.firstPlayedAt = new Date(firstMs).toISOString()
    }
    if (!Number.isNaN(lastMs) && (!prev.lastPlayedAt || lastMs > Date.parse(prev.lastPlayedAt))) {
      prev.lastPlayedAt = new Date(lastMs).toISOString()
    }
  }

  for (const g of psnGames || []) {
    if (g.titleId) mergeEntry(byTitleId, g.titleId, g)
    const norm = normalizeTitle(g.name)
    if (norm) mergeEntry(byNorm, norm, g)
  }

  return { byTitleId, byNorm }
}

const MAX_STORE_RESULTS = 50

export async function searchPsnStore(req, res) {
  const query = String(req.query.q || '').trim()
  const hasExplicitPaging = req.query.page != null || req.query.offset != null
  const requestedLimit = Number(req.query.limit) || (hasExplicitPaging ? 10 : MAX_STORE_RESULTS)
  const pageSize = Math.min(Math.max(requestedLimit, 1), MAX_STORE_RESULTS)
  const page = Math.max(Number(req.query.page) || 1, 1)
  const offset =
    req.query.offset != null
      ? Math.max(Number(req.query.offset) || 0, 0)
      : hasExplicitPaging
      ? (page - 1) * pageSize
      : 0
  const nextCursor = String(req.query.cursor || '')

  if (!query) {
    return res.status(200).json({
      results: [],
      pagination: {
        page: 1,
        limit: pageSize,
        offset: 0,
        totalCount: 0,
        totalPages: 0,
        hasPrev: false,
        hasNext: false,
      },
    })
  }

  const countryCode = String(req.query.country || 'US').toUpperCase()
  const languageCode = String(req.query.language || 'en').toLowerCase()

  try {
    const url = new URL(PS_STORE_GRAPHQL_URL)
    url.searchParams.set('operationName', 'getSearchResults')
    url.searchParams.set(
      'variables',
      JSON.stringify({
        countryCode,
        languageCode,
        nextCursor,
        pageOffset: 0,
        pageSize: MAX_STORE_RESULTS,
        searchTerm: query,
      })
    )
    url.searchParams.set(
      'extensions',
      JSON.stringify({
        persistedQuery: {
          version: 1,
          sha256Hash: PS_STORE_SEARCH_HASH,
        },
      })
    )

    const [upstream, psnPlayed] = await Promise.all([
      fetch(url.toString(), {
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          'x-psn-store-locale-override': `${languageCode}-${countryCode}`,
        },
      }),
      getCachedPsnPlayed(),
    ])

    const payload = await upstream.json().catch(() => null)
    if (!upstream.ok || payload?.errors?.length) {
      const msg =
        payload?.errors?.[0]?.message ||
        payload?.message ||
        `PlayStation Store returned HTTP ${upstream.status}`
      return res.status(502).json({ error: msg })
    }

    const { byTitleId, byNorm } = buildPsnLookup(psnPlayed)
    const universalSearch = payload?.data?.universalSearch || {}
    const rawResults = universalSearch.results || []

    const normalized = rawResults
      .filter((item) => item && item.name)
      .map((item) => {
        const cleanName = cleanStoreTitle(item.name) || item.name
        const psnMatch =
          (item.npTitleId && byTitleId.get(item.npTitleId)) ||
          byNorm.get(normalizeTitle(cleanName)) ||
          byNorm.get(normalizeTitle(item.name)) ||
          null

        return {
          id: item.id,
          type: item.__typename || 'Product',
          name: cleanName,
          rawName: item.name,
          cover: pickStoreCover(item),
          platforms: Array.isArray(item.platforms) ? item.platforms : [],
          classification:
            item.localizedStoreDisplayClassification ||
            item.storeDisplayClassification ||
            (item.__typename === 'Concept' ? 'Game' : ''),
          npTitleId: item.npTitleId || null,
          psnMatch,
        }
      })

    normalized.sort((a, b) => classificationRank(a) - classificationRank(b))

    const topResults = normalized.slice(0, MAX_STORE_RESULTS)
    const totalCount = topResults.length
    const pagedResults = hasExplicitPaging
      ? topResults.slice(offset, offset + pageSize)
      : topResults
    const totalPages = totalCount > 0 ? Math.ceil(totalCount / pageSize) : 0
    const currentPage = Math.floor(offset / pageSize) + 1

    return res.status(200).json({
      results: pagedResults,
      pagination: {
        page: currentPage,
        limit: pageSize,
        offset,
        totalCount,
        totalPages,
        hasPrev: offset > 0,
        hasNext: offset + pagedResults.length < totalCount,
      },
    })
  } catch (err) {
    console.error('[PSN Store Search Error]', err)
    return res.status(502).json({ error: err.message || 'Failed to search PlayStation Store' })
  }
}

export async function handlePsnAction(req, res) {
  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}
  const action = body.action || 'sync'

  if (action === 'logout') {
    clearPsnCache()
    await clearSession()
    return res.status(200).json({ loggedIn: false, message: 'Logged out successfully' })
  }

  if (action === 'status') {
    const session = await loadSession()
    return res.status(200).json({
      loggedIn: !!session?.refreshToken,
      onlineId: session?.onlineId || null,
    })
  }

  if (action === 'login') {
    const npsso = body.npsso?.trim()
    if (!npsso) {
      return res.status(400).json({ error: 'Please enter your NPSSO token to sign in.' })
    }

    try {
      const result = await getAuthorization(npsso)
      if (!result?.session) {
        return res.status(401).json({ error: 'Failed to sign in. Please verify your NPSSO token.' })
      }

      return res.status(200).json({
        loggedIn: true,
        onlineId: result.session.onlineId,
        message: 'Signed in successfully! Session will stay active.',
      })
    } catch (err) {
      console.error('[PSN Login Error]', err)
      return res.status(401).json({
        error: 'Invalid or expired token. Sign in to playstation.com and grab your token from ca.account.sony.com/api/v1/ssocookie.',
      })
    }
  }

  // Action: SYNC (Default)
  try {
    const result = await fetchAllPsnTitles({
      npsso: body.npsso?.trim(),
      limit: body.limit,
    })

    if (!result) {
      return res.status(401).json({
        loggedIn: false,
        error: 'Not signed in. Please sign in to PlayStation Network first.',
        helpUrl: 'https://ca.account.sony.com/api/v1/ssocookie',
      })
    }

    const { games, session } = result
    return res.status(200).json({
      games,
      total: games.length,
      onlineId: session?.onlineId || 'PlayStation Gamer',
    })
  } catch (err) {
    console.error('[PSN Sync Error]', err)
    const message = err.message || 'Failed to sync PlayStation games'
    const isAuth =
      message.toLowerCase().includes('npsso') ||
      message.toLowerCase().includes('token') ||
      message.toLowerCase().includes('unauthorized') ||
      message.toLowerCase().includes('401')

    if (isAuth) {
      await clearSession()
    }

    return res.status(isAuth ? 401 : 500).json({
      loggedIn: !isAuth,
      error: isAuth
        ? 'Your PlayStation session expired. Please sign in again with a fresh token.'
        : message,
    })
  }
}
