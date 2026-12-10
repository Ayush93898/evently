import { BookingItem } from '../types/api';
import { apiRequest } from './apiClient';

export async function createBookingRequest(
  eventId: string,
  tickets: number,
): Promise<BookingItem> {
  const res = await apiRequest<{ booking: BookingItem }>(`/events/${eventId}/book`, {
    method: 'POST',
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
