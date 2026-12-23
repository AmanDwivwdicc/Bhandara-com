import type { Request, Response } from 'express';
import { currentUser } from '../middleware/auth.js';
import { addUpvote, getUpvoteState, removeUpvote } from '../services/upvote.service.js';
import type { EventIdParams } from '../validators/event.validators.js';

function eventIdFrom(req: Request): string {
  return (req.params as unknown as EventIdParams).id;
}

export async function add(req: Request, res: Response): Promise<void> {
  const state = await addUpvote(eventIdFrom(req), currentUser(req).id);
  res.status(201).json({ success: true, data: state });
}

export async function remove(req: Request, res: Response): Promise<void> {
  const state = await removeUpvote(eventIdFrom(req), currentUser(req).id);
  res.json({ success: true, data: state });
}

export async function getState(req: Request, res: Response): Promise<void> {
  const state = await getUpvoteState(eventIdFrom(req), req.user?.id ?? null);
  res.json({ success: true, data: state });
}
