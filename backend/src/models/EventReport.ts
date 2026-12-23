import { Schema, model, type HydratedDocument, type Model, type Types } from 'mongoose';

export const REPORT_REASONS = [
  'FAKE_OR_SCAM',
  'MISLEADING_ACCESS',
  'WRONG_LOCATION',
  'ALREADY_OVER_OR_CANCELLED',
  'SAFETY_CONCERN',
  'OTHER',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  FAKE_OR_SCAM: 'Looks fake, duplicated or like a scam',
  MISLEADING_ACCESS: 'Access information is misleading (e.g. says public but it is private)',
  WRONG_LOCATION: 'Venue or location is wrong',
  ALREADY_OVER_OR_CANCELLED: 'Event is already over or cancelled',
  SAFETY_CONCERN: 'Safety concern or encourages trespassing',
  OTHER: 'Something else',
};

export const REPORT_STATUSES = ['OPEN', 'RESOLVED', 'DISMISSED'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export interface IEventReport {
  eventId: Types.ObjectId;
  reportedBy: Types.ObjectId;
  reason: ReportReason;
  details?: string;
  status: ReportStatus;
  createdAt: Date;
}

export type EventReportDocument = HydratedDocument<IEventReport>;

const eventReportSchema = new Schema<IEventReport>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    reportedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, enum: REPORT_REASONS, required: true },
    details: { type: String, trim: true, maxlength: 500 },
    status: { type: String, enum: REPORT_STATUSES, default: 'OPEN' },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  {
    versionKey: false,
    collection: 'event_reports',
  },
);

// One report per user per event keeps the report inbox useful and prevents spam.
eventReportSchema.index({ eventId: 1, reportedBy: 1 }, { unique: true });
eventReportSchema.index({ eventId: 1, status: 1 });

export const EventReportModel: Model<IEventReport> = model<IEventReport>('EventReport', eventReportSchema);
