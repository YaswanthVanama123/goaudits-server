import type {
  CustomerRef,
  CustomerStore,
  Paginated,
  ScrapedCustomer,
  UpsertResult,
} from '../../domain/ports';
import { RouteStarCustomerModel } from './models';

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}

function parseDate(value?: string): Date | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function toCustomerRef(doc: Record<string, unknown>): CustomerRef {
  return {
    customerId: String(doc.routeStarId ?? ''),
    customerName: str(doc.name),
    company: str(doc.company),
    email: str(doc.email),
    phone: str(doc.phone),
    accountNumber: str(doc.account),
    active: typeof doc.isActive === 'boolean' ? doc.isActive : undefined,
  };
}

export class MongoCustomerStore implements CustomerStore {
  async upsertMany(customers: ScrapedCustomer[]): Promise<UpsertResult> {
    let created = 0;
    let updated = 0;
    let errors = 0;

    for (const c of customers) {
      if (!c.routeStarId) {
        errors++;
        continue;
      }
      try {
        const res = await RouteStarCustomerModel.updateOne(
          { routeStarId: c.routeStarId },
          {
            $set: {
              routeStarId: c.routeStarId,
              name: c.name,
              address: c.address,
              city: c.city,
              state: c.state,
              zipCode: c.zipCode,
              phone: c.phone,
              email: c.email,
              company: c.company,
              isActive: c.isActive,
              isPaperless: c.isPaperless,
              grouping: c.grouping,
              onRoute: c.onRoute,
              createdInRouteStar: parseDate(c.createdInRouteStar),
              account: c.account,
              salesRep: c.salesRep,
              customerType: c.customerType,
              balance: c.balance ?? 0,
              detailUrl: c.detailUrl,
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

  async search(query: string, page = 1, pageSize = 15): Promise<Paginated<CustomerRef>> {
    const q = query.trim();
    const filter = q
      ? {
          $or: [
            { name: new RegExp(escapeRegex(q), 'i') },
            { company: new RegExp(escapeRegex(q), 'i') },
            { email: new RegExp(escapeRegex(q), 'i') },
            { account: new RegExp(escapeRegex(q), 'i') },
          ],
        }
      : {};
    const p = Math.max(1, page);
    const size = Math.min(200, Math.max(1, pageSize));
    const [docs, total] = await Promise.all([
      RouteStarCustomerModel.find(filter)
        .sort({ name: 1 })
        .skip((p - 1) * size)
        .limit(size)
        .lean(),
      RouteStarCustomerModel.countDocuments(filter),
    ]);
    return { items: docs.map((d) => toCustomerRef(d as Record<string, unknown>)), total };
  }

  async get(routeStarId: string): Promise<CustomerRef | null> {
    const doc = await RouteStarCustomerModel.findOne({ routeStarId }).lean();
    return doc ? toCustomerRef(doc as Record<string, unknown>) : null;
  }

  async lastSyncedAt(): Promise<string | null> {
    const doc = await RouteStarCustomerModel.findOne()
      .sort({ lastSyncedAt: -1 })
      .select('lastSyncedAt')
      .lean();
    const value = (doc as Record<string, unknown> | null)?.lastSyncedAt;
    return value instanceof Date ? value.toISOString() : null;
  }
}
