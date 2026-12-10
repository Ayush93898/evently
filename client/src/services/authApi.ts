import { User } from '../types/api';
import { apiRequest } from './apiClient';

export async function fetchCurrentUser(): Promise<User | null> {
  try {
    const res = await apiRequest<{ user: User }>('/auth/me');
    return res.data.user;
  } catch {
    return null;
  }
}

export async function loginRequest(payload: { email: string; password: string }): Promise<User> {
  const res = await apiRequest<{ user: User }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data.user;
}

export async function registerRequest(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<User> {
  const res = await apiRequest<{ user: User }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data.user;
}

export async function logoutRequest(): Promise<void> {
  await apiRequest<{ message: string }>('/auth/logout', { method: 'POST' });
}
