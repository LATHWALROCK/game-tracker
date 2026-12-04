import mongoose from 'mongoose'

const psnSessionSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'default',
    },
    onlineId: {
      type: String,
      default: 'PlayStation Gamer',
    },
    accessToken: {
      type: String,
      default: '',
    },
    refreshToken: {
      type: String,
      required: true,
    },
    expiresAt: {
      type: Number,
      default: 0,
    },
    savedAt: {
      type: String,
      default: () => new Date().toISOString(),
    },
    lastRefreshedAt: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
)

export default mongoose.models.PsnSession || mongoose.model('PsnSession', psnSessionSchema)
