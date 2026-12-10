import { BookingStatus } from '../types/api';

interface BookingStatusBadgeProps {
  status: BookingStatus;
  isPast?: boolean;
}

export function BookingStatusBadge({ status, isPast = false }: BookingStatusBadgeProps) {
  if (status === 'cancelled') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-error-container text-on-error-container font-body text-label-md">
        Cancelled
      </span>
    );
  }

  if (isPast) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-body text-label-md">
        Attended
      </span>
    );
  }

  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-body text-label-md">
      Confirmed
    </span>
  );
}
