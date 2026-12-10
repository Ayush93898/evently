import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Calendar,
  ExternalLink,
  MapPin,
  RefreshCw,
  Ticket,
  XCircle,
} from 'lucide-react';
import { cancelBookingRequest, fetchMyBookings } from '../services/bookingsApi';
import { ApiClientError } from '../services/apiClient';
import { BookingItem } from '../types/api';
import { BookingStatusBadge } from '../components/BookingStatusBadge';
import { EventImage } from '../components/EventImage';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { Modal } from '../components/Modal';
import { formatEventDate, formatInrFromPaise, isPastDate } from '../utils/format';

type BookingTab = 'upcoming' | 'past' | 'cancelled';

export function MyBookingsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<BookingTab>('upcoming');
  const [cancelTarget, setCancelTarget] = useState<BookingItem | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const bookingsQuery = useQuery({
    queryKey: ['my-bookings'],
    queryFn: fetchMyBookings,
  });

  const cancelMutation = useMutation({
    mutationFn: (bookingId: string) => cancelBookingRequest(bookingId),
    onSuccess: (updated) => {
      setCancelError(null);
      setCancelTarget(null);
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      if (updated.eventId) {
        queryClient.invalidateQueries({ queryKey: ['event', updated.eventId] });
      }
      queryClient.setQueryData(['booking', updated.id], updated);
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        setCancelError(err.message);
      } else {
        setCancelError('Unable to cancel this booking right now. Please try again.');
      }
    },
  });

  const grouped = useMemo(() => {
    const all = bookingsQuery.data ?? [];
    const upcoming: BookingItem[] = [];
    const past: BookingItem[] = [];
    const cancelled: BookingItem[] = [];

    for (const b of all) {
      if (b.status === 'cancelled') {
        cancelled.push(b);
      } else if (b.event && isPastDate(b.event.date)) {
        past.push(b);
      } else {
        upcoming.push(b);
      }
    }
    return { upcoming, past, cancelled };
  }, [bookingsQuery.data]);

  const currentList = grouped[activeTab];

  const tabs: Array<{ id: BookingTab; label: string; count: number }> = [
    { id: 'upcoming', label: 'Upcoming', count: grouped.upcoming.length },
    { id: 'past', label: 'Past', count: grouped.past.length },
    { id: 'cancelled', label: 'Cancelled', count: grouped.cancelled.length },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md sm:text-display-sm text-on-surface">
            My bookings
          </h1>
          <p className="font-body text-body-md text-on-surface-variant mt-1">
            View your confirmed tickets, past attendance, and cancellations.
          </p>
        </div>
        <Link
          to="/search"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-surface-container-high border border-outline-variant text-label-lg text-on-surface hover:bg-surface-container-highest transition-colors"
        >
          Browse events
        </Link>
      </header>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Booking categories"
        className="flex items-center gap-2 border-b border-outline-variant pb-px overflow-x-auto"
      >
        {tabs.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-label-lg font-medium border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
                isSelected
                  ? 'border-primary text-on-surface'
                  : 'border-transparent text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono text-mono-sm px-1.5 py-0.5 rounded tabular-nums ${
                  isSelected
                    ? 'bg-primary-container/25 text-primary'
                    : 'bg-surface-container-high text-on-surface-variant'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Content */}
      {bookingsQuery.isLoading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-36 bg-surface-container-high rounded-xl" />
          ))}
        </div>
      ) : bookingsQuery.isError ? (
        <ErrorState
          title="Could not load bookings"
          message="We had trouble retrieving your booking history."
          onRetry={() => bookingsQuery.refetch()}
        />
      ) : currentList.length === 0 ? (
        <EmptyState
          title={
            activeTab === 'upcoming'
              ? 'No upcoming bookings'
              : activeTab === 'past'
                ? 'No past bookings yet'
                : 'No cancelled bookings'
          }
          description={
            activeTab === 'upcoming'
              ? 'When you book tickets for an upcoming event, they will appear here.'
              : activeTab === 'past'
                ? 'Events you have attended will be listed here for your records.'
                : 'Any bookings you cancel will remain visible here.'
          }
          action={
            activeTab === 'upcoming' ? (
              <Link
                to="/search"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary-container text-on-primary-container font-medium text-label-lg hover:bg-primary-container/90"
              >
                Explore upcoming events
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {currentList.map((booking) => {
            const event = booking.event;
            const isPast = event ? isPastDate(event.date) : false;
            const canCancel = booking.status === 'confirmed' && !isPast;

            return (
              <article
                key={booking.id}
                data-testid={`booking-card-${booking.bookingReference}`}
                className="bg-surface-container border border-outline-variant rounded-xl overflow-hidden flex flex-col sm:flex-row"
              >
                <div className="sm:w-48 h-36 sm:h-auto shrink-0 relative bg-surface-container-low">
                  <EventImage
                    src={event?.imageUrl}
                    alt={event?.name ?? 'Archived event'}
                    category={event?.category ?? 'concert'}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 p-5 flex flex-col justify-between gap-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <BookingStatusBadge status={booking.status} isPast={isPast} />
                        <span className="font-mono text-mono-sm text-primary">
                          {booking.bookingReference}
                        </span>
                        {event?.deletedAt && (
                          <span className="text-label-sm px-2 py-0.5 rounded bg-surface-container-high text-on-surface-variant">
                            Event archived
                          </span>
                        )}
                      </div>
                      <h2 className="font-headline text-title-lg text-on-surface">
                        {event ? event.name : 'Archived Event'}
                      </h2>
                      {event && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-body-sm text-on-surface-variant">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
                            {formatEventDate(event.date)}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
                            {event.venue}, {event.city}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="sm:text-right shrink-0">
                      <p className="font-headline text-title-lg text-on-surface tabular-nums">
                        {formatInrFromPaise(booking.totalPricePaise)}
                      </p>
                      <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                        {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-outline-variant">
                    <div className="flex items-center gap-3">
                      <Link
                        to={`/bookings/${booking.id}/confirmation`}
                        className="inline-flex items-center gap-1.5 text-label-lg text-primary hover:underline"
                      >
                        <Ticket className="w-4 h-4" aria-hidden="true" />
                        View ticket
                      </Link>
                      {event && !event.deletedAt && (
                        <Link
                          to={`/events/${event.id}`}
                          className="inline-flex items-center gap-1 text-label-lg text-on-surface-variant hover:text-on-surface"
                        >
                          Event page
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                      )}
                    </div>

                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => {
                          setCancelError(null);
                          setCancelTarget(booking);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-error/50 text-error text-label-lg hover:bg-error-container/30 transition-colors"
                      >
                        <XCircle className="w-4 h-4" aria-hidden="true" />
                        Cancel booking
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Cancel Confirmation Modal */}
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => {
          if (!cancelMutation.isPending) {
            setCancelTarget(null);
            setCancelError(null);
          }
        }}
        title="Cancel booking?"
        subtitle={
          cancelTarget
            ? `${cancelTarget.bookingReference} · ${cancelTarget.tickets} ${
                cancelTarget.tickets === 1 ? 'ticket' : 'tickets'
              }`
            : undefined
        }
        role="alertdialog"
      >
        <div className="space-y-4">
          <p className="text-body-sm text-on-surface-variant">
            Cancelling will permanently release your reserved seats for{' '}
            <span className="text-on-surface font-medium">
              {cancelTarget?.event?.name ?? 'this event'}
            </span>
            . A cancelled booking cannot be restored.
          </p>

          {cancelError && (
            <div
              role="alert"
              className="rounded-lg bg-error-container/40 border border-error/50 p-3 flex items-start gap-2 text-body-sm text-on-error-container"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{cancelError}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={cancelMutation.isPending}
              onClick={() => {
                setCancelTarget(null);
                setCancelError(null);
              }}
              className="px-4 py-2 rounded-lg bg-surface-container border border-outline-variant text-label-lg text-on-surface hover:bg-surface-container-highest"
            >
              Keep booking
            </button>
            <button
              type="button"
              disabled={cancelMutation.isPending}
              onClick={() => cancelTarget && cancelMutation.mutate(cancelTarget.id)}
              className="px-4 py-2 rounded-lg bg-error text-[#370003] font-medium text-label-lg hover:bg-error/90 disabled:opacity-60 inline-flex items-center gap-2"
            >
              {cancelMutation.isPending && (
                <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
              )}
              Confirm cancellation
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
