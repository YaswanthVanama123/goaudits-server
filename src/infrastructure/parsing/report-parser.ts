import * as cheerio from 'cheerio';
import type { EmailAttachment, ParsedReport, ReportParser, RawEmail } from '../../domain/ports';
import { stripHtml } from '../../lib/html';
import { extractAuditFields } from './extractors';
import { extractPdfText } from './pdf';

function isPdf(a: EmailAttachment): boolean {
  return (
    a.contentType?.toLowerCase().includes('pdf') ||
    (a.filename?.toLowerCase().endsWith('.pdf') ?? false)
  );
}

function htmlToText(html: string): string {
  const $ = cheerio.load(html);
  $('style, script').remove();
  const body = $('body').text() || $.root().text();
  return body.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

export class DefaultReportParser implements ReportParser {
  async parse(email: RawEmail): Promise<ParsedReport> {
    const pdf = email.attachments.find(isPdf);
    const pdfText = pdf ? await extractPdfText(pdf.content) : '';

    const bodyText = stripHtml(
      email.text?.trim() || (email.html ? htmlToText(email.html) : '') || '',
    );

    const rawText = [pdfText, bodyText].filter(Boolean).join('\n\n---\n\n');
    const fields = extractAuditFields(rawText, { subject: email.subject });

    return {
      fields,
      rawText,
      raw: {
        subject: email.subject,
        from: email.from,
        body: bodyText,
        hasPdf: Boolean(pdf),
        pdfFilename: pdf?.filename,
        pdfTextLength: pdfText.length,
        bodyTextLength: bodyText.length,
        attachments: email.attachments.map((a) => ({
          filename: a.filename,
          contentType: a.contentType,
          size: a.content.length,
        })),
      },
      pdf,
    };
  }
}
