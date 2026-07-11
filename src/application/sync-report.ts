import type { BiginRecordRef, SyncResult } from '@shared';
import { buildRecordTitle, extractAccountNumber, isSyncable, toAuditReport } from '../domain/audit';
import type {
  CompanyStore,
  CrmClient,
  FileStorage,
  ReportRecord,
  ReportRepository,
} from '../domain/ports';
import { NotFoundError } from '../lib/errors';
import { stripHtml } from '../lib/html';
import type { Logger } from '../lib/logger';

function sanitizeFilename(name: string): string {
  return name.replace(/[^\w.\- ]+/g, '_').slice(0, 80).trim() || 'audit-report';
}

function pdfFilename(report: ReportRecord): string {
  const parts = [sanitizeFilename(report.siteName || report.subject || 'audit-report')];
  if (report.routeStarAccountNumber) parts.push(report.routeStarAccountNumber);
  parts.push(report.id);
  return `${parts.join('-')}.pdf`;
}

function emailBody(report: ReportRecord): string {
  if (report.rawJson) {
    try {
      const raw = JSON.parse(report.rawJson) as { body?: unknown };
      if (typeof raw.body === 'string' && raw.body.trim()) return stripHtml(raw.body).trim();
    } catch {
    }
  }
  return stripHtml(report.summary || report.rawText || '').trim();
}

export class SyncReport {
  constructor(
    private readonly repo: ReportRepository,
    private readonly crm: CrmClient,
    private readonly storage: FileStorage,
    private readonly companies: CompanyStore,
    private readonly logger: Logger,
  ) {}

  async run(id: string): Promise<SyncResult> {
    const report = await this.repo.findById(id);
    if (!report) throw new NotFoundError(`Report ${id} not found`);

    if (!isSyncable(report.status)) {
      return {
        report: toAuditReport(report),
        ok: false,
        message: `Report is ${report.status}; not syncable.`,
      };
    }

    let cnr = report.routeStarAccountNumber?.trim();
    if (!cnr) {
      cnr = extractAccountNumber(`${report.subject ?? ''}\n${report.rawText ?? ''}`);
      if (cnr) {
        await this.repo.setRouteStarAccountNumber(id, cnr);
        report.routeStarAccountNumber = cnr;
      }
    }

    if (!cnr) {
      await this.discardStoredFile(report);
      const updated =
        report.status === 'skipped'
          ? report
          : await this.repo.setStatus(id, 'skipped', {
              errorMessage: 'No RouteStar account number (CNR) in the email — nothing to sync.',
            });
      return { report: toAuditReport(updated), ok: false, message: 'No CNR — skipped' };
    }

    const match = await this.resolveCompany(cnr);
    if (!match) {
      const updated = await this.repo.setStatus(id, 'unmatched', {
        errorMessage: `No Bigin company has RouteStar account ${cnr}. Add it in Bigin — it will sync automatically on the next check.`,
      });
      this.logger.info({ id, cnr }, 'no Bigin company matched CNR; awaiting company (will retry)');
      return { report: toAuditReport(updated), ok: false, message: `No company for ${cnr}` };
    }

    const { ref: company, label } = match;
    await this.repo.setStatus(id, 'syncing', { errorMessage: null });

    try {
      const hasPdf = Boolean(report.pdfPath && (await this.storage.exists(report.pdfPath)));
      const filename = pdfFilename(report);

      const title = report.subject || buildRecordTitle(report);
      const from = report.fromAddress ? `From: ${report.fromAddress}\n\n` : '';
      const attachmentLine = hasPdf ? `\n\nAttachment: ${filename}` : '';
      const content = `${(from + emailBody(report)).trim() || title}${attachmentLine}`;

      await this.crm.addNote(company, { title, content });

      if (hasPdf && report.pdfPath) {
        const bytes = await this.storage.read(report.pdfPath);
        await this.crm.attachFile(company, { filename, content: bytes });
      }

      const updated = await this.repo.setStatus(id, 'synced', {
        biginRecordId: company.recordId,
        biginModule: company.module,
        errorMessage: null,
      });
      await this.repo.addAttempt(id, 'success', `${company.module}/${company.recordId} (${label})`);
      await this.discardStoredFile(report);
      this.logger.info(
        { id, company, filename },
        'report synced to Bigin (company note + attachment)',
      );
      return { report: toAuditReport(updated), ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const failed = await this.repo.setStatus(id, 'failed', { errorMessage: message });
      await this.repo.addAttempt(id, 'failed', message);
      this.logger.error({ id, err: message }, 'report sync failed');
      return { report: toAuditReport(failed), ok: false, message };
    }
  }

  private async resolveCompany(
    cnr: string,
  ): Promise<{ ref: BiginRecordRef; label: string } | null> {
    const local = await this.companies.findByAccountNumber(cnr);
    if (local) return { ref: this.crm.companyRef(local.biginId), label: `${local.name} · ${cnr}` };

    const remote = await this.crm.findCompanyByAccountNumber(cnr);
    if (remote) return { ref: remote, label: `RouteStar ${cnr}` };

    return null;
  }

  private async discardStoredFile(report: ReportRecord): Promise<void> {
    if (!report.pdfPath) return;
    try {
      await this.storage.delete(report.pdfPath);
    } catch (err) {
      this.logger.warn(
        { id: report.id, err: err instanceof Error ? err.message : String(err) },
        'could not delete stored attachment',
      );
    }
    await this.repo.clearStoredFile(report.id);
    report.pdfPath = undefined;
  }
}
