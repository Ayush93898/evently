import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { EventCard } from '../src/components/EventCard';
import { EventDetailsPage } from '../src/pages/EventDetailsPage';
import { BookingConfirmationPage } from '../src/pages/BookingConfirmationPage';
import * as AuthContextModule from '../src/features/auth/AuthContext';
import * as eventsApi from '../src/services/eventsApi';
import * as bookingsApi from '../src/services/bookingsApi';
import { ApiClientError } from '../src/services/apiClient';
import { BookingItem, EventItem } from '../src/types/api';

const sampleEvent: EventItem = {
  id: 'ev-1',
  eventCode: 'EVT-2027-001',
  name: 'Midnight Symphony Live',
  artist: 'Prateek Kuhad',
  description: 'An intimate orchestral live set under the Mumbai skyline.',
  category: 'concert',
  venue: 'NCPA Tata Theatre',
  city: 'Mumbai',
  date: '2028-04-20T14:30:00.000Z',
  ticketPricePaise: 250000,
  totalSeats: 500,
  availableSeats: 42,
  imageUrl: 'https://example.com/concert.jpg',
  createdBy: 'admin-1',
  deletedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const sampleBooking: BookingItem = {
  id: 'bk-1',
  bookingReference: 'EVL-20280420-AB12CD',
  userId: 'u-1',
  eventId: 'ev-1',
  tickets: 2,
  ticketPriceAtBookingPaise: 250000,
  totalPricePaise: 500000,
  status: 'confirmed',
  bookedAt: '2026-12-10T10:00:00.000Z',
  cancelledAt: null,
  event: sampleEvent,
};

function renderWithProviders(ui: React.ReactNode, route = '/') {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('EventCard, EventDetailsPage & BookingConfirmationPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders EventCard with price, venue, city, and seat availability', () => {
    renderWithProviders(<EventCard event={sampleEvent} />);
    expect(screen.getByText('Midnight Symphony Live')).toBeInTheDocument();
    expect(screen.getByText(/NCPA Tata Theatre/)).toBeInTheDocument();
    expect(screen.getByText('₹2,500')).toBeInTheDocument();
    expect(screen.getByText(/42 seats left/i)).toBeInTheDocument();
  });

  it('shows Login Required state on EventDetailsPage when user is unauthenticated', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      isLoading: false,
      isAuthenticated: false,
      isAdmin: false,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
    });
    vi.spyOn(eventsApi, 'fetchEventById').mockResolvedValue(sampleEvent);

    renderWithProviders(
      <Routes>
        <Route path="/events/:id" element={<EventDetailsPage />} />
      </Routes>,
      '/events/ev-1',
    );

    expect(await screen.findByText('Midnight Symphony Live')).toBeInTheDocument();
    expect(screen.getByText(/sign in to book tickets/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /sign in to continue/i })).toHaveAttribute(
      'href',
      '/auth?redirect=%2Fevents%2Fev-1',
    );
  });

  it('shows Sold Out state when availableSeats is 0', async () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        id: 'u-1',
        name: 'Aarav',
        email: 'aarav@example.com',
        role: 'user',
        createdAt: '',
        updatedAt: '',
      },
      isLoading: false,
      isAuthenticated: true,
      isAdmin: false,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
    });
    vi.spyOn(eventsApi, 'fetchEventById').mockResolvedValue({
      ...sampleEvent,
      availableSeats: 0,
    });

    renderWithProviders(
      <Routes>
        <Route path="/events/:id" element={<EventDetailsPage />} />
      </Routes>,
      '/events/ev-1',
    );

    expect(
      await screen.findByText(/all 500 seats for this event have been booked/i),
    ).toBeInTheDocument();
  });

  it('increments ticket quantity, calculates total, and surfaces insufficient seat error', async () => {
    const user = userEvent.setup();
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        id: 'u-1',
        name: 'Aarav',
        email: 'aarav@example.com',
        role: 'user',
        createdAt: '',
        updatedAt: '',
      },
      isLoading: false,
      isAuthenticated: true,
      isAdmin: false,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
    });
    vi.spyOn(eventsApi, 'fetchEventById').mockResolvedValue(sampleEvent);
    vi.spyOn(bookingsApi, 'createBookingRequest').mockRejectedValue(
      new ApiClientError(409, 'INSUFFICIENT_SEATS', 'Only 1 seat remaining.'),
    );

    renderWithProviders(
      <Routes>
        <Route path="/events/:id" element={<EventDetailsPage />} />
      </Routes>,
      '/events/ev-1',
    );

    expect(await screen.findByText('Midnight Symphony Live')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /increase tickets/i }));
    expect(screen.getByText(/confirm booking · ₹5,000/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /confirm booking/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Only 1 seat remaining.');
    });
  });

  it('reuses the same Idempotency-Key on retry after AMBIGUOUS_COMMIT_RESULT and rotates key when quantity changes', async () => {
    const user = userEvent.setup();
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: {
        id: 'u-1',
        name: 'Aarav',
        email: 'aarav@example.com',
        role: 'user',
        createdAt: '',
        updatedAt: '',
      },
      isLoading: false,
      isAuthenticated: true,
      isAdmin: false,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
    });
    vi.spyOn(eventsApi, 'fetchEventById').mockResolvedValue(sampleEvent);

    const createSpy = vi
      .spyOn(bookingsApi, 'createBookingRequest')
      .mockRejectedValueOnce(
        new ApiClientError(503, 'AMBIGUOUS_COMMIT_RESULT', 'Commit outcome unknown.'),
      )
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce(sampleBooking);

    renderWithProviders(
      <Routes>
        <Route path="/events/:id" element={<EventDetailsPage />} />
        <Route path="/bookings/:bookingId/confirmation" element={<div>Confirmed Route</div>} />
      </Routes>,
      '/events/ev-1',
    );

    expect(await screen.findByText('Midnight Symphony Live')).toBeInTheDocument();

    // 1. Initial attempt -> receives AMBIGUOUS_COMMIT_RESULT
    await user.click(screen.getByRole('button', { name: /confirm booking/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/check my bookings/i);
    });
    expect(screen.getByRole('link', { name: /check my bookings/i })).toHaveAttribute(
      'href',
      '/bookings',
    );

    // 2. Retry same booking intent -> must reuse the EXACT same Idempotency-Key
    await user.click(screen.getByRole('button', { name: /retry booking/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/network interruption/i);
    });

    const firstKey = createSpy.mock.calls[0][2];
    const retryKey = createSpy.mock.calls[1][2];
    expect(firstKey).toMatch(/^bk_/);
    expect(retryKey).toBe(firstKey);

    // 3. Change ticket quantity -> must generate a NEW Idempotency-Key
    await user.click(screen.getByRole('button', { name: /increase tickets/i }));
    await user.click(screen.getByRole('button', { name: /confirm booking/i }));
    await waitFor(() => {
      expect(screen.getByText('Confirmed Route')).toBeInTheDocument();
    });

    const thirdKey = createSpy.mock.calls[2][2];
    expect(thirdKey).toMatch(/^bk_/);
    expect(thirdKey).not.toBe(firstKey);
    expect(createSpy.mock.calls[2][1]).toBe(2);
  });

  it('sends Idempotency-Key header in createBookingRequest', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, data: { booking: sampleBooking } }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await bookingsApi.createBookingRequest('ev-1', 2, 'bk_test_header_key_123');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    const headers = init?.headers as Headers;
    expect(headers.get('Idempotency-Key')).toBe('bk_test_header_key_123');
  });

  it('renders BookingConfirmationPage with persisted booking reference and price snapshot', async () => {
    vi.spyOn(bookingsApi, 'fetchBookingById').mockResolvedValue(sampleBooking);

    renderWithProviders(
      <Routes>
        <Route path="/bookings/:bookingId/confirmation" element={<BookingConfirmationPage />} />
      </Routes>,
      '/bookings/bk-1/confirmation',
    );

    expect(await screen.findByTestId('booking-reference')).toHaveTextContent('EVL-20280420-AB12CD');
    expect(screen.getByText('₹5,000')).toBeInTheDocument();
    expect(screen.getByText('Midnight Symphony Live')).toBeInTheDocument();
  });
});
