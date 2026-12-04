import express from 'express'
import cors from 'cors'
import fileUpload from 'express-fileupload'
import { connectDB } from './config/database.js'
import { cloudinaryConnect } from './config/cloudinary.js'
import gameRoutes from './routes/games.js'
import psnRoutes from './routes/psn.js'

const app = express()

app.use(cors())
app.use(express.json({ limit: '10mb' }))
app.use(
  fileUpload({
    useTempFiles: true,
    tempFileDir: '/tmp/',
  })
)

cloudinaryConnect()

// Ensure MongoDB is connected on every request (critical for Vercel serverless cold starts)
app.use(async (req, res, next) => {
  try {
    await connectDB()
    next()
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Database connection failed' })
  }
})

app.use('/api', gameRoutes)
app.use('/api', psnRoutes)

app.get('/api/health', (req, res) => {
  res.json({ ok: true, message: 'Game Tracker MongoDB & Cloudinary API is running' })
})

export default app
