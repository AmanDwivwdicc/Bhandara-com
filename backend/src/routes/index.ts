import { Router } from 'express';
import { authRouter } from './auth.routes.js';
import { eventRouter } from './event.routes.js';
import { leaderboardRouter } from './leaderboard.routes.js';
import { notificationRouter } from './notification.routes.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({
    success: true,
    data: { status: 'ok', service: 'bhandara-api', timestamp: new Date().toISOString() },
  });
});

apiRouter.use('/auth', authRouter);
apiRouter.use('/events', eventRouter);
apiRouter.use('/leaderboard', leaderboardRouter);
apiRouter.use('/notifications', notificationRouter);
