import mongoose from 'mongoose';
import {
  ACCOUNT_VERIFICATION_STATUSES,
  USER_ROLES,
} from '../config/constants.js';

const userSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password_hash: { type: String, required: true, select: false },
    full_name: { type: String, required: true, trim: true },
    role: { type: String, enum: USER_ROLES, default: 'VOLUNTEER', index: true },
    organization_name: { type: String, default: null },
    organization_type: { type: String, default: null },
    verification_status: {
      type: String,
      enum: ACCOUNT_VERIFICATION_STATUSES,
      default: 'PENDING',
    },
    phone: { type: String, default: null },
    is_demo: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const User = mongoose.model('User', userSchema);
