import type { Request, Response } from 'express';
import { currentUser } from '../middleware/auth.js';
import { validatedBody } from '../middleware/validate.js';
import { createReport } from '../services/report.service.js';
import type { EventIdParams, ReportBody } from '../validators/event.validators.js';

export async function create(req: Request, res: Response): Promise<void> {
  const { id } = req.params as unknown as EventIdParams;
  const input = validatedBody<ReportBody>(res);
  const report = await createReport(id, currentUser(req).id, input);
  res.status(201).json({ success: true, data: report });
}
