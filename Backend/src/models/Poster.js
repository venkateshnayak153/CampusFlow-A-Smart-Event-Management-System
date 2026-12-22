import mongoose from 'mongoose';

// Posters live in the database because serverless hosts have no permanent disk.
const posterSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true },
    contentType: { type: String, required: true },
    data: { type: Buffer, required: true }
  },
  { timestamps: true }
);

export const Poster = mongoose.model('Poster', posterSchema);
