import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { MyBookingsPage } from '../src/pages/MyBookingsPage';
import { AdminPage } from '../src/pages/AdminPage';
import * as bookingsApi from '../src/services/bookingsApi';
import * as eventsApi from '../src/services/eventsApi';
import { ApiClientError } from '../src/services/apiClient';
import { BookingItem, EventItem } from '../src/types/api';

const futureEvent: EventItem = {
  id: 'ev-10',
  eventCode: 'EVT-2028-010',
  name: 'Bengaluru Jazz Collective',
  artist: 'The Quartet',
  description: 'An evening of modern jazz and improvisation in Indiranagar.',
  category: 'concert',
  venue: 'BFlat Amphitheatre',
  city: 'Bengaluru',
  date: '2028-08-15T14:00:00.000Z',
  ticketPricePaise: 120000,
  totalSeats: 300,
  availableSeats: 150,
  createdBy: 'admin-1',
  deletedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const upcomingBooking: BookingItem = {
  id: 'bk-10',
  bookingReference: 'EVL-20280815-XYZ123',
  userId: 'u-1',
  eventId: 'ev-10',
  tickets: 3,
  ticketPriceAtBookingPaise: 120000,
  totalPricePaise: 360000,
  status: 'confirmed',
  bookedAt: '2026-12-10T09:00:00.000Z',
  cancelledAt: null,
  event: futureEvent,
};

const cancelledBooking: BookingItem = {
  ...upcomingBooking,
  id: 'bk-11',
  bookingReference: 'EVL-20280815-CANCEL',
  status: 'cancelled',
  cancelledAt: '2026-12-10T10:00:00.000Z',
};

function renderWithProviders(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('MyBookingsPage & AdminPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('displays booking tabs and cancels a booking via confirmation modal', async () => {
    const user = userEvent.setup();
    vi.spyOn(bookingsApi, 'fetchMyBookings').mockResolvedValue([upcomingBooking, cancelledBooking]);
    const cancelSpy = vi
      .spyOn(bookingsApi, 'cancelBookingRequest')
      .mockResolvedValue({ ...upcomingBooking, status: 'cancelled' });

    renderWithProviders(<MyBookingsPage />);

    expect(await screen.findByText('EVL-20280815-XYZ123')).toBeInTheDocument();
    expect(screen.queryByText('EVL-20280815-CANCEL')).not.toBeInTheDocument();

    // Open cancel modal and confirm
    await user.click(screen.getByRole('button', { name: /cancel booking/i }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /confirm cancellation/i }));

    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalledWith('bk-10');
    });

    // Switch to Cancelled tab
    await user.click(screen.getByRole('tab', { name: /cancelled/i }));
    expect(screen.getByText('EVL-20280815-CANCEL')).toBeInTheDocument();
  });

  it('renders AdminPage metrics, add-seats preview, and archive conflict error', async () => {
    const user = userEvent.setup();
    vi.spyOn(eventsApi, 'fetchAdminSummary').mockResolvedValue({
      totalEvents: 8,
      activeUpcomingEvents: 7,
      archivedEvents: 1,
      totalSeats: 4000,
      availableSeats: 3200,
      confirmedTickets: 800,
    });
    vi.spyOn(eventsApi, 'fetchAdminEvents').mockResolvedValue({
      events: [futureEvent],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });
    vi.spyOn(eventsApi, 'archiveEventRequest').mockRejectedValue(
      new ApiClientError(409, 'EVENT_HAS_BOOKINGS', 'Cannot archive event with confirmed bookings'),
    );

    renderWithProviders(<AdminPage />);

    expect(await screen.findByText('800')).toBeInTheDocument();
    expect(screen.getAllByText('Bengaluru Jazz Collective')[0]).toBeInTheDocument();

    // Open Add Seats modal and check live seat calculation preview
    await user.click(screen.getByRole('button', { name: /add seats to bengaluru jazz collective/i }));
    expect(screen.getByText(/300 → 350/)).toBeInTheDocument();
    expect(screen.getByText(/150 → 200/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /cancel/i }));

    // Open Archive modal and verify conflict error surfaces clearly
    await user.click(screen.getByRole('button', { name: /archive bengaluru jazz collective/i }));
    await user.click(screen.getByRole('button', { name: /^archive event$/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Cannot archive event with confirmed bookings',
      );
    });
  });
});
