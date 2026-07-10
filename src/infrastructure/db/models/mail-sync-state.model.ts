import { Schema, model } from 'mongoose';

const mailSyncStateSchema = new Schema(
  {
    _id: { type: String },
    uidValidity: { type: String },
    lastUid: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: false, updatedAt: true }, versionKey: false },
);

export const MailSyncStateModel = model(
  'MailSyncState',
  mailSyncStateSchema,
  'goaudits_mail_sync_state',
);
