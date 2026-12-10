import { BookingItem } from '../types/api';
import { apiRequest } from './apiClient';

export function generateBookingIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `bk_${crypto.randomUUID()}`;
  }
  const randomPart = Math.random().toString(36).slice(2, 12);
  return `bk_${Date.now()}_${randomPart}`;
}

export async function createBookingRequest(
  eventId: string,
  tickets: number,
  idempotencyKey?: string,
): Promise<BookingItem> {
  const headers: Record<string, string> = {};
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  const res = await apiRequest<{ booking: BookingItem }>(`/events/${eventId}/book`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ tickets }),
  });
  return res.data.booking;
}

export async function fetchMyBookings(): Promise<BookingItem[]> {
  const res = await apiRequest<{ bookings: BookingItem[] }>('/bookings/me');
  return res.data.bookings;
}

export async function fetchBookingById(bookingId: string): Promise<BookingItem> {
  const res = await apiRequest<{ booking: BookingItem }>(`/bookings/${bookingId}`);
  return res.data.booking;
}

export async function cancelBookingRequest(bookingId: string): Promise<BookingItem> {
  const res = await apiRequest<{ booking: BookingItem }>(`/bookings/${bookingId}/cancel`, {
    method: 'POST',
  });
  return res.data.booking;
}
