import type {
  ActivityItem,
  AuditReport,
  BiginConnectionStatus,
  BiginRecordRef,
  ParsedAuditFields,
  ReportStats,
  ReportStatus,
  RunKind,
  RunLogEntry,
  SyncAttempt,
  SyncAttemptStatus,
  UserRole,
} from '@shared';


export interface EmailAttachment {
  filename?: string;
  contentType: string;
  content: Buffer;
}

export interface RawEmail {
  messageId: string;
  subject?: string;
  from?: string;
  receivedAt: Date;
  text?: string;
  html?: string;
  attachments: EmailAttachment[];
}

export interface FetchReportsOptions {
  limit?: number;
  sinceUid?: number;
  uidValidity?: string;
}

export interface FetchReportsResult {
  fetched: number;
  uidValidity?: string;
  lastUid?: number;
}

export interface MailSource {
  fetchNewReports(
    onEmail: (email: RawEmail) => Promise<void>,
    opts?: FetchReportsOptions,
  ): Promise<FetchReportsResult>;
  verifyConnection(): Promise<{ ok: boolean; message?: string }>;
}


export interface ParsedReport {
  fields: ParsedAuditFields;
  rawText: string;
  raw: Record<string, unknown>;
  pdf?: EmailAttachment;
}

export interface ReportParser {
  parse(email: RawEmail): Promise<ParsedReport>;
}


export interface BiginCompany {
  biginId: string;
  name: string;
  accountNumber?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
}

export interface CrmClient {
  findOrCreateCompany(name: string): Promise<BiginRecordRef>;
  companyRef(biginId: string): BiginRecordRef;
  findCompanyByAccountNumber(accountNumber: string): Promise<BiginRecordRef | null>;
  addNote(ref: BiginRecordRef, note: { title: string; content: string }): Promise<void>;
  attachFile(ref: BiginRecordRef, file: { filename: string; content: Buffer }): Promise<void>;
  listCompanies(): Promise<BiginCompany[]>;
  status(): Promise<BiginConnectionStatus>;
}


export interface FileStorage {
  save(key: string, content: Buffer): Promise<string>;
  read(path: string): Promise<Buffer>;
  exists(path: string): Promise<boolean>;
  delete(path: string): Promise<void>;
}


export type ReportRecord = AuditReport & {
  pdfPath?: string;
  rawText?: string;
  rawJson?: string;
};

export interface CreateReportData {
  messageId: string;
  source: string;
  status: ReportStatus;
  receivedAt: Date;
  subject?: string;
  fromAddress?: string;
  fields: ParsedAuditFields;
  rawJson?: string;
  rawText?: string;
  pdfPath?: string;
  attachmentName?: string;
  attachmentFormat?: string;
}

export interface SetStatusExtra {
  errorMessage?: string | null;
  biginRecordId?: string;
  biginModule?: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
}

export interface ListReportsQuery {
  status?: ReportStatus;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface SiteAggregate {
  cnr: string;
  subject?: string;
  count: number;
  avgScore: number | null;
  lastAuditAt: string;
  lastStatus: ReportStatus;
  syncedCount: number;
}

export interface ReportRepository {
  existsByMessageId(messageId: string): Promise<boolean>;
  create(data: CreateReportData): Promise<ReportRecord>;
  findById(id: string): Promise<ReportRecord | null>;
  list(query?: ListReportsQuery): Promise<Paginated<ReportRecord>>;
  listSyncableIds(status: ReportStatus | ReportStatus[]): Promise<string[]>;
  listByCnr(cnr: string): Promise<ReportRecord[]>;
  siteSummaries(query?: ListReportsQuery): Promise<Paginated<SiteAggregate>>;
  unmatchedAccountNumbers(
    page?: number,
    pageSize?: number,
  ): Promise<Paginated<{ cnr: string; count: number }>>;
  unmatchedCnrCount(): Promise<number>;
  counts(): Promise<Record<ReportStatus, number>>;
  updateFields(id: string, fields: ParsedAuditFields): Promise<ReportRecord>;
  setRouteStarAccountNumber(id: string, value: string): Promise<void>;
  clearStoredFile(id: string): Promise<void>;
  setStatus(id: string, status: ReportStatus, extra?: SetStatusExtra): Promise<ReportRecord>;
  addAttempt(reportId: string, status: SyncAttemptStatus, detail?: string): Promise<void>;
  listAttempts(reportId: string): Promise<SyncAttempt[]>;
  stats(): Promise<ReportStats>;
  activityPage(page?: number, pageSize?: number): Promise<Paginated<ActivityItem>>;
}

export interface MailSyncState {
  uidValidity?: string;
  lastUid?: number;
}

export interface MailSyncStateStore {
  get(mailbox: string): Promise<MailSyncState | null>;
  set(mailbox: string, state: MailSyncState): Promise<void>;
}


export interface LocationRef {
  locationId: string;
  locationName?: string;
  locationCode?: string;
  companyName?: string;
  address?: string;
  toEmail?: string;
  ccEmail?: string;
  bccEmail?: string;
  routeStarCustomerId?: string;
  routeStarCustomerName?: string;
}

export interface CustomerRef {
  customerId: string;
  customerName?: string;
  company?: string;
  email?: string;
  phone?: string;
  accountNumber?: string;
  active?: boolean;
}

export interface LocationDirectory {
  searchLocations(query: string, page?: number, pageSize?: number): Promise<Paginated<LocationRef>>;
  getLocation(locationId: string): Promise<LocationRef | null>;
}


export interface ScrapedCustomer {
  routeStarId: string;
  name?: string;
  address?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  phone?: string;
  email?: string;
  company?: string;
  isActive?: boolean;
  isPaperless?: boolean;
  grouping?: string;
  onRoute?: string;
  createdInRouteStar?: string;
  account?: string;
  salesRep?: string;
  customerType?: string;
  balance?: number;
  detailUrl?: string;
}

export interface CustomerSource {
  readonly configured: boolean;
  fetchCustomers(
    onPage: (customers: ScrapedCustomer[], pageNumber: number) => Promise<void>,
    onProgress?: (percent: number, message: string) => void,
  ): Promise<number>;
}

export interface UpsertResult {
  created: number;
  updated: number;
  errors: number;
}

export interface CustomerStore {
  upsertMany(customers: ScrapedCustomer[]): Promise<UpsertResult>;
  search(query: string, page?: number, pageSize?: number): Promise<Paginated<CustomerRef>>;
  get(routeStarId: string): Promise<CustomerRef | null>;
  lastSyncedAt(): Promise<string | null>;
}

export interface CompanyStore {
  upsertMany(companies: BiginCompany[]): Promise<UpsertResult>;
  search(query: string, page?: number, pageSize?: number): Promise<Paginated<BiginCompany>>;
  findByAccountNumber(accountNumber: string): Promise<BiginCompany | null>;
  count(): Promise<number>;
  duplicateAccountNumbers(): Promise<
    Array<{ accountNumber: string; companies: Array<{ biginId: string; name: string }> }>
  >;
  companiesMissingCnr(
    page?: number,
    pageSize?: number,
  ): Promise<Paginated<{ biginId: string; name: string }>>;
  missingCnrCount(): Promise<number>;
  accountNumberIndex(): Promise<Map<string, { biginId: string; name: string }>>;
  lastSyncedAt(): Promise<string | null>;
}

export type UserRecord = {
  id: string;
  username: string;
  passwordHash: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  lastLoginAt?: string;
};

export interface CreateUserData {
  username: string;
  passwordHash: string;
  role: UserRole;
}

export interface UserStore {
  count(): Promise<number>;
  findByUsername(username: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  create(data: CreateUserData): Promise<UserRecord>;
  list(page?: number, pageSize?: number): Promise<Paginated<UserRecord>>;
  setPassword(id: string, passwordHash: string): Promise<UserRecord | null>;
  setActive(id: string, active: boolean): Promise<UserRecord | null>;
  setLastLogin(id: string, at: Date): Promise<void>;
}

export interface RunLogStore {
  record(kind: RunKind, data: Omit<RunLogEntry, 'id' | 'at' | 'kind'>): Promise<void>;
  recent(limit?: number): Promise<RunLogEntry[]>;
  list(page?: number, pageSize?: number): Promise<Paginated<RunLogEntry>>;
}
