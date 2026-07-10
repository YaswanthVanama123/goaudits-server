import type { CompanyStore, CrmClient } from '../domain/ports';
import type { Logger } from '../lib/logger';

export interface CompanySyncResult {
  fetched: number;
  created: number;
  updated: number;
  errors: number;
}

export class SyncCompanies {
  constructor(
    private readonly crm: CrmClient,
    private readonly store: CompanyStore,
    private readonly logger: Logger,
  ) {}

  async run(): Promise<CompanySyncResult> {
    const companies = await this.crm.listCompanies();
    const res = await this.store.upsertMany(companies);
    const result = {
      fetched: companies.length,
      created: res.created,
      updated: res.updated,
      errors: res.errors,
    };
    this.logger.info(result, 'bigin companies synced');
    return result;
  }
}
