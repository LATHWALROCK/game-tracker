import express from 'express'
import {
  getLibrary,
  createGame,
  updateGame,
  deleteGame,
  reorderGames,
  moveGameToSection,
  mapGameToExisting,
  splitGameCollection,
  ignoreGameForPsnSync,
  removePsnRule,
} from '../controllers/gameController.js'

const router = express.Router()

router.get('/library', getLibrary)

router.post('/games', createGame)
router.put('/games/reorder', reorderGames)
router.put('/games/move', moveGameToSection)
router.post('/games/map', mapGameToExisting)
router.post('/games/split', splitGameCollection)
router.post('/games/ignore', ignoreGameForPsnSync)
router.delete('/games/rules/:id', removePsnRule)
router.put('/games/:id', updateGame)
router.delete('/games/:id', deleteGame)

export default router
