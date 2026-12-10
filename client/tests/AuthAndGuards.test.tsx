import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthPage } from '../src/pages/AuthPage';
import { ProtectedRoute } from '../src/routes/ProtectedRoute';
import * as AuthContextModule from '../src/features/auth/AuthContext';

function mockAuthState(overrides: Partial<ReturnType<typeof AuthContextModule.useAuth>>) {
  vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
    user: null,
    isLoading: false,
    isAuthenticated: false,
    isAdmin: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    ...overrides,
  });
}

describe('AuthPage & ProtectedRoute', () => {
  it('switches between Sign in and Create account modes and validates inputs', async () => {
    mockAuthState({});
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/auth']}>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /welcome back/i })).toBeInTheDocument();

    // Switch to signup mode
    await user.click(screen.getByRole('tab', { name: /create account/i }));
    expect(screen.getByLabelText(/full name/i)).toBeInTheDocument();

    // Submit empty signup form to trigger Zod validation
    const submitBtns = screen.getAllByRole('button', { name: /create account/i });
    await user.click(submitBtns[submitBtns.length - 1]);
    expect(await screen.findByText(/at least 2 characters/i)).toBeInTheDocument();
  });

  it('redirects unauthenticated visitors from protected routes to /auth', () => {
    mockAuthState({ user: null, isAuthenticated: false });

    render(
      <MemoryRouter initialEntries={['/bookings']}>
        <Routes>
          <Route
            path="/bookings"
            element={
              <ProtectedRoute>
                <div>Private Bookings</div>
              </ProtectedRoute>
            }
          />
          <Route path="/auth" element={<div>Auth Redirect Target</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Auth Redirect Target')).toBeInTheDocument();
    expect(screen.queryByText('Private Bookings')).not.toBeInTheDocument();
  });

  it('blocks normal users from admin routes while allowing admins', () => {
    mockAuthState({
      user: {
        id: 'u1',
        name: 'Normal User',
        email: 'user@example.com',
        role: 'user',
        createdAt: '',
        updatedAt: '',
      },
      isAuthenticated: true,
      isAdmin: false,
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/" element={<div>Home Redirect</div>} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute requireAdmin>
                <div>Admin Workspace</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Home Redirect')).toBeInTheDocument();
    expect(screen.queryByText('Admin Workspace')).not.toBeInTheDocument();
    unmount();

    mockAuthState({
      user: {
        id: 'a1',
        name: 'Admin User',
        email: 'admin@example.com',
        role: 'admin',
        createdAt: '',
        updatedAt: '',
      },
      isAuthenticated: true,
      isAdmin: true,
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin"
            element={
              <ProtectedRoute requireAdmin>
                <div>Admin Workspace</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Admin Workspace')).toBeInTheDocument();
  });
});
