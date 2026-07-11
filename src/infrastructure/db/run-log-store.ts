import type { RunKind, RunLogEntry } from '@shared';
import type { Paginated, RunLogStore } from '../../domain/ports';
import { SyncRunModel } from './models';

function toEntry(doc: Record<string, unknown>): RunLogEntry {
  const num = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined);
  return {
    id: String(doc._id),
    kind: doc.kind as RunKind,
    at: (doc.createdAt instanceof Date ? doc.createdAt : new Date()).toISOString(),
    by: typeof doc.by === 'string' ? doc.by : undefined,
    fetched: num(doc.fetched),
    created: num(doc.created),
    synced: num(doc.synced),
    updated: num(doc.updated),
    unmatched: num(doc.unmatched),
    skipped: num(doc.skipped),
    failed: num(doc.failed),
    errorCount: num(doc.errorCount),
  };
}

export class MongoRunLogStore implements RunLogStore {
  async record(kind: RunKind, data: Omit<RunLogEntry, 'id' | 'at' | 'kind'>): Promise<void> {
    await SyncRunModel.create({ kind, ...data });
  }

  async recent(limit = 30): Promise<RunLogEntry[]> {
    const docs = await SyncRunModel.find()
      .sort({ createdAt: -1 })
      .limit(Math.max(1, limit))
      .lean();
    return (docs as Array<Record<string, unknown>>).map(toEntry);
  }

  async list(page = 1, pageSize = 15): Promise<Paginated<RunLogEntry>> {
    const p = Math.max(1, page);
    const size = Math.min(200, Math.max(1, pageSize));
    const [docs, total] = await Promise.all([
      SyncRunModel.find()
        .sort({ createdAt: -1 })
        .skip((p - 1) * size)
        .limit(size)
        .lean(),
      SyncRunModel.countDocuments(),
    ]);
    return { items: (docs as Array<Record<string, unknown>>).map(toEntry), total };
  }
}
