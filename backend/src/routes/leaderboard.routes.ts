import { Router } from 'express';
import * as leaderboardController from '../controllers/leaderboard.controller.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { leaderboardQuerySchema } from '../validators/leaderboard.validators.js';

export const leaderboardRouter = Router();

leaderboardRouter.get('/me', authenticate, leaderboardController.me);
leaderboardRouter.get('/', optionalAuth, validate({ query: leaderboardQuerySchema }), leaderboardController.list);
