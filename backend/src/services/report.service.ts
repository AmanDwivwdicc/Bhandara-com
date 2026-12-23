import { Types } from 'mongoose';
import { EventModel } from '../models/Event.js';
import {
  EventReportModel,
  type ReportReason,
  type ReportStatus,
} from '../models/EventReport.js';
import { AppError } from '../utils/AppError.js';
import { isDuplicateKeyError } from '../utils/mongo.js';
import type { ReportBody } from '../validators/event.validators.js';

export interface CreatedReport {
  id: string;
  eventId: string;
  reason: ReportReason;
  status: ReportStatus;
  createdAt: string;
}

export async function createReport(eventId: string, userId: string, input: ReportBody): Promise<CreatedReport> {
  const event = await EventModel.findById(eventId).select('status eventDateTime').lean();
  if (!event || event.status === 'REMOVED') {
    throw AppError.notFound('This event could not be found. It may have been removed.', 'EVENT_NOT_FOUND');
  }
  if (event.status !== 'ACTIVE' || event.eventDateTime.getTime() <= Date.now()) {
    throw AppError.conflict('This event is no longer active, so it cannot be reported.', 'EVENT_NOT_ACTIVE');
  }

  try {
    const report = await EventReportModel.create({
      eventId: new Types.ObjectId(eventId),
      reportedBy: new Types.ObjectId(userId),
      reason: input.reason,
      details: input.details,
      status: 'OPEN',
    });

    return {
      id: String(report._id),
      eventId,
      reason: report.reason,
      status: report.status,
      createdAt: report.createdAt.toISOString(),
    };
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw AppError.conflict('You have already reported this event. Our team will review it.', 'ALREADY_REPORTED');
    }
    throw error;
  }
}
