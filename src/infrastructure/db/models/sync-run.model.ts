import { Schema, model } from 'mongoose';

const syncRunSchema = new Schema(
  {
    kind: { type: String, required: true },
    by: { type: String },
    fetched: { type: Number },
    created: { type: Number },
    synced: { type: Number },
    updated: { type: Number },
    unmatched: { type: Number },
    skipped: { type: Number },
    failed: { type: Number },
    errorCount: { type: Number },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'goaudits_sync_runs' },
);
syncRunSchema.index({ createdAt: -1 });

export const SyncRunModel = model('GoAuditsSyncRun', syncRunSchema);
