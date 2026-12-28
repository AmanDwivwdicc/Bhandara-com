import { z } from 'zod';
import { intQuery } from './common.validators.js';

export const leaderboardQuerySchema = z.object({
  page: intQuery(1, 1, 100_000, 'Page'),
  limit: intQuery(10, 1, 50, 'Limit'),
});

export type LeaderboardQuery = z.infer<typeof leaderboardQuerySchema>;
