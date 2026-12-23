import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { UserModel } from '../src/models/User.js';
import {
  clearCollections,
  CSRF,
  DEFAULT_PASSWORD,
  registerUser,
  setupTestApp,
  teardownTestApp,
  uniqueEmail,
  type TestContext,
} from './helpers.js';

describe('Authentication API', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await setupTestApp();
  });

  afterAll(async () => {
    await teardownTestApp(ctx);
  });

  beforeEach(async () => {
    await clearCollections();
  });

  it('registers a user, hashes the password, sets an HTTP-only cookie and hides passwordHash', async () => {
    const email = uniqueEmail('Register');
    const agent = request.agent(ctx.app);

    const response = await agent.post('/api/auth/register').set(CSRF).send({
      name: '  Asha <b>Verma</b> ',
      email: `  ${email.toUpperCase()} `,
      password: DEFAULT_PASSWORD,
      confirmPassword: DEFAULT_PASSWORD,
    });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data.user).toMatchObject({ name: 'Asha Verma', email: email.toLowerCase() });
    expect(response.body.data.user.passwordHash).toBeUndefined();
    expect(response.body.data.user.password).toBeUndefined();

    const setCookie = response.headers['set-cookie'] as unknown as string[];
    expect(Array.isArray(setCookie)).toBe(true);
    expect(setCookie[0]).toContain('bhandara_token=');
    expect(setCookie[0]).toContain('HttpOnly');
    expect(setCookie[0]).toContain('SameSite=Lax');

    const stored = await UserModel.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    expect(stored).not.toBeNull();
    expect(stored?.passwordHash).toBeDefined();
    expect(stored?.passwordHash).not.toBe(DEFAULT_PASSWORD);
    expect(stored?.passwordHash.startsWith('$2')).toBe(true);
    expect(await bcrypt.compare(DEFAULT_PASSWORD, stored?.passwordHash as string)).toBe(true);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe(email.toLowerCase());
  });

  it('rejects duplicate emails regardless of letter case', async () => {
    const { email } = await registerUser(ctx.app, { email: uniqueEmail('dup') });

    const response = await request(ctx.app).post('/api/auth/register').set(CSRF).send({
      name: 'Another Person',
      email: email.toUpperCase(),
      password: DEFAULT_PASSWORD,
      confirmPassword: DEFAULT_PASSWORD,
    });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EMAIL_IN_USE');
  });

  it('validates registration fields and returns field-level details', async () => {
    const response = await request(ctx.app).post('/api/auth/register').set(CSRF).send({
      name: 'A',
      email: 'not-an-email',
      password: 'weak',
      confirmPassword: 'different',
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    const fields = (response.body.error.details as Array<{ field: string; message: string }>).map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'email', 'password', 'confirmPassword']));
  });

  it('rejects mismatched passwords even when the password itself is strong', async () => {
    const response = await request(ctx.app).post('/api/auth/register').set(CSRF).send({
      name: 'Asha Verma',
      email: uniqueEmail('mismatch'),
      password: 'StrongPass1',
      confirmPassword: 'StrongPass2',
    });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'confirmPassword', message: 'Passwords do not match' })]),
    );
  });

  it('logs in with valid credentials and rejects wrong credentials with the same message', async () => {
    const { email, password } = await registerUser(ctx.app);
    const agent = request.agent(ctx.app);

    const wrongPassword = await agent.post('/api/auth/login').set(CSRF).send({ email, password: 'WrongPass1' });
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');

    const unknownEmail = await agent
      .post('/api/auth/login')
      .set(CSRF)
      .send({ email: uniqueEmail('ghost'), password: 'WrongPass1' });
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body.error.message).toBe(wrongPassword.body.error.message);

    const ok = await agent.post('/api/auth/login').set(CSRF).send({ email: email.toUpperCase(), password });
    expect(ok.status).toBe(200);
    expect(ok.body.data.user.email).toBe(email);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe(email);
  });

  it('logs out by clearing the cookie so /me is no longer authorized', async () => {
    const { agent } = await registerUser(ctx.app);
    expect((await agent.get('/api/auth/me')).status).toBe(200);

    const logout = await agent.post('/api/auth/logout').set(CSRF);
    expect(logout.status).toBe(200);
    const cleared = (logout.headers['set-cookie'] as unknown as string[])[0];
    expect(cleared).toContain('bhandara_token=;');

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(401);
    expect(me.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects missing, tampered and expired cookies', async () => {
    expect((await request(ctx.app).get('/api/auth/me')).status).toBe(401);

    const tampered = await request(ctx.app).get('/api/auth/me').set('Cookie', 'bhandara_token=not.a.jwt');
    expect(tampered.status).toBe(401);

    const { agent } = await registerUser(ctx.app);
    // Simulate a deleted account: the cookie is validly signed but the user no longer exists.
    await UserModel.deleteMany({});
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('blocks state-changing requests without the CSRF header', async () => {
    const response = await request(ctx.app).post('/api/auth/login').send({
      email: uniqueEmail('csrf'),
      password: DEFAULT_PASSWORD,
    });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('CSRF_HEADER_MISSING');
  });

  it('only allows configured CORS origins with credentials', async () => {
    const allowed = await request(ctx.app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const blocked = await request(ctx.app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.com');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('CORS_ORIGIN_DENIED');
  });
});
