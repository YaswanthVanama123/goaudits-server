import { IngestReports } from './application/ingest-reports';
import { AuthService } from './application/auth-service';
import { DataQualityService } from './application/data-quality-service';
import { ReportService } from './application/report-service';
import { RunLock } from './application/run-lock';
import { SiteService } from './application/site-service';
import { SyncCompanies } from './application/sync-companies';
import { SyncCustomers } from './application/sync-customers';
import { SyncPending } from './application/sync-pending';
import { SyncReport } from './application/sync-report';
import { biginConfigured, env, imapConfigured, storageDir } from './config/env';
import type {
  CompanyStore,
  CrmClient,
  CustomerSource,
  CustomerStore,
  FileStorage,
  LocationDirectory,
  MailSource,
  ReportRepository,
  RunLogStore,
} from './domain/ports';
import { BiginClient } from './infrastructure/crm/bigin-client';
import { MongoBiginTokenStore } from './infrastructure/crm/bigin-token-store';
import { MongoCompanyStore } from './infrastructure/db/company-store';
import { MongoCustomerStore } from './infrastructure/db/customer-store';
import { MongoMailSyncStateStore } from './infrastructure/db/mail-sync-state-store';
import { MongoReportRepository } from './infrastructure/db/report-repository';
import { MongoRunLogStore } from './infrastructure/db/run-log-store';
import { MongoUserStore } from './infrastructure/db/user-store';
import { MongoLocationDirectory } from './infrastructure/db/reference-directory';
import { ImapMailSource } from './infrastructure/mail/imap-mail-source';
import { DefaultReportParser } from './infrastructure/parsing/report-parser';
import { RouteStarScraper } from './infrastructure/scraping/routestar-scraper';
import { LocalFileStorage } from './infrastructure/storage/file-storage';
import { logger } from './lib/logger';

export interface Container {
  repo: ReportRepository;
  storage: FileStorage;
  mailSource: MailSource;
  crm: CrmClient;
  directory: LocationDirectory;
  customers: CustomerStore;
  customerSource: CustomerSource;
  syncCustomers: SyncCustomers;
  companies: CompanyStore;
  syncCompanies: SyncCompanies;
  reportService: ReportService;
  syncReport: SyncReport;
  syncPending: SyncPending;
  ingestReports: IngestReports;
  siteService: SiteService;
  dataQuality: DataQualityService;
  runLog: RunLogStore;
  runLock: RunLock;
  authService: AuthService;
  logger: typeof logger;
}

export function buildContainer(): Container {
  const repo = new MongoReportRepository();
  const storage = new LocalFileStorage(storageDir);
  const parser = new DefaultReportParser();
  const directory = new MongoLocationDirectory();
  const customers = new MongoCustomerStore();
  const companies = new MongoCompanyStore();

  const mailSource = new ImapMailSource(
    {
      host: env.IMAP_HOST,
      port: env.IMAP_PORT,
      secure: env.IMAP_SECURE,
      user: env.IMAP_USER,
      password: env.IMAP_PASSWORD,
      mailbox: env.IMAP_MAILBOX,
      allowInvalidCert: env.IMAP_ALLOW_INVALID_CERT,
      fromFilter: env.GOAUDITS_FROM_FILTER || undefined,
      fromAddress: env.GOAUDITS_FROM_ADDRESS || undefined,
      subjectFilter: env.GOAUDITS_SUBJECT_FILTER || undefined,
      configured: imapConfigured,
    },
    logger,
  );

  const crm = new BiginClient(
    {
      accountsDomain: env.ZOHO_ACCOUNTS_DOMAIN,
      apiDomain: env.ZOHO_API_DOMAIN,
      clientId: env.BIGIN_CLIENT_ID,
      clientSecret: env.BIGIN_CLIENT_SECRET,
      refreshToken: env.BIGIN_REFRESH_TOKEN,
      pipelineModule: env.BIGIN_PIPELINE_MODULE,
      companyModule: env.BIGIN_COMPANY_MODULE,
      contactModule: env.BIGIN_CONTACT_MODULE,
      defaultPipeline: env.BIGIN_DEFAULT_PIPELINE || undefined,
      defaultStage: env.BIGIN_DEFAULT_STAGE || undefined,
      configured: biginConfigured,
    },
    new MongoBiginTokenStore(),
    logger,
  );

  const customerSource = new RouteStarScraper(
    {
      baseUrl: env.ROUTESTAR_BASE_URL,
      username: env.ROUTESTAR_USERNAME,
      password: env.ROUTESTAR_PASSWORD,
      headless: env.PUPPETEER_HEADLESS,
    },
    logger,
  );
  const syncCustomers = new SyncCustomers(customerSource, customers, logger);
  const syncCompanies = new SyncCompanies(crm, companies, logger);

  const syncReport = new SyncReport(repo, crm, storage, companies, logger);
  const syncPending = new SyncPending(repo, syncReport, logger);
  const ingestReports = new IngestReports(
    mailSource,
    parser,
    repo,
    storage,
    syncPending,
    new MongoMailSyncStateStore(),
    logger,
    { autoSync: env.AUTO_SYNC, mailbox: env.IMAP_MAILBOX },
  );
  const reportService = new ReportService(repo);
  const siteService = new SiteService(repo, companies);
  const dataQuality = new DataQualityService(repo, companies);
  const runLog = new MongoRunLogStore();
  const runLock = new RunLock();
  const authService = new AuthService(new MongoUserStore(), {
    secret: env.AUTH_SECRET,
    ttlSeconds: env.AUTH_TOKEN_TTL_HOURS * 3600,
  });

  return {
    repo,
    storage,
    mailSource,
    crm,
    directory,
    customers,
    customerSource,
    syncCustomers,
    companies,
    syncCompanies,
    reportService,
    syncReport,
    syncPending,
    ingestReports,
    siteService,
    dataQuality,
    runLog,
    runLock,
    authService,
    logger,
  };
}
