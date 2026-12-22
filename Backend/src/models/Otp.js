import mongoose from 'mongoose';

// One pending registration code per email. MongoDB deletes it automatically after expiresAt.
const otpSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    lastSentAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true, expires: 0 }
  },
  { timestamps: true }
);

export const Otp = mongoose.model('Otp', otpSchema);
