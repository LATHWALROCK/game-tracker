import express from 'express'
import { getPsnSessionStatus, handlePsnAction, searchPsnStore } from '../controllers/psnController.js'
import { applyPsnChanges } from '../controllers/gameController.js'

const router = express.Router()

router.get('/psn', getPsnSessionStatus)
router.get('/psn/search', searchPsnStore)
router.post('/psn', handlePsnAction)
router.post('/psn/apply', applyPsnChanges)

export default router
