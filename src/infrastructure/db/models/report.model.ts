import { Schema, model } from 'mongoose';
import { REPORT_STATUSES, SYNC_ATTEMPT_STATUSES } from '@shared';

const syncAttemptSchema = new Schema({
  status: { type: String, enum: SYNC_ATTEMPT_STATUSES, required: true },
  detail: { type: String },
  createdAt: { type: Date, default: () => new Date() },
});

const reportSchema = new Schema(
  {
    messageId: { type: String, required: true, unique: true },
    source: { type: String, default: 'goaudits-email' },
    status: { type: String, enum: REPORT_STATUSES, default: 'queued', index: true },

    receivedAt: { type: Date, required: true, index: true },
    subject: { type: String },
    fromAddress: { type: String },

    siteName: { type: String },
    clientName: { type: String },
    routeStarAccountNumber: { type: String, index: true },
    auditType: { type: String },
    auditDate: { type: Date },
    score: { type: Number },
    maxScore: { type: Number },
    scorePercent: { type: Number },
    auditor: { type: String },
    summary: { type: String },

    rawJson: { type: String },
    rawText: { type: String },
    pdfPath: { type: String },
    attachmentName: { type: String },
    attachmentFormat: { type: String },

    biginRecordId: { type: String },
    biginModule: { type: String },
    errorMessage: { type: String },

    attempts: { type: [syncAttemptSchema], default: [] },
  },
  { timestamps: true },
);

export const ReportModel = model('Report', reportSchema, 'goaudits_reports');
export type ReportDoc = ReturnType<(typeof ReportModel)['hydrate']>;
