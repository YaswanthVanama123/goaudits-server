import { Schema, model } from 'mongoose';
import { makeReadOnly } from '../read-only';

const goAuditsLocationSchema = new Schema(
  {
    locationId: { type: String },
    routeStarCustomerId: { type: String },
    routeStarCustomerName: { type: String },
    locationName: { type: String },
    locationCode: { type: String },
    companyId: { type: String },
    companyName: { type: String },
    address: { type: String },
    postcode: { type: String },
    toEmail: { type: String },
    ccEmail: { type: String },
    bccEmail: { type: String },
  },
  { collection: 'goauditslocations' },
);
makeReadOnly(goAuditsLocationSchema);

export const RefGoAuditsLocationModel = model('RefGoAuditsLocation', goAuditsLocationSchema);
