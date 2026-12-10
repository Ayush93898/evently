import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Users,
} from 'lucide-react';
import { fetchEventById } from '../services/eventsApi';
import { createBookingRequest, generateBookingIdempotencyKey } from '../services/bookingsApi';
import { ApiClientError } from '../services/apiClient';
import { useAuth } from '../features/auth/AuthContext';
import { EventImage } from '../components/EventImage';
import { ErrorState } from '../components/ErrorState';
import { CATEGORY_LABELS, formatEventDate, formatInrFromPaise, isPastDate } from '../utils/format';

interface BookingIntent {
  eventId: string;
  tickets: number;
  key: string;
}

export function EventDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();

  const [tickets, setTickets] = useState(1);
  const [bookingError, setBookingError] = useState<{ code: string; message: string } | null>(null);
  const bookingIntentRef = useRef<BookingIntent | null>(null);

  // Reset booking intent when navigating to a different event
  useEffect(() => {
    bookingIntentRef.current = null;
    setBookingError(null);
    setTickets(1);
  }, [id]);

  function getOrCreateBookingIntentKey(eventId: string, ticketCount: number): string {
    const existing = bookingIntentRef.current;
    if (existing && existing.eventId === eventId && existing.tickets === ticketCount) {
      return existing.key;
    }
    const nextKey = generateBookingIdempotencyKey();
    bookingIntentRef.current = { eventId, tickets: ticketCount, key: nextKey };
    return nextKey;
  }

  const eventQuery = useQuery({
    queryKey: ['event', id],
    queryFn: () => fetchEventById(id!),
    enabled: Boolean(id),
    retry: false,
  });

  const bookMutation = useMutation({
    mutationFn: ({ count, idempotencyKey }: { count: number; idempotencyKey: string }) =>
      createBookingRequest(id!, count, idempotencyKey),
    onSuccess: (booking) => {
      bookingIntentRef.current = null;
      setBookingError(null);
      queryClient.invalidateQueries({ queryKey: ['event', id] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      queryClient.setQueryData(['booking', booking.id], booking);
      navigate(`/bookings/${booking.id}/confirmation`);
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        if (err.code === 'AMBIGUOUS_COMMIT_RESULT') {
          setBookingError({
            code: err.code,
            message:
              'We could not confirm whether your booking completed. Check My Bookings first, or click retry to safely reuse the same booking key without double-booking.',
          });
          return;
        }

        // Non-retryable terminal errors clear the intent only if the user must change inputs
        if (err.code === 'INSUFFICIENT_SEATS' || err.status === 409) {
          queryClient.invalidateQueries({ queryKey: ['event', id] });
        }

        setBookingError({ code: err.code, message: err.message });
      } else {
        setBookingError({
          code: 'NETWORK_ERROR',
          message:
            'Network interruption while booking. You can safely retry using the same booking key without being charged twice.',
        });
      }
    },
  });

  if (eventQuery.isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 animate-pulse">
        <div className="h-5 w-32 bg-surface-container-high rounded" />
        <div className="aspect-[21/9] w-full bg-surface-container-high rounded-2xl" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            <div className="h-10 w-3/4 bg-surface-container-high rounded" />
            <div className="h-5 w-1/2 bg-surface-container-high rounded" />
            <div className="h-32 w-full bg-surface-container-high rounded-xl" />
          </div>
          <div className="lg:col-span-5">
            <div className="h-80 w-full bg-surface-container-high rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (eventQuery.isError || !eventQuery.data) {
    const isNotFound =
      eventQuery.error instanceof ApiClientError && eventQuery.error.status === 404;
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <Link
          to="/search"
          className="inline-flex items-center gap-2 text-body-sm text-on-surface-variant hover:text-on-surface mb-6"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to explore
        </Link>
        <ErrorState
          title={isNotFound ? 'Event not found' : 'Could not load event details'}
          message={
            isNotFound
              ? 'This event may have been archived or the link is no longer valid.'
              : 'Something went wrong while fetching this event.'
          }
          onRetry={isNotFound ? undefined : () => eventQuery.refetch()}
        />
      </div>
    );
  }

  const event = eventQuery.data;
  const isPast = isPastDate(event.date);
  const isArchived = Boolean(event.deletedAt);
  const isSoldOut = event.availableSeats <= 0;
  const maxSelectable = Math.min(10, Math.max(event.availableSeats, 1));
  const effectiveTickets = Math.min(tickets, maxSelectable);
  const totalPricePaise = event.ticketPricePaise * effectiveTickets;
  const isLowSeats = event.availableSeats > 0 && event.availableSeats <= 20;

  const seatsPercent =
    event.totalSeats > 0
      ? Math.round(((event.totalSeats - event.availableSeats) / event.totalSeats) * 100)
      : 0;

  const loginRedirect = `/auth?redirect=${encodeURIComponent(location.pathname)}`;

  function handleTicketChange(nextTickets: number) {
    bookingIntentRef.current = null;
    setBookingError(null);
    setTickets(nextTickets);
  }

  function handleConfirmBooking() {
    const idempotencyKey = getOrCreateBookingIntentKey(id!, effectiveTickets);
    bookMutation.mutate({ count: effectiveTickets, idempotencyKey });
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/search"
          className="inline-flex items-center gap-2 text-body-sm text-on-surface-variant hover:text-on-surface transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to events
        </Link>
        <span className="font-mono text-mono-sm text-on-surface-variant bg-surface-container px-2.5 py-1 rounded border border-outline-variant">
          {event.eventCode}
        </span>
      </div>

      {/* Cinematic 21:9 Hero Cover */}
      <div className="relative rounded-2xl overflow-hidden border border-outline-variant bg-surface-container-low">
        <div className="aspect-[16/9] sm:aspect-[21/9] w-full relative">
          <EventImage
            src={event.imageUrl}
            alt={event.name}
            category={event.category}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#111318] via-[#111318]/45 to-transparent" />
          <div className="absolute bottom-0 inset-x-0 p-5 sm:p-8 flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded bg-surface-container-lowest/85 backdrop-blur-sm border border-outline-variant font-mono text-mono-sm text-secondary uppercase tracking-wider">
                {CATEGORY_LABELS[event.category]}
              </span>
              {isArchived && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded bg-surface-container-high border border-outline-variant text-label-md text-on-surface-variant">
                  Archived
                </span>
              )}
              {isPast && !isArchived && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded bg-surface-container-high border border-outline-variant text-label-md text-on-surface-variant">
                  Past event
                </span>
              )}
              {!isPast && !isArchived && isSoldOut && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded bg-error-container text-on-error-container text-label-md">
                  Sold out
                </span>
              )}
              {!isPast && !isArchived && isLowSeats && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded bg-warning-container text-on-warning-container text-label-md">
                  Only {event.availableSeats} seats left
                </span>
              )}
            </div>
            <h1 className="font-headline text-headline-md sm:text-display-md text-on-surface max-w-3xl">
              {event.name}
            </h1>
            {event.artist && (
              <p className="font-body text-title-sm sm:text-title-md text-primary">
                Featuring {event.artist}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Main 7/5 Content & Sticky Booking Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left 7 cols: Event details */}
        <div className="lg:col-span-7 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-surface-container-low border border-outline-variant rounded-xl p-4 flex items-start gap-3">
              <Calendar className="w-5 h-5 text-secondary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-label-md text-on-surface-variant">Date &amp; time</p>
                <p className="text-body-md text-on-surface font-medium mt-0.5">
                  {formatEventDate(event.date)}
                </p>
              </div>
            </div>
            <div className="bg-surface-container-low border border-outline-variant rounded-xl p-4 flex items-start gap-3">
              <MapPin className="w-5 h-5 text-secondary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-label-md text-on-surface-variant">Venue</p>
                <p className="text-body-md text-on-surface font-medium mt-0.5">{event.venue}</p>
                <p className="text-body-sm text-on-surface-variant">{event.city}</p>
              </div>
            </div>
          </div>

          <section className="bg-surface-container-low border border-outline-variant rounded-xl p-6 space-y-3">
            <h2 className="font-headline text-title-lg text-on-surface">About this event</h2>
            <p className="font-body text-body-md text-on-surface-variant leading-relaxed whitespace-pre-line">
              {event.description}
            </p>
          </section>

          <section className="bg-surface-container-low border border-outline-variant rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-headline text-title-lg text-on-surface">Venue capacity</h2>
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {event.availableSeats} of {event.totalSeats} seats available
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
              <div
                className="h-full bg-primary-container transition-all"
                style={{ width: `${Math.min(100, Math.max(0, seatsPercent))}%` }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-body-sm text-on-surface-variant">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                <span>Instant digital confirmation</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-secondary shrink-0" aria-hidden="true" />
                <span>Atomic seat reservation</span>
              </div>
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                <span>Up to 10 tickets per booking</span>
              </div>
            </div>
          </section>
        </div>

        {/* Right 5 cols: Sticky Booking Panel */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24">
          <div
            className="bg-surface-container border border-outline-variant rounded-xl p-6 space-y-5"
            aria-label="Ticket booking panel"
          >
            <div className="flex items-baseline justify-between gap-4 border-b border-outline-variant pb-4">
              <div>
                <p className="text-label-md text-on-surface-variant">Ticket price</p>
                <p className="font-headline text-headline-md text-on-surface tabular-nums mt-0.5">
                  {formatInrFromPaise(event.ticketPricePaise)}
                  <span className="font-body text-body-sm text-on-surface-variant font-normal">
                    {' '}
                    / ticket
                  </span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-label-md text-on-surface-variant">Seats available</p>
                <p
                  className={`font-mono text-title-md tabular-nums mt-0.5 ${
                    isSoldOut ? 'text-error' : isLowSeats ? 'text-warning' : 'text-success'
                  }`}
                >
                  {event.availableSeats}
                </p>
              </div>
            </div>

            {/* State 1: Archived */}
            {isArchived ? (
              <div className="rounded-lg bg-surface-container-high border border-outline-variant p-4 space-y-2">
                <div className="flex items-center gap-2 text-on-surface font-medium text-body-md">
                  <Clock className="w-4 h-4 text-on-surface-variant" aria-hidden="true" />
                  Event archived
                </div>
                <p className="text-body-sm text-on-surface-variant">
                  This event is no longer open for new bookings. Existing bookings remain visible in
                  My bookings.
                </p>
                <Link
                  to="/search"
                  className="mt-2 inline-flex w-full items-center justify-center px-4 py-2.5 rounded-lg bg-surface-container-highest text-on-surface text-label-lg hover:bg-surface-container-low transition-colors"
                >
                  Explore upcoming events
                </Link>
              </div>
            ) : /* State 2: Past Event */
            isPast ? (
              <div className="rounded-lg bg-surface-container-high border border-outline-variant p-4 space-y-2">
                <div className="flex items-center gap-2 text-on-surface font-medium text-body-md">
                  <Clock className="w-4 h-4 text-on-surface-variant" aria-hidden="true" />
                  Event has already passed
                </div>
                <p className="text-body-sm text-on-surface-variant">
                  Ticket sales have closed because this event date is in the past.
                </p>
                <Link
                  to="/search"
                  className="mt-2 inline-flex w-full items-center justify-center px-4 py-2.5 rounded-lg bg-surface-container-highest text-on-surface text-label-lg hover:bg-surface-container-low transition-colors"
                >
                  Browse upcoming events
                </Link>
              </div>
            ) : /* State 3: Sold Out */
            isSoldOut ? (
              <div className="rounded-lg bg-error-container/30 border border-error/40 p-4 space-y-2">
                <div className="flex items-center gap-2 text-on-error-container font-medium text-body-md">
                  <Ticket className="w-4 h-4" aria-hidden="true" />
                  Sold out
                </div>
                <p className="text-body-sm text-on-error-container/90">
                  All {event.totalSeats} seats for this event have been booked. Check back later in
                  case seats are released or added.
                </p>
                <Link
                  to="/search"
                  className="mt-2 inline-flex w-full items-center justify-center px-4 py-2.5 rounded-lg bg-surface-container-high border border-outline-variant text-on-surface text-label-lg hover:bg-surface-container-highest transition-colors"
                >
                  Explore other events
                </Link>
              </div>
            ) : /* State 4: Login Required */
            !authLoading && !isAuthenticated ? (
              <div className="space-y-4">
                <div className="rounded-lg bg-surface-container-high border border-outline-variant p-4 space-y-2">
                  <div className="flex items-center gap-2 text-on-surface font-medium text-body-md">
                    <Lock className="w-4 h-4 text-primary" aria-hidden="true" />
                    Sign in to book tickets
                  </div>
                  <p className="text-body-sm text-on-surface-variant">
                    Sign in or create an Evently account to reserve seats and manage your bookings.
                  </p>
                </div>
                <Link
                  to={loginRedirect}
                  className="inline-flex w-full items-center justify-center gap-2 px-5 py-3 rounded-lg bg-primary-container text-on-primary-container font-medium text-body-md hover:bg-primary-container/90 transition-colors"
                >
                  Sign in to continue
                </Link>
              </div>
            ) : (
              /* State 5: Available & Authenticated (with Insufficient Seats / Ambiguous Commit / Failure handling) */
              <div className="space-y-5">
                {bookingError && (
                  <div
                    role="alert"
                    className="rounded-lg bg-error-container/40 border border-error/50 p-3.5 flex items-start gap-2.5 text-on-error-container"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-1.5 text-body-sm">
                      <p className="font-medium">
                        {bookingError.code === 'INSUFFICIENT_SEATS'
                          ? 'Insufficient seats remaining'
                          : bookingError.code === 'AMBIGUOUS_COMMIT_RESULT'
                            ? 'Booking confirmation pending'
                            : 'Booking could not be completed'}
                      </p>
                      <p className="opacity-90">{bookingError.message}</p>
                      {bookingError.code === 'AMBIGUOUS_COMMIT_RESULT' && (
                        <Link
                          to="/bookings"
                          className="inline-flex items-center font-medium underline underline-offset-2 text-on-error-container"
                        >
                          Check My Bookings
                        </Link>
                      )}
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label
                      htmlFor="ticket-quantity"
                      className="text-label-lg text-on-surface font-medium"
                    >
                      Tickets
                    </label>
                    <span className="text-body-sm text-on-surface-variant">
                      Max {maxSelectable} per booking
                    </span>
                  </div>
                  <div className="flex items-center justify-between bg-surface-container-low border border-outline-variant rounded-lg p-2">
                    <button
                      type="button"
                      aria-label="Decrease tickets"
                      disabled={effectiveTickets <= 1 || bookMutation.isPending}
                      onClick={() => handleTicketChange(Math.max(1, tickets - 1))}
                      className="w-10 h-10 rounded-md bg-surface-container-high text-on-surface flex items-center justify-center hover:bg-surface-container-highest disabled:opacity-40 transition-colors"
                    >
                      <Minus className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <output
                      id="ticket-quantity"
                      aria-live="polite"
                      className="font-mono text-title-lg text-on-surface tabular-nums px-4"
                    >
                      {effectiveTickets}
                    </output>
                    <button
                      type="button"
                      aria-label="Increase tickets"
                      disabled={effectiveTickets >= maxSelectable || bookMutation.isPending}
                      onClick={() => handleTicketChange(Math.min(maxSelectable, tickets + 1))}
                      className="w-10 h-10 rounded-md bg-surface-container-high text-on-surface flex items-center justify-center hover:bg-surface-container-highest disabled:opacity-40 transition-colors"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Price Breakdown */}
                <div className="bg-surface-container-low border border-outline-variant rounded-lg p-4 space-y-2.5 text-body-sm">
                  <div className="flex items-center justify-between text-on-surface-variant">
                    <span>
                      {effectiveTickets} × {formatInrFromPaise(event.ticketPricePaise)}
                    </span>
                    <span className="font-mono tabular-nums text-on-surface">
                      {formatInrFromPaise(totalPricePaise)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-on-surface-variant">
                    <span>Platform fee</span>
                    <span className="font-mono text-success">₹0</span>
                  </div>
                  <div className="border-t border-outline-variant pt-2.5 flex items-center justify-between">
                    <span className="text-body-md font-medium text-on-surface">Total payable</span>
                    <span className="font-headline text-title-lg text-on-surface tabular-nums">
                      {formatInrFromPaise(totalPricePaise)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={bookMutation.isPending || authLoading}
                  onClick={handleConfirmBooking}
                  className="w-full py-3 px-5 rounded-lg bg-primary-container text-on-primary-container font-medium text-body-md hover:bg-primary-container/90 disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
                >
                  {bookMutation.isPending ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                      Confirming seats...
                    </>
                  ) : (
                    <>
                      <Ticket className="w-4 h-4" aria-hidden="true" />
                      {bookingError?.code === 'AMBIGUOUS_COMMIT_RESULT' ||
                      bookingError?.code === 'NETWORK_ERROR'
                        ? `Retry booking · ${formatInrFromPaise(totalPricePaise)}`
                        : `Confirm booking · ${formatInrFromPaise(totalPricePaise)}`}
                    </>
                  )}
                </button>

                <p className="text-center text-body-sm text-on-surface-variant">
                  Booking as <span className="text-on-surface font-medium">{user?.name}</span>.
                  Seats are reserved atomically upon confirmation.
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
