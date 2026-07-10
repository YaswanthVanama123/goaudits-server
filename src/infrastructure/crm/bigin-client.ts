import type { BiginConnectionStatus, BiginRecordRef } from '@shared';
import type { BiginCompany, CrmClient } from '../../domain/ports';
import { AppError, ConfigError } from '../../lib/errors';
import type { Logger } from '../../lib/logger';
import type { BiginTokenStore } from './bigin-token-store';

export interface BiginConfig {
  accountsDomain: string;
  apiDomain: string;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  pipelineModule: string;
  companyModule: string;
  contactModule: string;
  defaultPipeline?: string;
  defaultStage?: string;
  configured: boolean;
}

interface ZohoRecordResult {
  code: string;
  message?: string;
  status?: string;
  details?: { id?: string };
}
interface ZohoWriteResponse {
  data?: ZohoRecordResult[];
}
interface ZohoSearchResponse {
  data?: Array<{ id: string }>;
}
interface ZohoAccount {
  id: string;
  Account_Name?: string;
  Phone?: string;
  Website?: string;
  Billing_Street?: string;
  [key: string]: unknown;
}
interface ZohoListResponse {
  data?: ZohoAccount[];
  info?: { more_records?: boolean };
}
interface ZohoFieldsResponse {
  fields?: Array<{ api_name?: string; field_label?: string; display_label?: string }>;
}
interface ZohoTokenResponse {
  access_token?: string;
  api_domain?: string;
  expires_in?: number;
  error?: string;
}

const JSON_HEADERS = { 'content-type': 'application/json' };

export class BiginClient implements CrmClient {
  constructor(
    private readonly cfg: BiginConfig,
    private readonly store: BiginTokenStore,
    private readonly logger: Logger,
  ) {}

  private routeStarField?: string | null;


  private async getAccessToken(): Promise<{ token: string; apiDomain: string }> {
    if (!this.cfg.configured) throw new ConfigError('Bigin is not configured');
    const cached = await this.store.get();
    if (
      cached?.accessToken &&
      cached.apiDomain &&
      cached.expiresAt &&
      cached.expiresAt.getTime() - 60_000 > Date.now()
    ) {
      return { token: cached.accessToken, apiDomain: cached.apiDomain };
    }
    return this.refresh();
  }

  private async refresh(): Promise<{ token: string; apiDomain: string }> {
    const params = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: this.cfg.clientId,
      client_secret: this.cfg.clientSecret,
      refresh_token: this.cfg.refreshToken,
    });
    const res = await fetch(`${this.cfg.accountsDomain}/oauth/v2/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: params,
    });
    const data = (await res.json().catch(() => ({}))) as ZohoTokenResponse;
    if (!res.ok || !data.access_token) {
      throw new AppError(`Bigin token refresh failed: ${data.error ?? `HTTP ${res.status}`}`, 502);
    }
    const apiDomain = data.api_domain ?? this.cfg.apiDomain;
    const expiresAt = new Date(Date.now() + Number(data.expires_in ?? 3600) * 1000);
    await this.store.set({ accessToken: data.access_token, apiDomain, expiresAt });
    this.logger.info({ apiDomain }, 'refreshed Bigin access token');
    return { token: data.access_token, apiDomain };
  }

  private async api<T>(path: string, init: RequestInit = {}, retryOn401 = true): Promise<T> {
    const { token, apiDomain } = await this.getAccessToken();
    const res = await fetch(`${apiDomain}${path}`, {
      ...init,
      headers: { Authorization: `Zoho-oauthtoken ${token}`, ...(init.headers ?? {}) },
    });

    if (res.status === 401 && retryOn401) {
      await this.refresh();
      return this.api<T>(path, init, false);
    }

    const text = await res.text();
    const data = text ? JSON.parse(text) : {};
    if (!res.ok) {
      const msg = data?.message ?? data?.error ?? `HTTP ${res.status}`;
      throw new AppError(`Bigin API error: ${msg}`, 502, JSON.stringify(data));
    }
    return data as T;
  }


  async findOrCreateCompany(name: string): Promise<BiginRecordRef> {
    const module = this.cfg.companyModule;
    const safeName = (name || 'Unknown').replace(/[()]/g, ' ').trim() || 'Unknown';

    const criteria = `(Account_Name:equals:${safeName})`;
    const search = await this.api<ZohoSearchResponse>(
      `/bigin/v2/${module}/search?criteria=${encodeURIComponent(criteria)}`,
    ).catch(() => ({ data: [] }) as ZohoSearchResponse);
    const existing = search.data?.[0]?.id;
    if (existing) return { recordId: existing, module };

    const created = await this.api<ZohoWriteResponse>(`/bigin/v2/${module}`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ data: [{ Account_Name: safeName }] }),
    });
    const row = this.assertSuccess(created, 'create company');
    const id = row.details?.id;
    if (!id) throw new AppError('Bigin did not return a company id', 502, JSON.stringify(created));
    return { recordId: id, module };
  }

  companyRef(biginId: string): BiginRecordRef {
    return { recordId: biginId, module: this.cfg.companyModule };
  }

  async findCompanyByAccountNumber(accountNumber: string): Promise<BiginRecordRef | null> {
    const value = accountNumber.trim();
    if (!value) return null;
    const module = this.cfg.companyModule;
    const field = await this.getRouteStarAccountField();
    if (!field) return null;
    const criteria = `(${field}:equals:${value})`;
    const search = await this.api<ZohoSearchResponse>(
      `/bigin/v2/${module}/search?criteria=${encodeURIComponent(criteria)}`,
    ).catch(() => ({ data: [] }) as ZohoSearchResponse);
    const matches = search.data ?? [];
    if (matches.length > 1) {
      this.logger.warn(
        { accountNumber: value, count: matches.length, ids: matches.map((m) => m.id) },
        'multiple Bigin companies share this RouteStar account number — using the first; make it unique',
      );
    }
    const id = matches[0]?.id;
    return id ? { recordId: id, module } : null;
  }

  async listCompanies(): Promise<BiginCompany[]> {
    const module = this.cfg.companyModule;
    const perPage = 200;
    const rsField = await this.getRouteStarAccountField();
    const fieldList = ['Account_Name', 'Phone', 'Website', 'Billing_Street'];
    if (rsField) fieldList.push(rsField);
    const companies: BiginCompany[] = [];

    for (let page = 1; page <= 100; page++) {
      const res = await this.api<ZohoListResponse>(
        `/bigin/v2/${module}?fields=${fieldList.join(',')}&page=${page}&per_page=${perPage}`,
      );
      for (const row of res.data ?? []) {
        if (!row.id) continue;
        const rsValue = rsField ? row[rsField] : undefined;
        companies.push({
          biginId: row.id,
          name: row.Account_Name || 'Unnamed company',
          accountNumber: typeof rsValue === 'string' && rsValue ? rsValue : undefined,
          phone: row.Phone || undefined,
          website: row.Website || undefined,
          address: row.Billing_Street || undefined,
        });
      }
      if (!res.info?.more_records) break;
    }
    return companies;
  }

  private async getRouteStarAccountField(): Promise<string | undefined> {
    if (this.routeStarField !== undefined) return this.routeStarField ?? undefined;
    try {
      const res = await this.api<ZohoFieldsResponse>(
        `/bigin/v2/settings/fields?module=${this.cfg.companyModule}`,
      );
      const norm = (s?: string): string => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const match = (res.fields ?? []).find((f) => {
        const hay = `${norm(f.api_name)} ${norm(f.field_label)} ${norm(f.display_label)}`;
        return hay.includes('routestar') && (hay.includes('account') || hay.includes('number'));
      });
      this.routeStarField = match?.api_name ?? null;
      this.logger.info({ field: this.routeStarField }, 'resolved RouteStar account field');
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'could not resolve RouteStar account field',
      );
      this.routeStarField = null;
    }
    return this.routeStarField ?? undefined;
  }

  async addNote(ref: BiginRecordRef, note: { title: string; content: string }): Promise<void> {
    const res = await this.api<ZohoWriteResponse>('/bigin/v2/Notes', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({
        data: [
          {
            Note_Title: (note.title || 'GoAudits report').slice(0, 120),
            Note_Content: note.content || note.title || '',
            Parent_Id: ref.recordId,
            $se_module: ref.module,
          },
        ],
      }),
    });
    this.assertSuccess(res, 'create note');
  }

  async attachFile(ref: BiginRecordRef, file: { filename: string; content: Buffer }): Promise<void> {
    const { token, apiDomain } = await this.getAccessToken();
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(file.content)]), file.filename);

    const res = await fetch(`${apiDomain}/bigin/v2/${ref.module}/${ref.recordId}/Attachments`, {
      method: 'POST',
      headers: { Authorization: `Zoho-oauthtoken ${token}` },
      body: form,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new AppError(`Bigin attachment failed: HTTP ${res.status}`, 502, text);
    }
  }

  async status(): Promise<BiginConnectionStatus> {
    if (!this.cfg.configured) {
      return {
        configured: false,
        connected: false,
        message: 'Set BIGIN_CLIENT_ID, BIGIN_CLIENT_SECRET and BIGIN_REFRESH_TOKEN in backend/.env',
      };
    }
    try {
      const { apiDomain } = await this.getAccessToken();
      const cached = await this.store.get();
      return {
        configured: true,
        connected: true,
        apiDomain,
        tokenExpiresAt: cached?.expiresAt?.toISOString(),
      };
    } catch (err) {
      return {
        configured: true,
        connected: false,
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }


  private assertSuccess(res: ZohoWriteResponse, op: string): ZohoRecordResult {
    const row = res.data?.[0];
    if (!row || row.code !== 'SUCCESS') {
      throw new AppError(
        `Bigin ${op} rejected: ${row?.message ?? row?.code ?? 'unknown error'}`,
        502,
        JSON.stringify(row ?? res),
      );
    }
    return row;
  }
}
