import { Schema, model, type ClientSession, type HydratedDocument, type Types } from 'mongoose';

export interface AuditFields {
  actorId: Types.ObjectId;
  action: string;
  targetType: string;
  targetId: Types.ObjectId;
  reason: string | null;
  before: unknown;
  after: unknown;
  createdAt: Date;
}
export type AuditDoc = HydratedDocument<AuditFields>;

const auditSchema = new Schema<AuditFields>({
  actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  action: { type: String, required: true },
  targetType: { type: String, required: true },
  targetId: { type: Schema.Types.ObjectId, required: true },
  reason: { type: String, default: null },
  before: { type: Schema.Types.Mixed, default: null },
  after: { type: Schema.Types.Mixed, default: null },
  createdAt: { type: Date, required: true },
});

export const AuditEntry = model('AuditEntry', auditSchema);

/** Always called inside the transaction of the change, so neither exists without the other. */
export async function audit(
  session: ClientSession,
  entry: Omit<AuditFields, 'reason' | 'before' | 'after' | 'createdAt'> &
    Partial<Pick<AuditFields, 'reason' | 'before' | 'after'>>,
): Promise<void> {
  await AuditEntry.create([{ ...entry, createdAt: new Date() }], { session });
}
