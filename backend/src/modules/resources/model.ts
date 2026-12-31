import { randomInt } from 'node:crypto';
import { Schema, model, type HydratedDocument } from 'mongoose';
import { defaultRules } from '../../config.js';

export type ResourceType = 'court' | 'equipment' | 'room';
export type Rules = typeof defaultRules;

export interface ResourceFields {
  name: string;
  type: ResourceType;
  location: string;
  /** Never changed after creation: SlotClaim relies on one fixed grid per resource. */
  slotMinutes: number;
  openTime: string;
  closeTime: string;
  isActive: boolean;
  /** Only the overrides. Missing values fall back to defaultRules. */
  rules: Partial<Rules>;
  checkInCode: string;
}
export type ResourceDoc = HydratedDocument<ResourceFields>;

const resourceSchema = new Schema<ResourceFields>({
  name: { type: String, required: true },
  type: { type: String, enum: ['court', 'equipment', 'room'], required: true },
  location: { type: String, required: true },
  slotMinutes: { type: Number, required: true, immutable: true },
  openTime: { type: String, required: true },
  closeTime: { type: String, required: true },
  isActive: { type: Boolean, default: true },
  rules: {
    maxAdvanceDays: Number,
    maxActivePerUser: Number,
    maxMinutesPerDay: Number,
    lateCancelMinutes: Number,
  },
  checkInCode: { type: String, required: true, select: false },
});
resourceSchema.index({ type: 1 });

export const Resource = model('Resource', resourceSchema);

// No 0/O or 1/I, because people read the code off a printed sheet.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCheckInCode = (): string =>
  Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

export const effectiveRules = ({ rules }: ResourceFields): Rules => ({
  maxAdvanceDays: rules?.maxAdvanceDays ?? defaultRules.maxAdvanceDays,
  maxActivePerUser: rules?.maxActivePerUser ?? defaultRules.maxActivePerUser,
  maxMinutesPerDay: rules?.maxMinutesPerDay ?? defaultRules.maxMinutesPerDay,
  lateCancelMinutes: rules?.lateCancelMinutes ?? defaultRules.lateCancelMinutes,
});

export const serializeResource = (resource: ResourceDoc) => ({
  id: resource.id as string,
  name: resource.name,
  type: resource.type,
  location: resource.location,
  slotMinutes: resource.slotMinutes,
  openTime: resource.openTime,
  closeTime: resource.closeTime,
  isActive: resource.isActive,
  rules: effectiveRules(resource),
});
