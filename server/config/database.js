import mongoose from 'mongoose'
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

dotenv.config({ path: path.resolve(__dirname, '../.env') })

let cachedPromise = null

export async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection
  }

  const MONGODB_URL = process.env.MONGODB_URL
  if (!MONGODB_URL) {
    throw new Error('MONGODB_URL is not configured in environment variables.')
  }

  if (!cachedPromise) {
    cachedPromise = mongoose
      .connect(MONGODB_URL)
      .then((conn) => {
        console.log('DB Connection Success')
        return conn
      })
      .catch((err) => {
        cachedPromise = null
        console.error('DB Connection Failed:', err.message)
        throw err
      })
  }

  return cachedPromise
}
