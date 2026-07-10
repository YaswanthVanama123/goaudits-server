import { Schema, model } from 'mongoose';

const routeStarCustomerSchema = new Schema(
  {
    routeStarId: { type: String, required: true, unique: true },
    name: { type: String },
    address: { type: String },
    city: { type: String },
    state: { type: String },
    zipCode: { type: String },
    phone: { type: String },
    email: { type: String },
    company: { type: String },
    isActive: { type: Boolean, default: true },
    isPaperless: { type: Boolean, default: false },
    grouping: { type: String },
    onRoute: { type: String },
    createdInRouteStar: { type: Date },
    account: { type: String },
    salesRep: { type: String },
    customerType: { type: String },
    balance: { type: Number, default: 0 },
    detailUrl: { type: String },
    lastSyncedAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true, collection: 'goaudits_routestar_customers' },
);
routeStarCustomerSchema.index({ name: 1 });
routeStarCustomerSchema.index({ company: 1 });

export const RouteStarCustomerModel = model('GoAuditsRouteStarCustomer', routeStarCustomerSchema);
export type RouteStarCustomerDoc = ReturnType<(typeof RouteStarCustomerModel)['hydrate']>;
