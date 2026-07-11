import { ImapFlow } from 'imapflow';
import { type ParsedMail, simpleParser } from 'mailparser';
import type {
  EmailAttachment,
  FetchReportsOptions,
  FetchReportsResult,
  MailSource,
  RawEmail,
} from '../../domain/ports';
import { ConfigError } from '../../lib/errors';
import type { Logger } from '../../lib/logger';

export interface ImapConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  mailbox: string;
  fromFilter?: string;
  fromAddress?: string;
  subjectFilter?: string;
  allowInvalidCert?: boolean;
  configured: boolean;
}

function toRawEmail(parsed: ParsedMail, uid: number, mailbox: string): RawEmail {
  const attachments: EmailAttachment[] = (parsed.attachments ?? []).map((a) => ({
    filename: a.filename ?? undefined,
    contentType: a.contentType,
    content: a.content,
  }));

  return {
    messageId: parsed.messageId ?? `imap:${mailbox}:${uid}`,
    subject: parsed.subject ?? undefined,
    from: parsed.from?.text,
    receivedAt: parsed.date ?? new Date(),
    text: parsed.text ?? undefined,
    html: typeof parsed.html === 'string' ? parsed.html : undefined,
    attachments,
  };
}

export class ImapMailSource implements MailSource {
  constructor(
    private readonly cfg: ImapConfig,
    private readonly logger: Logger,
  ) {}

  private newClient(): ImapFlow {
    return new ImapFlow({
      host: this.cfg.host,
      port: this.cfg.port,
      secure: this.cfg.secure,
      auth: { user: this.cfg.user, pass: this.cfg.password },
      tls: this.cfg.allowInvalidCert ? { rejectUnauthorized: false } : undefined,
      logger: false,
    });
  }

  async verifyConnection(): Promise<{ ok: boolean; message?: string }> {
    if (!this.cfg.configured) return { ok: false, message: 'IMAP is not configured' };
    const client = this.newClient();
    try {
      await client.connect();
      await client.logout();
      return { ok: true };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : String(err) };
    }
  }

  async fetchNewReports(
    onEmail: (email: RawEmail) => Promise<void>,
    opts: FetchReportsOptions = {},
  ): Promise<FetchReportsResult> {
    if (!this.cfg.configured) throw new ConfigError('IMAP is not configured');

    const client = this.newClient();

    await client.connect();
    const lock = await client.getMailboxLock(this.cfg.mailbox);
    try {
      const mb = client.mailbox;
      const uidValidity =
        mb && typeof mb === 'object' && mb.uidValidity != null ? String(mb.uidValidity) : undefined;
      const validityChanged =
        opts.uidValidity != null && uidValidity != null && opts.uidValidity !== uidValidity;
      const sinceUid = validityChanged ? 0 : (opts.sinceUid ?? 0);

      const range = sinceUid > 0 ? `${sinceUid + 1}:*` : '1:*';
      const criteria: Record<string, unknown> = { uid: range };
      if (this.cfg.fromFilter) criteria.from = this.cfg.fromFilter;
      if (this.cfg.subjectFilter) criteria.subject = this.cfg.subjectFilter;

      const found = await client.search(criteria, { uid: true });
      const filtered = (found || []).filter((uid) => uid > sinceUid).sort((a, b) => a - b);
      const candidates = opts.limit ? filtered.slice(0, opts.limit) : filtered;

      const target = this.cfg.fromAddress?.toLowerCase();
      let lastUid = sinceUid;
      let matched = 0;
      let skipped = 0;
      let errored = 0;

      for (const uid of candidates) {
        try {
          const msg = await client.fetchOne(uid, { source: true }, { uid: true });
          if (msg && msg.source) {
            const parsed = await simpleParser(msg.source);
            const addrs = target
              ? (parsed.from?.value ?? []).map((a) => a.address?.toLowerCase()).filter(Boolean)
              : [];
            if (target && !addrs.includes(target)) {
              skipped++;
            } else {
              await onEmail(toRawEmail(parsed, uid, this.cfg.mailbox));
              matched++;
            }
          }
          lastUid = uid;
        } catch (err) {
          errored++;
          this.logger.warn(
            { uid, err: err instanceof Error ? err.message : String(err) },
            'imap fetch/parse failed; will retry next run',
          );
          break;
        }
      }

      this.logger.info(
        {
          sinceUid,
          lastUid,
          uidValidity,
          validityReset: validityChanged,
          candidates: candidates.length,
          matched,
          skipped,
          errored,
        },
        'imap incremental fetch',
      );
      return { fetched: matched, uidValidity, lastUid };
    } finally {
      lock.release();
      await client.logout();
    }
  }
}
