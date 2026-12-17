import mongoose from 'mongoose';

const disasterSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, default: 'FLOOD_LANDSLIDE' },
    state: { type: String, required: true, trim: true },
    districts: [{ type: String }],
    severity: { type: String, enum: ['HIGH', 'MODERATE', 'MONITORING'], default: 'HIGH' },
    status: { type: String, enum: ['ACTIVE', 'STABILIZING', 'MONITORING', 'CLOSED'], default: 'ACTIVE' },
    summary: { type: String, default: '' },
    started_at: { type: String, default: () => new Date().toISOString().slice(0, 10) },
    created_by: { type: String, required: true },
    isSimulationBaseline: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const disasterLocationSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    disaster_id: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    location_type: {
      type: String,
      enum: ['RELIEF_CAMP', 'HOSPITAL', 'SUPPLY_HUB', 'CITY_DESK', 'NGO_SITE'],
      required: true,
    },
    city: { type: String, required: true, trim: true },
    district: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    participation_mode: { type: String, enum: ['FIELD', 'REMOTE_CITY'], default: 'FIELD' },
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    address_notes: { type: String, default: null },
    is_active: { type: Boolean, default: true },
    created_by: { type: String, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const Disaster = mongoose.model('Disaster', disasterSchema);
export const DisasterLocation = mongoose.model('DisasterLocation', disasterLocationSchema);
