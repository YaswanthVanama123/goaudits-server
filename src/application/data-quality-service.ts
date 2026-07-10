import type { DataQualityResponse } from '@shared';
import type { CompanyStore, ReportRepository } from '../domain/ports';

export class DataQualityService {
  constructor(
    private readonly repo: ReportRepository,
    private readonly companies: CompanyStore,
  ) {}

  async run(): Promise<DataQualityResponse> {
    const [companiesTotal, duplicateCnrs, companiesMissingCnr, unmatchedCnrs] = await Promise.all([
      this.companies.count(),
      this.companies.duplicateAccountNumbers(),
      this.companies.companiesMissingCnr(100),
      this.repo.unmatchedAccountNumbers(),
    ]);
    return { companiesTotal, duplicateCnrs, companiesMissingCnr, unmatchedCnrs };
  }
}
