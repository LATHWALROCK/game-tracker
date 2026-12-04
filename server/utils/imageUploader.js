import { cloudinary, isCloudinaryConfigured, cloudinaryConnect } from '../config/cloudinary.js'

/**
 * Uploads an image file (from express-fileupload) or a remote image URL to Cloudinary.
 */
export async function uploadImageToCloudinary(fileOrUrl, folder = 'games', height, quality) {
  if (!isCloudinaryConfigured()) {
    throw new Error('Cloudinary credentials (CLOUD_NAME, API_KEY, API_SECRET) are missing.')
  }

  cloudinaryConnect()

  const options = {
    folder,
    resource_type: 'auto',
  }
  if (height) options.height = height
  if (quality) options.quality = quality

  const target = typeof fileOrUrl === 'string' ? fileOrUrl : fileOrUrl.tempFilePath
  if (!target) {
    throw new Error('No image file path or URL provided for Cloudinary upload.')
  }

  return cloudinary.uploader.upload(target, options)
}

/**
 * Removes an uploaded image from Cloudinary when replaced or deleted.
 */
export async function deleteImageFromCloudinary(publicId) {
  if (!publicId || !isCloudinaryConfigured()) return null
  try {
    cloudinaryConnect()
    return await cloudinary.uploader.destroy(publicId)
  } catch (err) {
    console.warn('[Cloudinary Delete Warning]', err.message)
    return null
  }
}
