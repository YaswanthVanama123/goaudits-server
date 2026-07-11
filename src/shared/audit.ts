export type ReportStatus =
  | 'queued'
  | 'syncing'
  | 'synced'
  | 'unmatched'
  | 'failed'
  | 'skipped';

export const REPORT_STATUSES: ReportStatus[] = [
  'queued',
  'syncing',
  'synced',
  'unmatched',
  'failed',
  'skipped',
];

export type SyncAttemptStatus = 'success' | 'failed';

export const SYNC_ATTEMPT_STATUSES: SyncAttemptStatus[] = ['success', 'failed'];

export interface ParsedAuditFields {
  siteName?: string;
  clientName?: string;
  routeStarAccountNumber?: string;
  auditType?: string;
  auditDate?: string;
  score?: number;
  maxScore?: number;
  scorePercent?: number;
  auditor?: string;
  summary?: string;
}

export interface AuditReport extends ParsedAuditFields {
  id: string;
  messageId: string;
  source: string;
  status: ReportStatus;
  receivedAt: string;
  subject?: string;
  fromAddress?: string;
  pdfAvailable: boolean;
  attachmentName?: string;
  attachmentFormat?: string;
  biginRecordId?: string;
  biginModule?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SyncAttempt {
  id: string;
  reportId: string;
  status: SyncAttemptStatus;
  detail?: string;
  createdAt: string;
}
