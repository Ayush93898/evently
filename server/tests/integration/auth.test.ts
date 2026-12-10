import jwt from 'jsonwebtoken';
import request from 'supertest';
import { app } from '../../src/app';

describe('Authentication & Authorization API (/api/v1/auth)', () => {
  const validUser = {
    name: 'Aarav Mehta',
    email: '  Aarav.Mehta@Evently.in  ',
    password: 'StrongPassword123!',
  };

  it('registers a new user, normalizes email, sets HttpOnly cookie, and hides passwordHash', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(validUser);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toMatchObject({
      name: 'Aarav Mehta',
      email: 'aarav.mehta@evently.in',
      role: 'user',
    });
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.user.id).toBeDefined();

    const rawCookies = res.headers['set-cookie'];
    const cookies = Array.isArray(rawCookies) ? rawCookies : rawCookies ? [rawCookies] : [];
    expect(cookies.some((c) => c.includes('evently_token=') && c.includes('HttpOnly'))).toBe(true);
  });

  it('prevents role escalation during public registration', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validUser, email: 'attacker@evently.in', role: 'admin' });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('user');
  });

  it('rejects duplicate email registration with 409', async () => {
    await request(app).post('/api/v1/auth/register').send(validUser);
    const dup = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validUser, email: 'aarav.mehta@evently.in' });

    expect(dup.status).toBe(409);
    expect(dup.body.success).toBe(false);
    expect(dup.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('rejects invalid email and weak password with 400', async () => {
    const badEmail = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Test', email: 'not-an-email', password: 'StrongPassword123!' });
    expect(badEmail.status).toBe(400);

    const weakPw = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Test', email: 'weak@evently.in', password: '123' });
    expect(weakPw.status).toBe(400);
  });

  it('logs in an existing user with valid credentials and rejects wrong credentials', async () => {
    await request(app).post('/api/v1/auth/register').send(validUser);

    const ok = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'AARAV.MEHTA@EVENTLY.IN', password: validUser.password });

    expect(ok.status).toBe(200);
    expect(ok.body.success).toBe(true);
    expect(ok.body.data.user.email).toBe('aarav.mehta@evently.in');
    expect(ok.body.data.user.passwordHash).toBeUndefined();

    const wrongPw = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'aarav.mehta@evently.in', password: 'WrongPassword123!' });
    expect(wrongPw.status).toBe(401);
    expect(wrongPw.body.error.code).toBe('INVALID_CREDENTIALS');

    const unknownEmail = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@evently.in', password: validUser.password });
    expect(unknownEmail.status).toBe(401);
  });

  it('returns current user on GET /me with valid cookie and rejects missing/invalid/expired JWT', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send(validUser);

    const me = await agent.get('/api/v1/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe('aarav.mehta@evently.in');

    const noCookie = await request(app).get('/api/v1/auth/me');
    expect(noCookie.status).toBe(401);

    const badToken = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', ['evently_token=not.a.valid.jwt']);
    expect(badToken.status).toBe(401);

    const expiredToken = jwt.sign(
      { sub: '507f1f77bcf86cd799439011', role: 'user' },
      process.env.JWT_SECRET as string,
      { expiresIn: -10 },
    );
    const expiredRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', [`evently_token=${expiredToken}`]);
    expect(expiredRes.status).toBe(401);
  });

  it('clears the auth cookie on logout', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send(validUser);

    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.success).toBe(true);

    const afterLogout = await agent.get('/api/v1/auth/me');
    expect(afterLogout.status).toBe(401);
  });
});
