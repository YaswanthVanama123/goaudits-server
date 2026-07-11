import { isValidObjectId } from 'mongoose';
import type {
  ActivityItem,
  ParsedAuditFields,
  ReportStats,
  ReportStatus,
  SyncAttempt,
  SyncAttemptStatus,
} from '@shared';
import { REPORT_STATUSES } from '@shared';
import type {
  CreateReportData,
  ListReportsQuery,
  Paginated,
  ReportRecord,
  ReportRepository,
  SetStatusExtra,
  SiteAggregate,
} from '../../domain/ports';
import { NotFoundError } from '../../lib/errors';
import { type ReportDoc, ReportModel } from './models';

function parseAuditDate(value?: string): Date | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toRecord(doc: ReportDoc): ReportRecord {
  return {
    id: String(doc._id),
    messageId: doc.messageId,
    source: doc.source ?? 'goaudits-email',
    status: doc.status as ReportStatus,
    receivedAt: doc.receivedAt.toISOString(),
    subject: doc.subject ?? undefined,
    fromAddress: doc.fromAddress ?? undefined,
    siteName: doc.siteName ?? undefined,
    clientName: doc.clientName ?? undefined,
    routeStarAccountNumber: doc.routeStarAccountNumber ?? undefined,
    auditType: doc.auditType ?? undefined,
    auditDate: doc.auditDate ? doc.auditDate.toISOString().slice(0, 10) : undefined,
    score: doc.score ?? undefined,
    maxScore: doc.maxScore ?? undefined,
    scorePercent: doc.scorePercent ?? undefined,
    auditor: doc.auditor ?? undefined,
    summary: doc.summary ?? undefined,
    pdfAvailable: Boolean(doc.pdfPath),
    attachmentName: doc.attachmentName ?? undefined,
    attachmentFormat: doc.attachmentFormat ?? undefined,
    biginRecordId: doc.biginRecordId ?? undefined,
    biginModule: doc.biginModule ?? undefined,
    errorMessage: doc.errorMessage ?? undefined,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    pdfPath: doc.pdfPath ?? undefined,
    rawText: doc.rawText ?? undefined,
    rawJson: doc.rawJson ?? undefined,
  };
}

function toAttempt(reportId: string, sub: ReportDoc['attempts'][number]): SyncAttempt {
  return {
    id: String(sub._id),
    reportId,
    status: sub.status as SyncAttemptStatus,
    detail: sub.detail ?? undefined,
    createdAt: (sub.createdAt ?? new Date()).toISOString(),
  };
}

export class MongoReportRepository implements ReportRepository {
  async existsByMessageId(messageId: string): Promise<boolean> {
    return (await ReportModel.exists({ messageId })) !== null;
  }

  async create(data: CreateReportData): Promise<ReportRecord> {
    const doc = await ReportModel.create({
      messageId: data.messageId,
      source: data.source,
      status: data.status,
      receivedAt: data.receivedAt,
      subject: data.subject,
      fromAddress: data.fromAddress,
      siteName: data.fields.siteName,
      clientName: data.fields.clientName,
      routeStarAccountNumber: data.fields.routeStarAccountNumber,
      auditType: data.fields.auditType,
      auditDate: parseAuditDate(data.fields.auditDate),
      score: data.fields.score,
      maxScore: data.fields.maxScore,
      scorePercent: data.fields.scorePercent,
      auditor: data.fields.auditor,
      summary: data.fields.summary,
      rawJson: data.rawJson,
      rawText: data.rawText,
      pdfPath: data.pdfPath,
      attachmentName: data.attachmentName,
      attachmentFormat: data.attachmentFormat,
    });
    return toRecord(doc);
  }

  async findById(id: string): Promise<ReportRecord | null> {
    if (!isValidObjectId(id)) return null;
    const doc = await ReportModel.findById(id);
    return doc ? toRecord(doc) : null;
  }

  async list(query: ListReportsQuery = {}): Promise<Paginated<ReportRecord>> {
    const filter: Record<string, unknown> = {};
    if (query.status) filter.status = query.status;
    const term = query.search?.trim();
    if (term) {
      const rx = new RegExp(escapeRegex(term), 'i');
      filter.$or = [{ subject: rx }, { siteName: rx }, { fromAddress: rx }, { clientName: rx }];
    }
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, query.pageSize ?? 15));
    const [docs, total] = await Promise.all([
      ReportModel.find(filter)
        .sort({ receivedAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize),
      ReportModel.countDocuments(filter),
    ]);
    return { items: docs.map(toRecord), total };
  }

  async listSyncableIds(status: ReportStatus | ReportStatus[]): Promise<string[]> {
    const filter = { status: Array.isArray(status) ? { $in: status } : status };
    const docs = await ReportModel.find(filter).sort({ receivedAt: 1 }).select('_id').lean();
    return (docs as Array<{ _id: unknown }>).map((d) => String(d._id));
  }

  async listByCnr(cnr: string): Promise<ReportRecord[]> {
    const docs = await ReportModel.find({ routeStarAccountNumber: cnr }).sort({ receivedAt: -1 });
    return docs.map(toRecord);
  }

  async siteSummaries(query: ListReportsQuery = {}): Promise<Paginated<SiteAggregate>> {
    const match: Record<string, unknown> = { routeStarAccountNumber: { $nin: [null, ''] } };
    const term = query.search?.trim();
    if (term) {
      const rx = new RegExp(escapeRegex(term), 'i');
      match.$or = [{ routeStarAccountNumber: rx }, { subject: rx }, { siteName: rx }];
    }
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, query.pageSize ?? 15));

    const [facet] = await ReportModel.aggregate<{
      items: Array<Record<string, unknown>>;
      total: Array<{ n: number }>;
    }>([
      { $match: match },
      { $sort: { receivedAt: 1 } },
      {
        $group: {
          _id: '$routeStarAccountNumber',
          count: { $sum: 1 },
          avgScore: { $avg: '$scorePercent' },
          lastAuditAt: { $last: '$receivedAt' },
          lastStatus: { $last: '$status' },
          subject: { $last: '$subject' },
          syncedCount: { $sum: { $cond: [{ $eq: ['$status', 'synced'] }, 1, 0] } },
        },
      },
      { $sort: { lastAuditAt: -1 } },
      {
        $facet: {
          items: [{ $skip: (page - 1) * pageSize }, { $limit: pageSize }],
          total: [{ $count: 'n' }],
        },
      },
    ]);

    const rows = facet?.items ?? [];
    const total = facet?.total?.[0]?.n ?? 0;
    const items: SiteAggregate[] = rows.map((g) => ({
      cnr: String(g._id),
      subject: (g.subject as string) || undefined,
      count: g.count as number,
      avgScore: g.avgScore != null ? Math.round(g.avgScore as number) : null,
      lastAuditAt: (g.lastAuditAt as Date).toISOString(),
      lastStatus: g.lastStatus as ReportStatus,
      syncedCount: g.syncedCount as number,
    }));
    return { items, total };
  }

  async unmatchedAccountNumbers(
    page = 1,
    pageSize = 15,
  ): Promise<Paginated<{ cnr: string; count: number }>> {
    const p = Math.max(1, page);
    const size = Math.min(200, Math.max(1, pageSize));
    const [facet] = await ReportModel.aggregate<{
      items: Array<{ _id: string; count: number }>;
      total: Array<{ n: number }>;
    }>([
      { $match: { status: 'unmatched', routeStarAccountNumber: { $nin: [null, ''] } } },
      { $group: { _id: '$routeStarAccountNumber', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      {
        $facet: {
          items: [{ $skip: (p - 1) * size }, { $limit: size }],
          total: [{ $count: 'n' }],
        },
      },
    ]);
    const items = (facet?.items ?? []).map((g) => ({ cnr: String(g._id), count: g.count }));
    return { items, total: facet?.total?.[0]?.n ?? 0 };
  }

  async unmatchedCnrCount(): Promise<number> {
    const res = await ReportModel.aggregate<{ n: number }>([
      { $match: { status: 'unmatched', routeStarAccountNumber: { $nin: [null, ''] } } },
      { $group: { _id: '$routeStarAccountNumber' } },
      { $count: 'n' },
    ]);
    return res[0]?.n ?? 0;
  }

  async counts(): Promise<Record<ReportStatus, number>> {
    const grouped = await ReportModel.aggregate<{ _id: string; count: number }>([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const counts = Object.fromEntries(REPORT_STATUSES.map((s) => [s, 0])) as Record<
      ReportStatus,
      number
    >;
    for (const g of grouped) {
      if (g._id in counts) counts[g._id as ReportStatus] = g.count;
    }
    return counts;
  }

  async updateFields(id: string, fields: ParsedAuditFields): Promise<ReportRecord> {
    const doc = await ReportModel.findByIdAndUpdate(
      id,
      {
        siteName: fields.siteName,
        clientName: fields.clientName,
        routeStarAccountNumber: fields.routeStarAccountNumber,
        auditType: fields.auditType,
        auditDate: parseAuditDate(fields.auditDate),
        score: fields.score,
        maxScore: fields.maxScore,
        scorePercent: fields.scorePercent,
        auditor: fields.auditor,
        summary: fields.summary,
      },
      { new: true },
    );
    if (!doc) throw new NotFoundError(`Report ${id} not found`);
    return toRecord(doc);
  }

  async setRouteStarAccountNumber(id: string, value: string): Promise<void> {
    await ReportModel.findByIdAndUpdate(id, { routeStarAccountNumber: value });
  }

  async clearStoredFile(id: string): Promise<void> {
    await ReportModel.findByIdAndUpdate(id, { $unset: { pdfPath: '' } });
  }

  async setStatus(id: string, status: ReportStatus, extra?: SetStatusExtra): Promise<ReportRecord> {
    const update: Record<string, unknown> = { status };
    if (extra?.errorMessage !== undefined) update.errorMessage = extra.errorMessage;
    if (extra?.biginRecordId !== undefined) update.biginRecordId = extra.biginRecordId;
    if (extra?.biginModule !== undefined) update.biginModule = extra.biginModule;

    const doc = await ReportModel.findByIdAndUpdate(id, update, { new: true });
    if (!doc) throw new NotFoundError(`Report ${id} not found`);
    return toRecord(doc);
  }

  async addAttempt(reportId: string, status: SyncAttemptStatus, detail?: string): Promise<void> {
    await ReportModel.findByIdAndUpdate(reportId, {
      $push: { attempts: { status, detail, createdAt: new Date() } },
    });
  }

  async listAttempts(reportId: string): Promise<SyncAttempt[]> {
    if (!isValidObjectId(reportId)) return [];
    const doc = await ReportModel.findById(reportId).select('attempts');
    if (!doc) return [];
    return [...doc.attempts]
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))
      .map((sub) => toAttempt(reportId, sub));
  }

  async stats(): Promise<ReportStats> {
    const counts = await this.counts();
    const docs = (await ReportModel.find(
      {},
      'status scorePercent siteName subject receivedAt',
    ).lean()) as unknown as Array<Record<string, unknown>>;

    const total = docs.length;
    const scoredDocs = docs.filter((d) => typeof d.scorePercent === 'number');
    const scored = scoredDocs.length;
    const avgScore = scored
      ? Math.round(scoredDocs.reduce((s, d) => s + (d.scorePercent as number), 0) / scored)
      : null;

    const buckets = [
      { label: '0–49%', min: 0, max: 49, count: 0 },
      { label: '50–69%', min: 50, max: 69, count: 0 },
      { label: '70–89%', min: 70, max: 89, count: 0 },
      { label: '90–100%', min: 90, max: 100, count: 0 },
    ];
    for (const d of scoredDocs) {
      const p = d.scorePercent as number;
      const bucket = buckets.find((b) => p >= b.min && p <= b.max);
      if (bucket) bucket.count++;
    }

    const bySite = new Map<string, { count: number; sum: number; scored: number }>();
    for (const d of docs) {
      const name = (d.siteName as string) || (d.subject as string) || '(untitled)';
      const e = bySite.get(name) ?? { count: 0, sum: 0, scored: 0 };
      e.count++;
      if (typeof d.scorePercent === 'number') {
        e.sum += d.scorePercent;
        e.scored++;
      }
      bySite.set(name, e);
    }
    const topSites = [...bySite.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 8)
      .map(([name, e]) => ({
        name,
        count: e.count,
        avgScore: e.scored ? Math.round(e.sum / e.scored) : null,
      }));

    const synced = counts.synced ?? 0;
    const failed = counts.failed ?? 0;
    const syncSuccessRate =
      synced + failed > 0 ? Math.round((synced / (synced + failed)) * 100) : null;

    const monthlyMap = new Map<string, number>();
    for (const d of docs) {
      const raw = d.receivedAt;
      const dt = raw instanceof Date ? raw : new Date(String(raw));
      if (Number.isNaN(dt.getTime())) continue;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      monthlyMap.set(key, (monthlyMap.get(key) ?? 0) + 1);
    }
    const monthly = [...monthlyMap.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6)
      .map(([month, count]) => ({ month, count }));

    return {
      total,
      scored,
      avgScore,
      syncSuccessRate,
      counts,
      scoreBuckets: buckets.map(({ label, count }) => ({ label, count })),
      topSites,
      monthly,
    };
  }

  async activityPage(page = 1, pageSize = 15): Promise<Paginated<ActivityItem>> {
    const p = Math.max(1, page);
    const size = Math.min(200, Math.max(1, pageSize));
    const [facet] = await ReportModel.aggregate<{
      items: Array<Record<string, unknown>>;
      total: Array<{ n: number }>;
    }>([
      { $match: { 'attempts.0': { $exists: true } } },
      { $unwind: '$attempts' },
      { $sort: { 'attempts.createdAt': -1 } },
      {
        $facet: {
          items: [
            { $skip: (p - 1) * size },
            { $limit: size },
            {
              $project: {
                _id: 0,
                id: { $toString: '$attempts._id' },
                reportId: { $toString: '$_id' },
                reportTitle: { $ifNull: ['$siteName', { $ifNull: ['$subject', '(untitled)'] }] },
                status: '$attempts.status',
                detail: '$attempts.detail',
                createdAt: '$attempts.createdAt',
              },
            },
          ],
          total: [{ $count: 'n' }],
        },
      },
    ]);

    const rows = facet?.items ?? [];
    const total = facet?.total?.[0]?.n ?? 0;
    const items: ActivityItem[] = rows.map((r) => {
      const created = r.createdAt instanceof Date ? r.createdAt : new Date(String(r.createdAt));
      return {
        id: String(r.id ?? ''),
        reportId: String(r.reportId ?? ''),
        reportTitle: String(r.reportTitle ?? '(untitled)'),
        status: (r.status as SyncAttemptStatus) ?? 'failed',
        detail: (r.detail as string) || undefined,
        createdAt: Number.isNaN(created.getTime()) ? new Date(0).toISOString() : created.toISOString(),
      };
    });
    return { items, total };
  }
}
