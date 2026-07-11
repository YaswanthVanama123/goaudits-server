import type { BiginCompany, CompanyStore, Paginated, UpsertResult } from '../../domain/ports';
import { BiginCompanyModel } from './models';

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}

function toCompany(doc: Record<string, unknown>): BiginCompany {
  return {
    biginId: String(doc.biginId ?? ''),
    name: str(doc.name) ?? 'Unnamed company',
    accountNumber: str(doc.accountNumber),
    phone: str(doc.phone),
    email: str(doc.email),
    website: str(doc.website),
    address: str(doc.address),
  };
}

export class MongoCompanyStore implements CompanyStore {
  async upsertMany(companies: BiginCompany[]): Promise<UpsertResult> {
    let created = 0;
    let updated = 0;
    let errors = 0;

    for (const c of companies) {
      if (!c.biginId) {
        errors++;
        continue;
      }
      try {
        const res = await BiginCompanyModel.updateOne(
          { biginId: c.biginId },
          {
            $set: {
              biginId: c.biginId,
              name: c.name,
              accountNumber: c.accountNumber,
              phone: c.phone,
              email: c.email,
              website: c.website,
              address: c.address,
              lastSyncedAt: new Date(),
            },
          },
          { upsert: true },
        );
        if (res.upsertedCount && res.upsertedCount > 0) created++;
        else updated++;
      } catch {
        errors++;
      }
    }
    return { created, updated, errors };
  }

  async search(query: string, page = 1, pageSize = 15): Promise<Paginated<BiginCompany>> {
    const q = query.trim();
    const filter = q
      ? {
          $or: [
            { name: new RegExp(escapeRegex(q), 'i') },
            { accountNumber: new RegExp(escapeRegex(q), 'i') },
            { website: new RegExp(escapeRegex(q), 'i') },
          ],
        }
      : {};
    const p = Math.max(1, page);
    const size = Math.min(200, Math.max(1, pageSize));
    const [docs, total] = await Promise.all([
      BiginCompanyModel.find(filter)
        .sort({ name: 1 })
        .skip((p - 1) * size)
        .limit(size)
        .lean(),
      BiginCompanyModel.countDocuments(filter),
    ]);
    return { items: docs.map((d) => toCompany(d as Record<string, unknown>)), total };
  }

  async findByAccountNumber(accountNumber: string): Promise<BiginCompany | null> {
    const q = accountNumber.trim();
    if (!q) return null;
    const doc = await BiginCompanyModel.findOne({
      accountNumber: new RegExp(`^${escapeRegex(q)}$`, 'i'),
    }).lean();
    return doc ? toCompany(doc as Record<string, unknown>) : null;
  }

  async count(): Promise<number> {
    return BiginCompanyModel.countDocuments();
  }

  async duplicateAccountNumbers(): Promise<
    Array<{ accountNumber: string; companies: Array<{ biginId: string; name: string }> }>
  > {
    const grouped = await BiginCompanyModel.aggregate<{
      _id: string;
      companies: Array<{ biginId?: string; name?: string }>;
    }>([
      { $match: { accountNumber: { $nin: [null, ''] } } },
      {
        $group: {
          _id: '$accountNumber',
          companies: { $push: { biginId: '$biginId', name: '$name' } },
          count: { $sum: 1 },
        },
      },
      { $match: { count: { $gt: 1 } } },
      { $sort: { count: -1 } },
    ]);
    return grouped.map((g) => ({
      accountNumber: String(g._id),
      companies: g.companies.map((c) => ({
        biginId: String(c.biginId ?? ''),
        name: str(c.name) ?? 'Unnamed company',
      })),
    }));
  }

  async companiesMissingCnr(
    page = 1,
    pageSize = 15,
  ): Promise<Paginated<{ biginId: string; name: string }>> {
    const p = Math.max(1, page);
    const size = Math.min(200, Math.max(1, pageSize));
    const filter = {
      $or: [{ accountNumber: null }, { accountNumber: '' }, { accountNumber: { $exists: false } }],
    };
    const [docs, total] = await Promise.all([
      BiginCompanyModel.find(filter)
        .sort({ name: 1 })
        .skip((p - 1) * size)
        .limit(size)
        .select('biginId name')
        .lean(),
      BiginCompanyModel.countDocuments(filter),
    ]);
    const items = (docs as Array<Record<string, unknown>>).map((d) => ({
      biginId: String(d.biginId ?? ''),
      name: str(d.name) ?? 'Unnamed company',
    }));
    return { items, total };
  }

  async missingCnrCount(): Promise<number> {
    return BiginCompanyModel.countDocuments({
      $or: [{ accountNumber: null }, { accountNumber: '' }, { accountNumber: { $exists: false } }],
    });
  }

  async accountNumberIndex(): Promise<Map<string, { biginId: string; name: string }>> {
    const docs = await BiginCompanyModel.find({ accountNumber: { $nin: [null, ''] } })
      .select('biginId name accountNumber')
      .lean();
    const map = new Map<string, { biginId: string; name: string }>();
    for (const d of docs as Array<Record<string, unknown>>) {
      const acc = str(d.accountNumber);
      if (acc && !map.has(acc)) {
        map.set(acc, { biginId: String(d.biginId ?? ''), name: str(d.name) ?? 'Unnamed company' });
      }
    }
    return map;
  }

  async lastSyncedAt(): Promise<string | null> {
    const doc = await BiginCompanyModel.findOne()
      .sort({ lastSyncedAt: -1 })
      .select('lastSyncedAt')
      .lean();
    const value = (doc as Record<string, unknown> | null)?.lastSyncedAt;
    return value instanceof Date ? value.toISOString() : null;
  }
}
