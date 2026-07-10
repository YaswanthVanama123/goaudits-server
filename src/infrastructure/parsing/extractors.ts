import type { ParsedAuditFields } from '@shared';
import { extractAccountNumber } from '../../domain/audit';


function labelValue(text: string, labels: string[]): string | undefined {
  const re = new RegExp(`(?:${labels.join('|')})\\s*[:\\-\\u2013]\\s*([^\\n\\r]+)`, 'i');
  const m = text.match(re);
  const value = m?.[1]?.trim();
  return value ? value.slice(0, 160) : undefined;
}

function normalizeDate(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim();
  const d = new Date(cleaned);
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return undefined;
}

function findDate(text: string): string | undefined {
  const labelled = labelValue(text, ['audit date', 'date of audit', 'inspection date', 'completed on', 'date']);
  const fromLabel = normalizeDate(labelled);
  if (fromLabel) return fromLabel;

  const patterns = [
    /\b(\d{4}-\d{2}-\d{2})\b/,
    /\b(\d{1,2}\/\d{1,2}\/\d{2,4})\b/,
    /\b([A-Z][a-z]+ \d{1,2},? \d{4})\b/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    const iso = normalizeDate(m?.[1]);
    if (iso) return iso;
  }
  return undefined;
}

function findScores(text: string): Pick<ParsedAuditFields, 'score' | 'maxScore' | 'scorePercent'> {
  const out: Pick<ParsedAuditFields, 'score' | 'maxScore' | 'scorePercent'> = {};

  const ratio = text.match(/(\d+(?:\.\d+)?)\s*(?:\/|out of)\s*(\d+(?:\.\d+)?)/i);
  if (ratio) {
    const score = Number(ratio[1]);
    const max = Number(ratio[2]);
    if (!Number.isNaN(score) && !Number.isNaN(max) && max > 0) {
      out.score = score;
      out.maxScore = max;
      out.scorePercent = Math.round((score / max) * 1000) / 10;
    }
  }

  const pct =
    text.match(/score[^\d%]{0,20}(\d{1,3}(?:\.\d+)?)\s*%/i) ??
    text.match(/(\d{1,3}(?:\.\d+)?)\s*%/);
  if (pct && out.scorePercent === undefined) {
    const value = Number(pct[1]);
    if (!Number.isNaN(value) && value <= 100) out.scorePercent = value;
  }

  return out;
}

function buildSummary(text: string): string | undefined {
  const section = labelValue(text, ['summary', 'overview', 'comments', 'notes', 'result']);
  if (section) return section;
  const collapsed = text.replace(/\s+/g, ' ').trim();
  return collapsed ? collapsed.slice(0, 500) : undefined;
}

export function extractAuditFields(
  text: string,
  ctx: { subject?: string } = {},
): ParsedAuditFields {
  const haystack = [ctx.subject, text].filter(Boolean).join('\n');

  const fields: ParsedAuditFields = {
    siteName: labelValue(haystack, ['site', 'location', 'store', 'branch', 'property', 'facility']),
    clientName: labelValue(haystack, ['client', 'customer', 'account', 'company', 'organization', 'organisation']),
    routeStarAccountNumber: extractAccountNumber(haystack),
    auditType: labelValue(haystack, ['audit type', 'inspection type', 'checklist', 'template', 'audit name', 'report type']),
    auditDate: findDate(haystack),
    auditor: labelValue(haystack, ['auditor', 'inspector', 'conducted by', 'completed by', 'performed by', 'inspected by']),
    summary: buildSummary(text),
    ...findScores(haystack),
  };

  for (const key of Object.keys(fields) as (keyof ParsedAuditFields)[]) {
    if (fields[key] === undefined || fields[key] === '') delete fields[key];
  }
  return fields;
}
