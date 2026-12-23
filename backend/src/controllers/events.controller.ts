import type { Request, Response } from 'express';
import { currentUser } from '../middleware/auth.js';
import { getUploadedFile } from '../middleware/upload.js';
import { validatedBody, validatedQuery } from '../middleware/validate.js';
import {
  createEvent,
  getEventById,
  listMyEvents,
  listNearbyEvents,
  removeEvent,
  updateEvent,
  type EventFileInput,
} from '../services/event.service.js';
import type {
  CreateEventInput,
  EventIdParams,
  MyEventsQuery,
  NearbyQuery,
  UpdateEventInput,
} from '../validators/event.validators.js';

function eventIdFrom(req: Request): string {
  return (req.params as unknown as EventIdParams).id;
}

function filesFrom(req: Request): EventFileInput {
  return {
    evidencePhoto: getUploadedFile(req, 'evidencePhoto'),
    invitationCard: getUploadedFile(req, 'invitationCard'),
  };
}

export async function nearby(req: Request, res: Response): Promise<void> {
  const query = validatedQuery<NearbyQuery>(res);
  const result = await listNearbyEvents(query, req.user?.id ?? null);
  res.json({ success: true, data: result.items, meta: result.meta });
}

export async function getOne(req: Request, res: Response): Promise<void> {
  const event = await getEventById(eventIdFrom(req), req.user?.id ?? null);
  res.json({ success: true, data: event });
}

export async function myEvents(req: Request, res: Response): Promise<void> {
  const query = validatedQuery<MyEventsQuery>(res);
  const result = await listMyEvents(currentUser(req).id, query);
  res.json({ success: true, data: result.items, meta: result.meta });
}

export async function create(req: Request, res: Response): Promise<void> {
  const input = validatedBody<CreateEventInput>(res);
  const event = await createEvent({
    userId: currentUser(req).id,
    input,
    files: filesFrom(req),
  });
  res.status(201).json({ success: true, data: event });
}

export async function update(req: Request, res: Response): Promise<void> {
  const input = validatedBody<UpdateEventInput>(res);
  const event = await updateEvent({
    eventId: eventIdFrom(req),
    userId: currentUser(req).id,
    input,
    files: filesFrom(req),
  });
  res.json({ success: true, data: event });
}

export async function remove(req: Request, res: Response): Promise<void> {
  const result = await removeEvent(eventIdFrom(req), currentUser(req).id);
  res.json({ success: true, data: result });
}
