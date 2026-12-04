import { v2 as cloudinary } from 'cloudinary'
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

dotenv.config({ path: path.resolve(__dirname, '../.env') })

export function cloudinaryConnect() {
  try {
    cloudinary.config({
      cloud_name: process.env.CLOUD_NAME,
      api_key: process.env.API_KEY,
      api_secret: process.env.API_SECRET,
    })
  } catch (error) {
    console.error('Cloudinary configuration error:', error)
  }
}

export function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUD_NAME &&
    process.env.API_KEY &&
    process.env.API_SECRET
  )
}

export { cloudinary }
