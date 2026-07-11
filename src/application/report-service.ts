import type {
  ActivityResponse,
  AuditReport,
  ListReportsResponse,
  ParsedAuditFields,
  ReportDetailResponse,
  ReportStats,
} from '@shared';
import { toAuditReport } from '../domain/audit';
import type { ListReportsQuery, ReportRecord, ReportRepository } from '../domain/ports';
import { NotFoundError } from '../lib/errors';
import { stripHtml } from '../lib/html';

function emailBodyOf(record: ReportRecord): string | undefined {
  const clean = (v?: string): string | undefined => {
    const s = stripHtml(v ?? '').trim();
    return s || undefined;
  };
  if (record.rawJson) {
    try {
      const raw = JSON.parse(record.rawJson) as { body?: unknown };
      if (typeof raw.body === 'string' && raw.body.trim()) return clean(raw.body);
    } catch {}
  }
  const rt = record.rawText?.trim();
  if (!rt) return undefined;
  const parts = rt.split('\n\n---\n\n');
  return clean(parts[parts.length - 1]);
}

export class ReportService {
  constructor(private readonly repo: ReportRepository) {}

  async list(query: ListReportsQuery): Promise<ListReportsResponse> {
    const { items, total } = await this.repo.list(query);
    const counts = await this.repo.counts();
    return {
      reports: items.map(toAuditReport),
      total,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 15,
      counts,
    };
  }

  async get(id: string): Promise<ReportDetailResponse> {
    const record = await this.repo.findById(id);
    if (!record) throw new NotFoundError(`Report ${id} not found`);
    const attempts = await this.repo.listAttempts(id);
    return {
      report: toAuditReport(record),
      attempts,
      rawText: record.rawText,
      emailBody: emailBodyOf(record),
    };
  }

  stats(): Promise<ReportStats> {
    return this.repo.stats();
  }

  async activity(page = 1, pageSize = 15): Promise<ActivityResponse> {
    const { items, total } = await this.repo.activityPage(page, pageSize);
    return { items, total, page, pageSize };
  }

  async updateFields(id: string, fields: ParsedAuditFields): Promise<AuditReport> {
    await this.requireExisting(id);
    const updated = await this.repo.updateFields(id, fields);
    return toAuditReport(updated);
  }

  async getPdfPath(id: string): Promise<string> {
    const record = await this.repo.findById(id);
    if (!record?.pdfPath) throw new NotFoundError('No PDF stored for this report');
    return record.pdfPath;
  }

  private async requireExisting(id: string) {
    const record = await this.repo.findById(id);
    if (!record) throw new NotFoundError(`Report ${id} not found`);
    return record;
  }
}
