import { Schema, model, type HydratedDocument, type Types } from 'mongoose';

export interface BlockFields {
  resourceId: Types.ObjectId;
  start: Date;
  end: Date;
  reason: string;
  createdBy: Types.ObjectId;
}
export type BlockDoc = HydratedDocument<BlockFields>;

const blockSchema = new Schema<BlockFields>({
  resourceId: { type: Schema.Types.ObjectId, ref: 'Resource', required: true },
  start: { type: Date, required: true },
  end: { type: Date, required: true },
  reason: { type: String, required: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
});
blockSchema.index({ resourceId: 1, start: 1 });

export const Block = model('Block', blockSchema);
