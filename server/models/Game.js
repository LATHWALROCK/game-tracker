import mongoose from 'mongoose'

const gameSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    section: {
      type: String,
      required: true,
      default: 'played',
      index: true,
    },
    // Cloudinary-hosted image URL & public ID (no external link inputs)
    imageUrl: {
      type: String,
      default: '',
    },
    imagePublicId: {
      type: String,
      default: '',
    },
    hoursPlayed: {
      type: Number,
      default: undefined,
    },
    order: {
      type: Number,
      default: 0,
    },
    addedAt: {
      type: Number,
      default: () => Date.now(),
    },
    firstPlayedAt: {
      type: Date,
      default: null,
    },
    lastPlayedAt: {
      type: Date,
      default: null,
      index: true,
    },

    // Ignore this game / PSN title during PlayStation Network sync
    ignoreFromPsnSync: {
      type: Boolean,
      default: false,
      index: true,
    },

    // Parent game reference for dividing a collection/bundle into multiple games
    parent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Game',
      default: null,
      index: true,
    },
    isDividedParent: {
      type: Boolean,
      default: false,
    },
    splitHours: {
      type: Number,
      default: null,
    },

    // Map this game / PSN title to another existing game already present in the library
    mappedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Game',
      default: null,
      index: true,
    },

    // PSN title matching & hidden alias/parent records
    psnTitle: {
      type: String,
      default: '',
    },
    psnTitleNorm: {
      type: String,
      default: '',
      index: true,
    },
    hiddenFromLibrary: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
)

export default mongoose.models.Game || mongoose.model('Game', gameSchema)
