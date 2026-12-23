import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '../src/middleware/rateLimit.js';

describe('Rate limiter helper', () => {
  it('allows requests up to the limit and then returns 429 in the standard error envelope', async () => {
    const app = express();
    app.get(
      '/limited',
      createRateLimiter({ windowMs: 60_000, limit: 2, message: 'Slow down, test.', code: 'TEST_LIMITED' }),
      (_req, res) => {
        res.json({ success: true });
      },
    );

    const first = await request(app).get('/limited');
    const second = await request(app).get('/limited');
    const third = await request(app).get('/limited');

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(third.status).toBe(429);
    expect(third.body).toEqual({
      success: false,
      error: { code: 'TEST_LIMITED', message: 'Slow down, test.' },
    });
    expect(third.headers['ratelimit-policy']).toBeDefined();
    expect(third.headers['ratelimit']).toBeDefined();
  });

  it('uses separate buckets per limiter instance', async () => {
    const app = express();
    app.get(
      '/a',
      createRateLimiter({ windowMs: 60_000, limit: 1, message: 'A limited' }),
      (_req, res) => res.json({ ok: 'a' }),
    );
    app.get(
      '/b',
      createRateLimiter({ windowMs: 60_000, limit: 1, message: 'B limited' }),
      (_req, res) => res.json({ ok: 'b' }),
    );

    expect((await request(app).get('/a')).status).toBe(200);
    expect((await request(app).get('/a')).status).toBe(429);
    expect((await request(app).get('/b')).status).toBe(200);
  });
});
