import type { SiteDetailResponse, SiteSummary, SitesResponse } from '@shared';
import { toAuditReport } from '../domain/audit';
import type { CompanyStore, ListReportsQuery, ReportRepository } from '../domain/ports';

function deriveName(subject?: string): string | undefined {
  if (!subject) return undefined;
  const m = subject.match(/results?\s+for\s+(.+?)\s*[-–]\s*score/i);
  return (m ? m[1].trim() : subject.trim()).slice(0, 80) || undefined;
}

export class SiteService {
  constructor(
    private readonly repo: ReportRepository,
    private readonly companies: CompanyStore,
  ) {}

  async list(query: ListReportsQuery): Promise<SitesResponse> {
    const { items, total } = await this.repo.siteSummaries(query);
    const index = await this.companies.accountNumberIndex();
    const summaries: SiteSummary[] = items.map((s) => ({
      cnr: s.cnr,
      name: index.get(s.cnr)?.name ?? deriveName(s.subject),
      count: s.count,
      avgScore: s.avgScore,
      lastAuditAt: s.lastAuditAt,
      lastStatus: s.lastStatus,
      syncedCount: s.syncedCount,
    }));
    return { items: summaries, total, page: query.page ?? 1, pageSize: query.pageSize ?? 25 };
  }

  async detail(cnr: string): Promise<SiteDetailResponse> {
    const records = await this.repo.listByCnr(cnr);
    const company = await this.companies.findByAccountNumber(cnr);
    return {
      cnr,
      name: company?.name ?? deriveName(records[0]?.subject),
      company: company
        ? { biginId: company.biginId, name: company.name, accountNumber: company.accountNumber }
        : null,
      reports: records.map(toAuditReport),
    };
  }
}
