import mongoose from 'mongoose'
import Game from '../models/Game.js'
import Section from '../models/Section.js'
import { uploadImageToCloudinary, deleteImageFromCloudinary } from '../utils/imageUploader.js'
import { isCloudinaryConfigured } from '../config/cloudinary.js'
import { normalizeTitle } from '../utils/titleNorm.js'

const DEFAULT_SECTIONS = [
  { key: 'played', label: 'Played', icon: '✅', order: 0 },
  { key: 'wishlist', label: 'Wishlist', icon: '⭐', order: 1 },
  { key: 'bought', label: 'Bought', icon: '🛒', order: 2 },
  { key: 'multiplayer', label: 'Multiplayer', icon: '🌐', order: 3 },
]

export const allowsHours = (sectionKey) => sectionKey !== 'multiplayer'

function parseBool(val) {
  if (typeof val === 'boolean') return val
  if (typeof val === 'string') return val.toLowerCase() === 'true'
  return false
}

function parseHours(val, sectionKey) {
  if (!allowsHours(sectionKey)) return undefined
  if (val === undefined || val === null || val === '') return undefined
  const num = Number(val)
  return Number.isFinite(num) && num >= 0 ? num : undefined
}

function toValidDate(val) {
  if (!val) return null
  const d = val instanceof Date ? val : new Date(val)
  return Number.isNaN(d.getTime()) ? null : d
}

function mergePlayDates(game, firstPlayedAt, lastPlayedAt) {
  const first = toValidDate(firstPlayedAt)
  const last = toValidDate(lastPlayedAt)
  if (first && (!game.firstPlayedAt || first.getTime() < game.firstPlayedAt.getTime())) {
    game.firstPlayedAt = first
  }
  if (last && (!game.lastPlayedAt || last.getTime() > game.lastPlayedAt.getTime())) {
    game.lastPlayedAt = last
  }
}

async function resolveCloudinaryCover(coverUrl, existingImageUrl = '', existingPublicId = '') {
  if (existingImageUrl) {
    return { imageUrl: existingImageUrl, imagePublicId: existingPublicId }
  }
  if (!coverUrl) return null
  if (coverUrl.includes('res.cloudinary.com')) {
    return { imageUrl: coverUrl, imagePublicId: existingPublicId }
  }
  if (!isCloudinaryConfigured()) return null
  try {
    const uploaded = await uploadImageToCloudinary(coverUrl, 'games')
    return { imageUrl: uploaded.secure_url, imagePublicId: uploaded.public_id }
  } catch (err) {
    console.warn('[Cover Upload Warning]', err.message)
    return null
  }
}

function formatVisibleGame(g) {
  return {
    _id: String(g._id),
    name: g.name,
    section: g.section,
    cover: g.imageUrl || '',
    imageUrl: g.imageUrl || '',
    hoursPlayed: allowsHours(g.section) ? g.hoursPlayed : undefined,
    ignoreFromPsnSync: Boolean(g.ignoreFromPsnSync),
    parent: g.parent
      ? {
          _id: String(g.parent._id),
          name: g.parent.name,
          psnTitle: g.parent.psnTitle || g.parent.name,
        }
      : null,
    splitHours: g.splitHours ?? null,
    mappedTo: g.mappedTo
      ? {
          _id: String(g.mappedTo._id),
          name: g.mappedTo.name,
          section: g.mappedTo.section,
          cover: g.mappedTo.imageUrl || '',
        }
      : null,
    addedAt: g.addedAt,
    firstPlayedAt: g.firstPlayedAt ? new Date(g.firstPlayedAt).toISOString() : null,
    lastPlayedAt: g.lastPlayedAt ? new Date(g.lastPlayedAt).toISOString() : null,
    order: g.order,
  }
}

export async function buildLibraryPayload() {
  const sectionCount = await Section.countDocuments()
  if (sectionCount === 0) {
    await Section.insertMany(DEFAULT_SECTIONS)
  }

  const sections = await Section.find().sort({ order: 1, createdAt: 1 }).lean()
  const allGames = await Game.find()
    .populate('parent', 'name psnTitle hoursPlayed')
    .populate('mappedTo', 'name section imageUrl')
    .sort({ order: 1, addedAt: 1, createdAt: 1 })
    .lean()

  const library = {}
  for (const sec of sections) {
    library[sec.key] = {
      label: sec.label,
      icon: sec.icon,
      games: [],
    }
  }

  const visibleGames = allGames.filter((g) => !g.hiddenFromLibrary)
  for (const g of visibleGames) {
    if (!library[g.section]) {
      library[g.section] = { label: g.section, icon: '🎮', games: [] }
    }
    library[g.section].games.push(formatVisibleGame(g))
  }

  // Derive PSN Sync rules directly from MongoDB Game schema fields
  const ignored = allGames
    .filter((g) => g.ignoreFromPsnSync)
    .map((g) => ({
      _id: String(g._id),
      name: g.name,
      psnTitle: g.psnTitle || g.name,
      psnTitleNorm: g.psnTitleNorm || normalizeTitle(g.psnTitle || g.name),
      cover: g.imageUrl || '',
      hoursPlayed: allowsHours(g.section) ? g.hoursPlayed : undefined,
      hiddenFromLibrary: Boolean(g.hiddenFromLibrary),
      section: g.section,
      updatedAt: g.updatedAt,
    }))

  const parentDocs = allGames.filter((g) => g.isDividedParent)
  const splits = parentDocs.map((p) => {
    const children = allGames.filter(
      (c) => c.parent && String(c.parent._id) === String(p._id)
    )
    return {
      _id: String(p._id),
      originalTitle: p.psnTitle || p.name,
      psnTitleNorm: p.psnTitleNorm || normalizeTitle(p.psnTitle || p.name),
      cover: p.imageUrl || '',
      totalHours: p.hoursPlayed || 0,
      updatedAt: p.updatedAt,
      games: children.map((c) => ({
        gameId: String(c._id),
        name: c.name,
        hours: allowsHours(c.section) ? (c.splitHours ?? c.hoursPlayed) : undefined,
        sectionKey: c.section,
        cover: c.imageUrl || '',
      })),
    }
  })

  const mappings = allGames
    .filter((g) => g.mappedTo)
    .map((g) => ({
      _id: String(g._id),
      sourceName: g.psnTitle || g.name,
      psnTitleNorm: g.psnTitleNorm || normalizeTitle(g.psnTitle || g.name),
      sourceCover: g.imageUrl || '',
      sourceHours: allowsHours(g.section) ? g.hoursPlayed : undefined,
      hiddenFromLibrary: Boolean(g.hiddenFromLibrary),
      targetGameId: String(g.mappedTo._id),
      targetName: g.mappedTo.name,
      targetSection: g.mappedTo.section,
      targetCover: g.mappedTo.imageUrl || '',
      updatedAt: g.updatedAt,
    }))

  return {
    ...library,
    _psn_rules: {
      ignored,
      splits,
      mappings,
    },
  }
}

export async function getLibrary(req, res) {
  try {
    const library = await buildLibraryPayload()
    return res.status(200).json(library)
  } catch (err) {
    console.error('[getLibrary Error]', err)
    return res.status(500).json({ error: err.message || 'Failed to load library from MongoDB' })
  }
}

export async function createGame(req, res) {
  try {
    const {
      name,
      section = 'played',
      hoursPlayed,
      ignoreFromPsnSync,
      mappedTo,
      coverUrl,
      firstPlayedAt,
      lastPlayedAt,
    } = req.body
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Game name is required' })
    }

    let imageUrl = ''
    let imagePublicId = ''

    const imageFile = req.files?.image
    if (imageFile) {
      const uploadResult = await uploadImageToCloudinary(imageFile, 'games')
      imageUrl = uploadResult.secure_url
      imagePublicId = uploadResult.public_id
    } else if (coverUrl && typeof coverUrl === 'string' && coverUrl.startsWith('https://')) {
      const uploadedCover = await resolveCloudinaryCover(coverUrl)
      imageUrl = uploadedCover?.imageUrl || coverUrl
      imagePublicId = uploadedCover?.imagePublicId || ''
    }

    const lastInSection = await Game.findOne({ section, hiddenFromLibrary: false })
      .sort({ order: -1 })
      .lean()
    const nextOrder = lastInSection ? (lastInSection.order || 0) + 1 : 0

    let validMappedTo = null
    if (mappedTo && mongoose.Types.ObjectId.isValid(mappedTo)) {
      const targetExists = await Game.exists({ _id: mappedTo, hiddenFromLibrary: false })
      if (targetExists) validMappedTo = mappedTo
    }

    const created = await Game.create({
      name: name.trim(),
      section,
      imageUrl,
      imagePublicId,
      hoursPlayed: parseHours(hoursPlayed, section),
      firstPlayedAt: toValidDate(firstPlayedAt),
      lastPlayedAt: toValidDate(lastPlayedAt),
      order: nextOrder,
      addedAt: Date.now(),
      ignoreFromPsnSync: parseBool(ignoreFromPsnSync),
      mappedTo: validMappedTo,
    })

    const library = await buildLibraryPayload()
    return res.status(201).json({ ok: true, id: String(created._id), library })
  } catch (err) {
    console.error('[createGame Error]', err)
    return res.status(500).json({ error: err.message || 'Failed to create game' })
  }
}

export async function updateGame(req, res) {
  try {
    const { id } = req.params
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid game ID' })
    }

    const game = await Game.findById(id)
    if (!game) {
      return res.status(404).json({ error: 'Game not found' })
    }

    const {
      name,
      section,
      hoursPlayed,
      ignoreFromPsnSync,
      mappedTo,
      removeImage,
      coverUrl,
      firstPlayedAt,
      lastPlayedAt,
    } = req.body

    if (name !== undefined && name.trim()) {
      game.name = name.trim()
    }

    const targetSection = section || game.section
    if (section && section !== game.section) {
      const lastInSection = await Game.findOne({ section, hiddenFromLibrary: false })
        .sort({ order: -1 })
        .lean()
      game.section = section
      game.order = lastInSection ? (lastInSection.order || 0) + 1 : 0
    }

    if (hoursPlayed !== undefined || !allowsHours(targetSection)) {
      game.hoursPlayed = parseHours(hoursPlayed, targetSection)
    }

    if (ignoreFromPsnSync !== undefined) {
      game.ignoreFromPsnSync = parseBool(ignoreFromPsnSync)
    }

    if (mappedTo !== undefined) {
      if (!mappedTo || mappedTo === '' || mappedTo === 'null') {
        game.mappedTo = null
      } else if (mappedTo !== id && mongoose.Types.ObjectId.isValid(mappedTo)) {
        const targetExists = await Game.exists({ _id: mappedTo, hiddenFromLibrary: false })
        game.mappedTo = targetExists ? mappedTo : null
      }
    }

    const imageFile = req.files?.image
    if (imageFile) {
      const uploadResult = await uploadImageToCloudinary(imageFile, 'games')
      if (game.imagePublicId) {
        await deleteImageFromCloudinary(game.imagePublicId)
      }
      game.imageUrl = uploadResult.secure_url
      game.imagePublicId = uploadResult.public_id
    } else if (parseBool(removeImage)) {
      if (game.imagePublicId) {
        await deleteImageFromCloudinary(game.imagePublicId)
      }
      game.imageUrl = ''
      game.imagePublicId = ''
    } else if (
      coverUrl &&
      typeof coverUrl === 'string' &&
      coverUrl.startsWith('https://') &&
      coverUrl !== game.imageUrl
    ) {
      const uploadedCover = await resolveCloudinaryCover(coverUrl)
      if (game.imagePublicId) {
        await deleteImageFromCloudinary(game.imagePublicId)
      }
      game.imageUrl = uploadedCover?.imageUrl || coverUrl
      game.imagePublicId = uploadedCover?.imagePublicId || ''
    }

    mergePlayDates(game, firstPlayedAt, lastPlayedAt)

    await game.save()
    const library = await buildLibraryPayload()
    return res.status(200).json({ ok: true, library })
  } catch (err) {
    console.error('[updateGame Error]', err)
    return res.status(500).json({ error: err.message || 'Failed to update game' })
  }
}

export async function deleteGame(req, res) {
  try {
    const { id } = req.params
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid game ID' })
    }

    const game = await Game.findById(id)
    if (!game) {
      return res.status(404).json({ error: 'Game not found' })
    }

    if (game.imagePublicId) {
      await deleteImageFromCloudinary(game.imagePublicId)
    }

    // Clear parent link on any children referencing this game
    await Game.updateMany({ parent: game._id }, { $set: { parent: null, splitHours: null } })

    // Remove hidden alias mappings targeting this game & clear visible mappedTo references
    await Game.deleteMany({ mappedTo: game._id, hiddenFromLibrary: true })
    await Game.updateMany({ mappedTo: game._id }, { $set: { mappedTo: null } })

    await Game.deleteOne({ _id: game._id })

    const library = await buildLibraryPayload()
    return res.status(200).json({ ok: true, library })
  } catch (err) {
    console.error('[deleteGame Error]', err)
    return res.status(500).json({ error: err.message || 'Failed to delete game' })
  }
}

export async function reorderGames(req, res) {
  try {
    const { sectionKey, orderedIds } = req.body
    if (!sectionKey || !Array.isArray(orderedIds)) {
      return res.status(400).json({ error: 'sectionKey and orderedIds array are required' })
    }

    const ops = orderedIds
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id, idx) => ({
        updateOne: {
          filter: { _id: id, section: sectionKey },
          update: { $set: { order: idx } },
        },
      }))

    if (ops.length > 0) {
      await Game.bulkWrite(ops)
    }

    return res.status(200).json({ ok: true })
  } catch (err) {
    console.error('[reorderGames Error]', err)
    return res.status(500).json({ error: err.message || 'Failed to reorder games' })
  }
}

export async function moveGameToSection(req, res) {
  try {
    const { gameId, toSection, orderedIds } = req.body
    if (!gameId || !mongoose.Types.ObjectId.isValid(gameId) || !toSection) {
      return res.status(400).json({ error: 'Valid gameId and toSection are required' })
    }

    const game = await Game.findOne({ _id: gameId, hiddenFromLibrary: false })
    if (!game) {
      return res.status(404).json({ error: 'Game not found' })
    }

    game.section = toSection
    if (!allowsHours(toSection)) {
      game.hoursPlayed = undefined
    }

    const validOrdered = Array.isArray(orderedIds)
      ? orderedIds.filter((id) => mongoose.Types.ObjectId.isValid(id))
      : []

    const newIndex = validOrdered.indexOf(String(game._id))
    if (newIndex !== -1) {
      game.order = newIndex
    } else {
      const lastInSection = await Game.findOne({ section: toSection, hiddenFromLibrary: false })
        .sort({ order: -1 })
        .lean()
      game.order = lastInSection ? (lastInSection.order || 0) + 1 : 0
    }

    await game.save()

    if (validOrdered.length > 0) {
      const ops = validOrdered.map((id, idx) => ({
        updateOne: {
          filter: { _id: id, section: toSection, hiddenFromLibrary: false },
          update: { $set: { order: idx } },
        },
      }))
      await Game.bulkWrite(ops)
    }

    const library = await buildLibraryPayload()
    return res.status(200).json({ ok: true, library })
  } catch (err) {
    console.error('[moveGameToSection Error]', err)
    return res.status(500).json({ error: err.message || 'Failed to move game' })
  }
}

export async function mapGameToExisting(req, res) {
  try {
    const { sourceGameId, psnTitle, cover, hoursPlayed, targetGameId } = req.body
    if (!targetGameId || !mongoose.Types.ObjectId.isValid(targetGameId)) {
      return res.status(400).json({ error: 'Valid targetGameId is required' })
    }

    const targetGame = await Game.findOne({ _id: targetGameId, hiddenFromLibrary: false })
    if (!targetGame) {
      return res.status(404).json({ error: 'Target game not found in library' })
    }

    if (sourceGameId && mongoose.Types.ObjectId.isValid(sourceGameId)) {
      if (sourceGameId === targetGameId) {
        return res.status(400).json({ error: 'Cannot map a game to itself' })
      }
      const sourceDoc = await Game.findById(sourceGameId)
      if (!sourceDoc) {
        return res.status(404).json({ error: 'Source game not found' })
      }
      sourceDoc.mappedTo = targetGame._id
      sourceDoc.ignoreFromPsnSync = false
      const uploadedCover = await resolveCloudinaryCover(
        cover,
        sourceDoc.imageUrl || '',
        sourceDoc.imagePublicId || ''
      )
      if (uploadedCover && !sourceDoc.imageUrl) {
        sourceDoc.imageUrl = uploadedCover.imageUrl
        sourceDoc.imagePublicId = uploadedCover.imagePublicId
      }
      await sourceDoc.save()
    } else if (psnTitle && psnTitle.trim()) {
      const cleanTitle = psnTitle.trim()
      const norm = normalizeTitle(cleanTitle)

      // Remove conflicting split parent rule for this PSN title
      const existingSplit = await Game.findOne({
        psnTitleNorm: norm,
        hiddenFromLibrary: true,
        isDividedParent: true,
      })
      if (existingSplit) {
        await Game.updateMany(
          { parent: existingSplit._id },
          { $set: { parent: null, splitHours: null } }
        )
        if (existingSplit.imagePublicId) {
          await deleteImageFromCloudinary(existingSplit.imagePublicId)
        }
        await Game.deleteOne({ _id: existingSplit._id })
      }

      const existingHidden = await Game.findOne({ psnTitleNorm: norm, hiddenFromLibrary: true })
      const uploadedCover = await resolveCloudinaryCover(
        cover,
        existingHidden?.imageUrl || '',
        existingHidden?.imagePublicId || ''
      )

      const updateFields = {
        name: cleanTitle,
        psnTitle: cleanTitle,
        psnTitleNorm: norm,
        section: targetGame.section,
        hiddenFromLibrary: true,
        mappedTo: targetGame._id,
        ignoreFromPsnSync: false,
        isDividedParent: false,
      }
      const parsedHours = parseHours(hoursPlayed, targetGame.section)
      if (parsedHours !== undefined) {
        updateFields.hoursPlayed = parsedHours
      }
      if (uploadedCover) {
        updateFields.imageUrl = uploadedCover.imageUrl
        updateFields.imagePublicId = uploadedCover.imagePublicId
      }

      await Game.findOneAndUpdate(
        { psnTitleNorm: norm, hiddenFromLibrary: true },
        { $set: updateFields },
        { upsert: true, new: true }
      )
    } else {
      return res.status(400).json({ error: 'Either sourceGameId or psnTitle is required' })
    }

    const library = await buildLibraryPayload()
    return res.status(200).json({ ok: true, library })
  } catch (err) {
    console.error('[mapGameToExisting Error]', err)
    return res.status(500).json({ error: err.message || 'Failed to map game' })
  }
}

export async function splitGameCollection(req, res) {
  try {
    const { bundleTitle, bundleHours, bundleCover, children } = req.body
    if (!bundleTitle || !Array.isArray(children) || children.length < 2) {
      return res.status(400).json({ error: 'bundleTitle and at least 2 child games are required' })
    }

    const cleanBundle = bundleTitle.trim()
    const norm = normalizeTitle(cleanBundle)

    // Remove any conflicting hidden ignore/map record for this bundle
    await Game.deleteMany({
      psnTitleNorm: norm,
      hiddenFromLibrary: true,
      isDividedParent: false,
    })

    let parentDoc = await Game.findOne({
      psnTitleNorm: norm,
      hiddenFromLibrary: true,
      isDividedParent: true,
    })

    const uploadedCover = await resolveCloudinaryCover(
      bundleCover,
      parentDoc?.imageUrl || '',
      parentDoc?.imagePublicId || ''
    )

    if (parentDoc) {
      // Clear previous children pointing to this parent before re-assigning
      await Game.updateMany(
        { parent: parentDoc._id },
        { $set: { parent: null, splitHours: null } }
      )
      parentDoc.name = cleanBundle
      parentDoc.psnTitle = cleanBundle
      parentDoc.hoursPlayed = Number(bundleHours) || 0
      if (uploadedCover) {
        parentDoc.imageUrl = uploadedCover.imageUrl
        parentDoc.imagePublicId = uploadedCover.imagePublicId
      }
      await parentDoc.save()
    } else {
      parentDoc = await Game.create({
        name: cleanBundle,
        psnTitle: cleanBundle,
        psnTitleNorm: norm,
        section: 'played',
        isDividedParent: true,
        hiddenFromLibrary: true,
        hoursPlayed: Number(bundleHours) || 0,
        imageUrl: uploadedCover?.imageUrl || '',
        imagePublicId: uploadedCover?.imagePublicId || '',
      })
    }

    for (const c of children) {
      if (!c.gameId || !mongoose.Types.ObjectId.isValid(c.gameId)) continue
      const child = await Game.findById(c.gameId)
      if (!child) continue

      const targetSection = c.sectionKey || child.section
      child.parent = parentDoc._id
      child.section = targetSection
      child.splitHours = parseHours(c.hours, targetSection) ?? null
      if (!allowsHours(targetSection)) {
        child.hoursPlayed = undefined
      }
      await child.save()
    }

    const library = await buildLibraryPayload()
    return res.status(200).json({ ok: true, library })
  } catch (err) {
    console.error('[splitGameCollection Error]', err)
    return res.status(500).json({ error: err.message || 'Failed to save collection split' })
  }
}

export async function ignoreGameForPsnSync(req, res) {
  try {
    const { gameId, psnTitle, cover } = req.body

    if (gameId && mongoose.Types.ObjectId.isValid(gameId)) {
      const existing = await Game.findById(gameId)
      if (existing) {
        existing.ignoreFromPsnSync = true
        const uploadedCover = await resolveCloudinaryCover(
          cover,
          existing.imageUrl || '',
          existing.imagePublicId || ''
        )
        if (uploadedCover && !existing.imageUrl) {
          existing.imageUrl = uploadedCover.imageUrl
          existing.imagePublicId = uploadedCover.imagePublicId
        }
        await existing.save()
      }
    } else if (psnTitle && psnTitle.trim()) {
      const cleanTitle = psnTitle.trim()
      const norm = normalizeTitle(cleanTitle)

      // Clear any previous split parent for this title if present
      const existingSplit = await Game.findOne({
        psnTitleNorm: norm,
        hiddenFromLibrary: true,
        isDividedParent: true,
      })
      if (existingSplit) {
        await Game.updateMany(
          { parent: existingSplit._id },
          { $set: { parent: null, splitHours: null } }
        )
        if (existingSplit.imagePublicId) {
          await deleteImageFromCloudinary(existingSplit.imagePublicId)
        }
        await Game.deleteOne({ _id: existingSplit._id })
      }

      const existingHidden = await Game.findOne({ psnTitleNorm: norm, hiddenFromLibrary: true })
      const uploadedCover = await resolveCloudinaryCover(
        cover,
        existingHidden?.imageUrl || '',
        existingHidden?.imagePublicId || ''
      )

      const updateFields = {
        name: cleanTitle,
        psnTitle: cleanTitle,
        psnTitleNorm: norm,
        section: 'played',
        hiddenFromLibrary: true,
        ignoreFromPsnSync: true,
        mappedTo: null,
        isDividedParent: false,
      }
      if (uploadedCover) {
        updateFields.imageUrl = uploadedCover.imageUrl
        updateFields.imagePublicId = uploadedCover.imagePublicId
      }

      await Game.findOneAndUpdate(
        { psnTitleNorm: norm, hiddenFromLibrary: true },
        { $set: updateFields },
        { upsert: true, new: true }
      )
    } else {
      return res.status(400).json({ error: 'gameId or psnTitle is required' })
    }

    const library = await buildLibraryPayload()
    return res.status(200).json({ ok: true, library })
  } catch (err) {
    console.error('[ignoreGameForPsnSync Error]', err)
    return res.status(500).json({ error: err.message || 'Failed to ignore game' })
  }
}

export async function removePsnRule(req, res) {
  try {
    const { id } = req.params
    const { ruleType } = req.query
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid rule ID' })
    }

    const doc = await Game.findById(id)
    if (!doc) {
      return res.status(404).json({ error: 'Rule record not found' })
    }

    if (doc.isDividedParent || ruleType === 'split') {
      await Game.updateMany(
        { parent: doc._id },
        { $set: { parent: null, splitHours: null } }
      )
      if (doc.hiddenFromLibrary) {
        if (doc.imagePublicId) await deleteImageFromCloudinary(doc.imagePublicId)
        await Game.deleteOne({ _id: doc._id })
      } else {
        doc.isDividedParent = false
        await doc.save()
      }
    } else if (doc.hiddenFromLibrary) {
      if (doc.imagePublicId) await deleteImageFromCloudinary(doc.imagePublicId)
      await Game.deleteOne({ _id: doc._id })
    } else {
      if (ruleType === 'ignore') {
        doc.ignoreFromPsnSync = false
      } else if (ruleType === 'map') {
        doc.mappedTo = null
      } else {
        doc.ignoreFromPsnSync = false
        doc.mappedTo = null
      }
      await doc.save()
    }

    const library = await buildLibraryPayload()
    return res.status(200).json({ ok: true, library })
  } catch (err) {
    console.error('[removePsnRule Error]', err)
    return res.status(500).json({ error: err.message || 'Failed to remove rule' })
  }
}

export async function applyPsnChanges(req, res) {
  try {
    const { changes } = req.body
    if (!Array.isArray(changes)) {
      return res.status(400).json({ error: 'changes array is required' })
    }

    for (const change of changes) {
      if (!change.selected) continue

      if (change.type === 'UPDATE_HOURS') {
        const game = change.gameId && mongoose.Types.ObjectId.isValid(change.gameId)
          ? await Game.findById(change.gameId)
          : await Game.findOne({ name: change.gameName, section: change.sectionKey, hiddenFromLibrary: false })

        if (!game) continue

        const finalSection = change.targetSection || game.section
        game.section = finalSection

        if (allowsHours(finalSection)) {
          if (change.newHours != null) {
            game.hoursPlayed = Number(change.newHours)
          }
        } else {
          game.hoursPlayed = undefined
        }

        const uploadedCover = await resolveCloudinaryCover(
          change.updateCover,
          game.imageUrl || '',
          game.imagePublicId || ''
        )
        if (uploadedCover && !game.imageUrl) {
          game.imageUrl = uploadedCover.imageUrl
          game.imagePublicId = uploadedCover.imagePublicId
        }

        mergePlayDates(game, change.firstPlayedAt, change.lastPlayedAt)

        await game.save()
      } else if (change.type === 'ADD_GAME') {
        const targetSecKey = change.targetSection || 'played'
        const lastInSection = await Game.findOne({ section: targetSecKey, hiddenFromLibrary: false })
          .sort({ order: -1 })
          .lean()
        const nextOrder = lastInSection ? (lastInSection.order || 0) + 1 : 0

        const uploadedCover = await resolveCloudinaryCover(change.cover)

        await Game.create({
          name: change.name,
          section: targetSecKey,
          imageUrl: uploadedCover?.imageUrl || '',
          imagePublicId: uploadedCover?.imagePublicId || '',
          hoursPlayed: allowsHours(targetSecKey) && change.hoursPlayed > 0 ? Number(change.hoursPlayed) : undefined,
          firstPlayedAt: toValidDate(change.firstPlayedAt),
          lastPlayedAt: toValidDate(change.lastPlayedAt),
          order: nextOrder,
          addedAt: Date.now(),
        })
      }
    }

    const library = await buildLibraryPayload()
    return res.status(200).json({ ok: true, library })
  } catch (err) {
    console.error('[applyPsnChanges Error]', err)
    return res.status(500).json({ error: err.message || 'Failed to apply PlayStation sync changes' })
  }
}
