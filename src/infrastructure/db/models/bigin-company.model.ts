import { Schema, model } from 'mongoose';

const biginCompanySchema = new Schema(
  {
    biginId: { type: String, required: true, unique: true },
    name: { type: String },
    accountNumber: { type: String },
    phone: { type: String },
    email: { type: String },
    website: { type: String },
    address: { type: String },
    lastSyncedAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true, collection: 'goaudits_bigin_companies' },
);
biginCompanySchema.index({ name: 1 });

export const BiginCompanyModel = model('GoAuditsBiginCompany', biginCompanySchema);
