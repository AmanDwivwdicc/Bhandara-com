import type { Request, Response } from 'express';
import { currentUser } from '../middleware/auth.js';
import { validatedQuery } from '../middleware/validate.js';
import { getLeaderboard, getMyKarma } from '../services/karma.service.js';
import type { LeaderboardQuery } from '../validators/leaderboard.validators.js';

export async function list(req: Request, res: Response): Promise<void> {
  const query = validatedQuery<LeaderboardQuery>(res);
  const result = await getLeaderboard(query, req.user?.id ?? null);
  res.json({ success: true, data: result.items, meta: result.meta });
}

export async function me(req: Request, res: Response): Promise<void> {
  const data = await getMyKarma(currentUser(req).id);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, data });
}
