export type UserRole = 'user' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export type EventCategory = 'concert' | 'conference' | 'sports' | 'theatre';

export interface EventItem {
  id: string;
  eventCode: string;
  name: string;
  artist?: string;
  description: string;
  category: EventCategory;
  venue: string;
  city: string;
  date: string;
  ticketPricePaise: number;
  totalSeats: number;
  availableSeats: number;
  imageUrl?: string;
  createdBy: string;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type BookingStatus = 'confirmed' | 'cancelled';

export interface BookingItem {
  id: string;
  bookingReference: string;
  userId: string;
  eventId: string;
  tickets: number;
  ticketPriceAtBookingPaise: number;
  totalPricePaise: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
  event: EventItem | null;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T, M = undefined> {
  success: true;
  data: T;
  meta?: M;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Array<{ field: string; message: string }>;
  };
}

export interface AdminDashboardSummary {
  totalEvents: number;
  activeUpcomingEvents: number;
  archivedEvents: number;
  totalSeats: number;
  availableSeats: number;
  confirmedTickets: number;
}
