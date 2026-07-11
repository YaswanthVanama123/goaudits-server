import type { DataQualityResponse, MissingCnrResponse, UnmatchedCnrResponse } from '@shared';
import type { CompanyStore, ReportRepository } from '../domain/ports';

export class DataQualityService {
  constructor(
    private readonly repo: ReportRepository,
    private readonly companies: CompanyStore,
  ) {}

  async summary(): Promise<DataQualityResponse> {
    const [companiesTotal, duplicateCnrs, missingCount, unmatchedCount] = await Promise.all([
      this.companies.count(),
      this.companies.duplicateAccountNumbers(),
      this.companies.missingCnrCount(),
      this.repo.unmatchedCnrCount(),
    ]);
    return { companiesTotal, duplicateCnrs, missingCount, unmatchedCount };
  }

  async missing(page: number, pageSize: number): Promise<MissingCnrResponse> {
    const { items, total } = await this.companies.companiesMissingCnr(page, pageSize);
    return { items, total, page, pageSize };
  }

  async unmatched(page: number, pageSize: number): Promise<UnmatchedCnrResponse> {
    const { items, total } = await this.repo.unmatchedAccountNumbers(page, pageSize);
    return { items, total, page, pageSize };
  }
}
