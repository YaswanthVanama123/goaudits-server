import { createHash } from 'node:crypto';
import type { IngestResult } from '@shared';
import type {
  FileStorage,
  MailSource,
  MailSyncStateStore,
  RawEmail,
  ReportParser,
  ReportRepository,
} from '../domain/ports';
import type { Logger } from '../lib/logger';
import type { SyncPending } from './sync-pending';

function pdfKey(messageId: string): string {
  const hash = createHash('sha1').update(messageId).digest('hex');
  return `reports/${hash}.pdf`;
}

function attachmentFormatOf(filename?: string, contentType?: string): string {
  const ext = filename?.split('.').pop()?.toLowerCase();
  const ct = contentType?.toLowerCase() ?? '';
  if (ext === 'pdf' || ct.includes('pdf')) return 'pdf';
  if (ext === 'doc' || ext === 'docx' || ct.includes('word')) return 'word';
  return ext || 'file';
}

export class IngestReports {
  constructor(
    private readonly mail: MailSource,
    private readonly parser: ReportParser,
    private readonly repo: ReportRepository,
    private readonly storage: FileStorage,
    private readonly syncPending: SyncPending,
    private readonly mailState: MailSyncStateStore,
    private readonly logger: Logger,
    private readonly opts: { autoSync: boolean; mailbox: string },
  ) {}

  async run(
    { limit, full = false }: { limit?: number; full?: boolean } = {},
  ): Promise<IngestResult> {
    const result: IngestResult = { fetched: 0, created: 0, skipped: 0, autoSynced: 0, errors: [] };
    const state = full ? null : await this.mailState.get(this.opts.mailbox);

    const onEmail = async (email: RawEmail): Promise<void> => {
      try {
        if (await this.repo.existsByMessageId(email.messageId)) {
          result.skipped++;
          return;
        }
        const parsed = await this.parser.parse(email);

        let pdfPath: string | undefined;
        let attachmentName: string | undefined;
        let attachmentFormat: string | undefined;
        if (parsed.pdf) {
          pdfPath = await this.storage.save(pdfKey(email.messageId), parsed.pdf.content);
          attachmentName = parsed.pdf.filename || `${email.subject ?? 'report'}.pdf`;
          attachmentFormat = attachmentFormatOf(parsed.pdf.filename, parsed.pdf.contentType);
        }

        const created = await this.repo.create({
          messageId: email.messageId,
          source: 'goaudits-email',
          status: 'queued',
          receivedAt: email.receivedAt,
          subject: email.subject,
          fromAddress: email.from,
          fields: parsed.fields,
          rawJson: JSON.stringify(parsed.raw),
          rawText: parsed.rawText,
          pdfPath,
          attachmentName,
          attachmentFormat,
        });
        result.created++;
        this.logger.info({ id: created.id, subject: email.subject }, 'report staged');
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.error({ messageId: email.messageId, err: message }, 'failed to ingest email');
        result.errors.push(`${email.messageId}: ${message}`);
      }
    };

    const { uidValidity, lastUid, fetched } = await this.mail.fetchNewReports(onEmail, {
      limit,
      sinceUid: state?.lastUid,
      uidValidity: state?.uidValidity,
    });
    result.fetched = fetched;

    if (lastUid !== undefined) {
      await this.mailState.set(this.opts.mailbox, { uidValidity, lastUid });
    }

    if (this.opts.autoSync) {
      const sync = await this.syncPending.run();
      result.autoSynced = sync.synced;
      result.errors.push(...sync.errors);
    }

    this.logger.info(result, 'ingest run complete');
    return result;
  }
}
