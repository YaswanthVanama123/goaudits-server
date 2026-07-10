import type { LocationDirectory, LocationRef, Paginated } from '../../domain/ports';
import { RefGoAuditsLocationModel } from './models';

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}

function toLocationRef(doc: Record<string, unknown>): LocationRef {
  return {
    locationId: String(doc.locationId ?? ''),
    locationName: str(doc.locationName),
    locationCode: str(doc.locationCode),
    companyName: str(doc.companyName),
    address: str(doc.address),
    toEmail: str(doc.toEmail),
    ccEmail: str(doc.ccEmail),
    bccEmail: str(doc.bccEmail),
    routeStarCustomerId: str(doc.routeStarCustomerId),
    routeStarCustomerName: str(doc.routeStarCustomerName),
  };
}

export class MongoLocationDirectory implements LocationDirectory {
  async searchLocations(query: string, page = 1, pageSize = 25): Promise<Paginated<LocationRef>> {
    const q = query.trim();
    const filter = q
      ? {
          $or: [
            { locationName: new RegExp(escapeRegex(q), 'i') },
            { locationCode: new RegExp(escapeRegex(q), 'i') },
            { companyName: new RegExp(escapeRegex(q), 'i') },
            { routeStarCustomerName: new RegExp(escapeRegex(q), 'i') },
          ],
        }
      : {};
    const p = Math.max(1, page);
    const size = Math.min(200, Math.max(1, pageSize));
    const [docs, total] = await Promise.all([
      RefGoAuditsLocationModel.find(filter)
        .sort({ locationName: 1 })
        .skip((p - 1) * size)
        .limit(size)
        .lean(),
      RefGoAuditsLocationModel.countDocuments(filter),
    ]);
    return { items: docs.map((d) => toLocationRef(d as Record<string, unknown>)), total };
  }

  async getLocation(locationId: string): Promise<LocationRef | null> {
    const doc = await RefGoAuditsLocationModel.findOne({ locationId }).lean();
    return doc ? toLocationRef(doc as Record<string, unknown>) : null;
  }
}
