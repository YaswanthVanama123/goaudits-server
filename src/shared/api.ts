import type { AuditReport, ParsedAuditFields, ReportStatus, SyncAttempt, SyncAttemptStatus } from './audit';
import type { BiginConnectionStatus } from './bigin';

export interface ListReportsResponse {
  reports: AuditReport[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<ReportStatus, number>;
}

export interface ReportDetailResponse {
  report: AuditReport;
  attempts: SyncAttempt[];
  rawText?: string;
  emailBody?: string;
}

export interface IngestResult {
  fetched: number;
  created: number;
  skipped: number;
  autoSynced: number;
  errors: string[];
}

export interface SyncPendingResult {
  processed: number;
  synced: number;
  unmatched: number;
  skipped: number;
  failed: number;
  errors: string[];
}

export type UpdateReportBody = ParsedAuditFields;

export interface SyncResult {
  report: AuditReport;
  ok: boolean;
  message?: string;
}

export interface ReportStats {
  total: number;
  scored: number;
  avgScore: number | null;
  syncSuccessRate: number | null;
  counts: Record<ReportStatus, number>;
  scoreBuckets: Array<{ label: string; count: number }>;
  topSites: Array<{ name: string; count: number; avgScore: number | null }>;
  monthly: Array<{ month: string; count: number }>;
}

export interface ActivityItem {
  id: string;
  reportId: string;
  reportTitle: string;
  status: SyncAttemptStatus;
  detail?: string;
  createdAt: string;
}
export interface ActivityResponse {
  items: ActivityItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AppSettings {
  autoIngest: boolean;
  autoSync: boolean;
  ingestCron: string;
  imap: {
    host: string;
    user: string;
    mailbox: string;
    fromFilter?: string;
    subjectFilter?: string;
    configured: boolean;
  };
  bigin: BiginConnectionStatus;
  routestar: { configured: boolean };
  db: { connected: boolean };
}

export interface HealthResponse {
  status: 'ok';
  uptimeSeconds: number;
  version: string;
}

export interface ApiError {
  error: string;
  detail?: string;
}

export interface SiteSummary {
  cnr: string;
  name?: string;
  count: number;
  avgScore: number | null;
  lastAuditAt: string;
  lastStatus: ReportStatus;
  syncedCount: number;
}
export interface SitesResponse {
  items: SiteSummary[];
  total: number;
  page: number;
  pageSize: number;
}
export interface SiteDetailResponse {
  cnr: string;
  name?: string;
  company: { biginId: string; name: string; accountNumber?: string } | null;
  reports: AuditReport[];
}

export interface DuplicateCnr {
  accountNumber: string;
  companies: Array<{ biginId: string; name: string }>;
}
export interface UnmatchedCnr {
  cnr: string;
  count: number;
}
export interface DataQualityResponse {
  companiesTotal: number;
  duplicateCnrs: DuplicateCnr[];
  companiesMissingCnr: Array<{ biginId: string; name: string }>;
  unmatchedCnrs: UnmatchedCnr[];
}

export type RunKind = 'scheduled' | 'fetch' | 'sync';
export interface RunLogEntry {
  id: string;
  kind: RunKind;
  at: string;
  fetched?: number;
  created?: number;
  synced?: number;
  unmatched?: number;
  skipped?: number;
  failed?: number;
  errorCount?: number;
}
export interface AutomationResponse {
  ingestCron: string;
  autoIngest: boolean;
  autoSync: boolean;
  runs: RunLogEntry[];
}

export type UserRole = 'admin' | 'member';
export const USER_ROLES: UserRole[] = ['admin', 'member'];
export interface User {
  id: string;
  username: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  lastLoginAt?: string;
}
export interface LoginResponse {
  token: string;
  user: User;
}
export interface UsersResponse {
  users: User[];
}
