import {
  AdminDashboardSummary,
  EventCategory,
  EventItem,
  PaginationMeta,
} from '../types/api';
import { apiRequest } from './apiClient';

export interface EventQueryParams {
  q?: string;
  category?: EventCategory | '';
  city?: string;
  venue?: string;
  dateFrom?: string;
  dateTo?: string;
  sort?: 'date_asc' | 'price_asc' | 'price_desc';
  page?: number;
  limit?: number;
  includeArchived?: boolean;
}

function buildQueryString(params: EventQueryParams): string {
  const sp = new URLSearchParams();
  if (params.q?.trim()) sp.set('q', params.q.trim());
  if (params.category) sp.set('category', params.category);
  if (params.city?.trim()) sp.set('city', params.city.trim());
  if (params.venue?.trim()) sp.set('venue', params.venue.trim());
  if (params.dateFrom) sp.set('dateFrom', params.dateFrom);
  if (params.dateTo) sp.set('dateTo', params.dateTo);
  if (params.sort) sp.set('sort', params.sort);
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.includeArchived) sp.set('includeArchived', 'true');
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export async function fetchEvents(
  params: EventQueryParams = {},
): Promise<{ events: EventItem[]; meta: PaginationMeta }> {
  const res = await apiRequest<{ events: EventItem[] }, PaginationMeta>(
    `/events/search${buildQueryString(params)}`,
  );
  return {
    events: res.data.events,
    meta: res.meta ?? { page: 1, limit: 12, total: res.data.events.length, totalPages: 1 },
  };
}

export async function fetchEventById(id: string): Promise<EventItem> {
  const res = await apiRequest<{ event: EventItem }>(`/events/${id}`);
  return res.data.event;
}

export async function fetchAdminEvents(
  params: EventQueryParams = {},
): Promise<{ events: EventItem[]; meta: PaginationMeta }> {
  const res = await apiRequest<{ events: EventItem[] }, PaginationMeta>(
    `/admin/events${buildQueryString(params)}`,
  );
  return {
    events: res.data.events,
    meta: res.meta ?? { page: 1, limit: 12, total: res.data.events.length, totalPages: 1 },
  };
}

export async function fetchAdminSummary(): Promise<AdminDashboardSummary> {
  const res = await apiRequest<AdminDashboardSummary>('/admin/dashboard/summary');
  return res.data;
}

export interface CreateEventPayload {
  eventCode?: string;
  name: string;
  artist?: string;
  description: string;
  category: EventCategory;
  venue: string;
  city: string;
  date: string;
  ticketPricePaise: number;
  totalSeats: number;
  imageUrl?: string;
}

export type UpdateEventPayload = Omit<Partial<CreateEventPayload>, 'totalSeats' | 'eventCode'>;

export async function createEventRequest(payload: CreateEventPayload): Promise<EventItem> {
  const res = await apiRequest<{ event: EventItem }>('/events', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.data.event;
}

export async function updateEventRequest(
  id: string,
  payload: UpdateEventPayload,
): Promise<EventItem> {
  const res = await apiRequest<{ event: EventItem }>(`/events/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return res.data.event;
}

export async function addSeatsRequest(id: string, seats: number): Promise<EventItem> {
  const res = await apiRequest<{ event: EventItem }>(`/events/${id}/add-seats`, {
    method: 'POST',
    body: JSON.stringify({ seats }),
  });
  return res.data.event;
}

export async function archiveEventRequest(id: string): Promise<EventItem> {
  const res = await apiRequest<{ event: EventItem }>(`/events/${id}`, {
    method: 'DELETE',
  });
  return res.data.event;
}
