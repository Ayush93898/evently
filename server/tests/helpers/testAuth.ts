import bcrypt from 'bcryptjs';
import request from 'supertest';
import { app } from '../../src/app';
import { UserModel } from '../../src/modules/auth/user.model';

export async function createAuthenticatedUser(
  overrides: { name?: string; email?: string; password?: string } = {},
) {
  const email = overrides.email || `user_${Date.now()}_${Math.random().toString(36).slice(2)}@evently.in`;
  const password = overrides.password || 'UserPass123!';
  const name = overrides.name || 'Test Attendee';

  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/register').send({ name, email, password });
  return {
    agent,
    user: res.body.data.user as { id: string; name: string; email: string; role: 'user' },
  };
}

export async function createAuthenticatedAdmin(
  overrides: { name?: string; email?: string; password?: string } = {},
) {
  const email = (
    overrides.email || `admin_${Date.now()}_${Math.random().toString(36).slice(2)}@evently.in`
  ).toLowerCase();
  const password = overrides.password || 'AdminPass123!';
  const name = overrides.name || 'Rohan Kulkarni';

  const passwordHash = await bcrypt.hash(password, 10);
  await UserModel.create({
    name,
    email,
    passwordHash,
    role: 'admin',
  });

  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password });
  return {
    agent,
    admin: res.body.data.user as { id: string; name: string; email: string; role: 'admin' },
  };
}

export function futureDateIso(daysFromNow: number): string {
  const d = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  return d.toISOString();
}
