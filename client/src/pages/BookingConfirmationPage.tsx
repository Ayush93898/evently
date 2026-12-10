import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  MapPin,
  Ticket,
} from 'lucide-react';
import { fetchBookingById } from '../services/bookingsApi';
import { EventImage } from '../components/EventImage';
import { BookingStatusBadge } from '../components/BookingStatusBadge';
import { ErrorState } from '../components/ErrorState';
import {
  CATEGORY_LABELS,
  formatEventDate,
  formatInrFromPaise,
  isPastDate,
} from '../utils/format';

export function BookingConfirmationPage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const [copied, setCopied] = useState(false);

  const bookingQuery = useQuery({
    queryKey: ['booking', bookingId],
    queryFn: () => fetchBookingById(bookingId!),
    enabled: Boolean(bookingId),
    retry: false,
  });

  async function handleCopy(ref: string) {
    try {
      await navigator.clipboard.writeText(ref);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  if (bookingQuery.isLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 animate-pulse space-y-6">
        <div className="h-12 w-64 bg-surface-container-high rounded mx-auto" />
        <div className="h-80 w-full bg-surface-container-high rounded-2xl" />
      </div>
    );
  }

  if (bookingQuery.isError || !bookingQuery.data) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <ErrorState
          title="Booking not found"
          message="We could not find this booking confirmation. It may belong to another account."
          onRetry={() => bookingQuery.refetch()}
        />
      </div>
    );
  }

  const booking = bookingQuery.data;
  const event = booking.event;
  const isPast = event ? isPastDate(event.date) : false;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      {/* Editorial Confirmation Header */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-success-container text-on-success-container mx-auto">
          <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
        </div>
        <h1 className="font-headline text-headline-md sm:text-display-sm text-on-surface">
          {booking.status === 'confirmed' ? 'Booking confirmed' : 'Booking summary'}
        </h1>
        <p className="font-body text-body-md text-on-surface-variant max-w-md mx-auto">
          {booking.status === 'confirmed'
            ? 'Your seats are locked in. Keep your booking reference handy for venue entry.'
            : 'This booking has been cancelled and your seats have been returned to the event.'}
        </p>
      </div>

      {/* Digital Ticket Card */}
      <div className="bg-surface-container border border-outline-variant rounded-2xl overflow-hidden">
        {event && (
          <div className="relative h-44 sm:h-52">
            <EventImage
              src={event.imageUrl}
              alt={event.name}
              category={event.category}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1E1F25] via-[#1E1F25]/40 to-transparent" />
            <div className="absolute bottom-4 left-6 right-6 flex items-end justify-between gap-4">
              <div>
                <span className="font-mono text-mono-sm text-secondary uppercase tracking-wider">
                  {CATEGORY_LABELS[event.category]}
                </span>
                <h2 className="font-headline text-headline-sm text-on-surface mt-0.5">
                  {event.name}
                </h2>
              </div>
              <BookingStatusBadge status={booking.status} isPast={isPast} />
            </div>
          </div>
        )}

        <div className="p-6 space-y-6">
          {/* Booking Reference Highlight */}
          <div className="bg-surface-container-low border border-outline-variant rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-label-md text-on-surface-variant">Booking reference</p>
              <p
                data-testid="booking-reference"
                className="font-mono text-title-lg text-primary tracking-wider mt-0.5"
              >
                {booking.bookingReference}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(booking.bookingReference)}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-surface-container-high border border-outline-variant text-label-lg text-on-surface hover:bg-surface-container-highest transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-success" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  Copy reference
                </>
              )}
            </button>
          </div>

          {/* Event Details */}
          {event && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-body-sm">
              <div className="flex items-start gap-3">
                <Calendar className="w-4 h-4 text-secondary shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="text-on-surface-variant">Date &amp; time</p>
                  <p className="text-on-surface font-medium mt-0.5">
                    {formatEventDate(event.date)}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-secondary shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="text-on-surface-variant">Venue</p>
                  <p className="text-on-surface font-medium mt-0.5">
                    {event.venue}, {event.city}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Price Snapshot Breakdown */}
          <div className="border-t border-outline-variant pt-5 space-y-2.5 text-body-sm">
            <div className="flex items-center justify-between">
              <span className="text-on-surface-variant">Tickets</span>
              <span className="font-mono text-on-surface tabular-nums">
                {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-on-surface-variant">Price per ticket (at booking)</span>
              <span className="font-mono text-on-surface tabular-nums">
                {formatInrFromPaise(booking.ticketPriceAtBookingPaise)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-outline-variant">
              <span className="text-body-md font-medium text-on-surface">Total paid</span>
              <span className="font-headline text-title-lg text-on-surface tabular-nums">
                {formatInrFromPaise(booking.totalPricePaise)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
        <Link
          to="/bookings"
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-primary-container text-on-primary-container font-medium text-body-md hover:bg-primary-container/90 transition-colors"
        >
          <Ticket className="w-4 h-4" aria-hidden="true" />
          View my bookings
        </Link>
        <Link
          to="/search"
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-surface-container-high border border-outline-variant text-on-surface font-medium text-body-md hover:bg-surface-container-highest transition-colors"
        >
          Explore more events
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
