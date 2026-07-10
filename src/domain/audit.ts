import type { AuditReport, ParsedAuditFields, ReportStatus } from '@shared';
import type { ReportRecord } from './ports';

const SYNCABLE_FROM: ReportStatus[] = ['queued', 'failed', 'unmatched', 'skipped'];

export function isSyncable(status: ReportStatus): boolean {
  return SYNCABLE_FROM.includes(status);
}

export function extractAccountNumber(text: string): string | undefined {
  const m = text.match(/\bCNR[A-Z]*\d{2,}\b/i);
  return m ? m[0].toUpperCase() : undefined;
}

export function buildRecordTitle(fields: ParsedAuditFields): string {
  const site = fields.siteName || fields.clientName || 'Unknown site';
  const date = fields.auditDate || '';
  const kind = fields.auditType ? `${fields.auditType} audit` : 'Audit';
  return [kind, site, date].filter(Boolean).join(' — ');
}

export function toAuditReport(record: ReportRecord): AuditReport {
  const { pdfPath, rawText, rawJson, ...dto } = record;
  void pdfPath;
  void rawText;
  void rawJson;
  return dto;
}
