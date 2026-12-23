import { Router } from 'express';
import { authRouter } from './auth.routes.js';
import { eventRouter } from './event.routes.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({
    success: true,
    data: { status: 'ok', service: 'bhandara-api', timestamp: new Date().toISOString() },
  });
});

apiRouter.use('/auth', authRouter);
apiRouter.use('/events', eventRouter);
