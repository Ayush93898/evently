import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  Archive,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Edit3,
  LayoutDashboard,
  Plus,
  PlusCircle,
  RefreshCw,
  Search,
  Ticket,
  Users,
} from 'lucide-react';
import {
  addSeatsRequest,
  archiveEventRequest,
  createEventRequest,
  fetchAdminEvents,
  fetchAdminSummary,
  updateEventRequest,
} from '../services/eventsApi';
import { ApiClientError } from '../services/apiClient';
import { EventCategory, EventItem } from '../types/api';
import { EventImage } from '../components/EventImage';
import { Modal } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import {
  CATEGORY_LABELS,
  CATEGORY_OPTIONS,
  formatInrFromPaise,
  formatShortDate,
  isPastDate,
  toDateTimeLocalValue,
} from '../utils/format';

const eventFormSchema = z.object({
  name: z.string().trim().min(3, 'Event name must be at least 3 characters').max(140),
  artist: z.string().trim().max(120).optional().or(z.literal('')),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(3000),
  category: z.enum(['concert', 'conference', 'sports', 'theatre']),
  venue: z.string().trim().min(2, 'Venue is required').max(140),
  city: z.string().trim().min(2, 'City is required').max(80),
  date: z.string().min(1, 'Date and time are required'),
  priceRupees: z.coerce
    .number()
    .min(0, 'Price must be 0 or greater')
    .max(500000, 'Price exceeds maximum'),
  totalSeats: z.coerce
    .number()
    .int('Seats must be a whole number')
    .min(1, 'At least 1 seat is required')
    .max(200000)
    .optional(),
  imageUrl: z
    .string()
    .trim()
    .refine(
      (val) => val === '' || /^https?:\/\/.+/.test(val),
      'Image URL must start with http:// or https://',
    )
    .optional()
    .or(z.literal('')),
});

type EventFormValues = z.infer<typeof eventFormSchema>;

export function AdminPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<EventCategory | ''>('');
  const [includeArchived, setIncludeArchived] = useState(true);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [seatTarget, setSeatTarget] = useState<EventItem | null>(null);
  const [seatsToAdd, setSeatsToAdd] = useState('50');
  const [seatError, setSeatError] = useState<string | null>(null);

  const [archiveTarget, setArchiveTarget] = useState<EventItem | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const summaryQuery = useQuery({
    queryKey: ['admin-summary'],
    queryFn: fetchAdminSummary,
  });

  const eventsQuery = useQuery({
    queryKey: ['admin-events', { search, category, includeArchived, page }],
    queryFn: () =>
      fetchAdminEvents({
        q: search || undefined,
        category: category || undefined,
        includeArchived,
        page,
        limit: 10,
      }),
  });

  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: {
      name: '',
      artist: '',
      description: '',
      category: 'concert',
      venue: '',
      city: '',
      date: '',
      priceRupees: 1499,
      totalSeats: 200,
      imageUrl: '',
    },
  });

  const watchedImageUrl = form.watch('imageUrl');
  const watchedCategory = form.watch('category');
  const watchedName = form.watch('name');

  useEffect(() => {
    if (!formOpen) return;
    setFormError(null);
    if (editingEvent) {
      form.reset({
        name: editingEvent.name,
        artist: editingEvent.artist ?? '',
        description: editingEvent.description,
        category: editingEvent.category,
        venue: editingEvent.venue,
        city: editingEvent.city,
        date: toDateTimeLocalValue(editingEvent.date),
        priceRupees: editingEvent.ticketPricePaise / 100,
        totalSeats: editingEvent.totalSeats,
        imageUrl: editingEvent.imageUrl ?? '',
      });
    } else {
      const defaultFuture = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
      form.reset({
        name: '',
        artist: '',
        description: '',
        category: 'concert',
        venue: '',
        city: '',
        date: toDateTimeLocalValue(defaultFuture.toISOString()),
        priceRupees: 1499,
        totalSeats: 200,
        imageUrl: '',
      });
    }
  }, [formOpen, editingEvent, form]);

  function invalidateAdminData() {
    queryClient.invalidateQueries({ queryKey: ['admin-events'] });
    queryClient.invalidateQueries({ queryKey: ['admin-summary'] });
    queryClient.invalidateQueries({ queryKey: ['events'] });
  }

  const saveMutation = useMutation({
    mutationFn: async (values: EventFormValues) => {
      const isoDate = new Date(values.date).toISOString();
      const ticketPricePaise = Math.round(values.priceRupees * 100);
      const imageUrl = values.imageUrl?.trim() ? values.imageUrl.trim() : undefined;
      const artist = values.artist?.trim() ? values.artist.trim() : undefined;

      if (editingEvent) {
        return updateEventRequest(editingEvent.id, {
          name: values.name,
          artist,
          description: values.description,
          category: values.category,
          venue: values.venue,
          city: values.city,
          date: isoDate,
          ticketPricePaise,
          imageUrl,
        });
      }

      return createEventRequest({
        name: values.name,
        artist,
        description: values.description,
        category: values.category,
        venue: values.venue,
        city: values.city,
        date: isoDate,
        ticketPricePaise,
        totalSeats: values.totalSeats ?? 100,
        imageUrl,
      });
    },
    onSuccess: () => {
      setFormOpen(false);
      setEditingEvent(null);
      setFormError(null);
      invalidateAdminData();
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        setFormError(err.message);
      } else {
        setFormError('Could not save event. Please verify your inputs and try again.');
      }
    },
  });

  const addSeatsMutation = useMutation({
    mutationFn: ({ id, seats }: { id: string; seats: number }) => addSeatsRequest(id, seats),
    onSuccess: () => {
      setSeatTarget(null);
      setSeatError(null);
      invalidateAdminData();
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        setSeatError(err.message);
      } else {
        setSeatError('Unable to add seats right now.');
      }
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => archiveEventRequest(id),
    onSuccess: () => {
      setArchiveTarget(null);
      setArchiveError(null);
      invalidateAdminData();
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        setArchiveError(err.message);
      } else {
        setArchiveError('Unable to archive event right now.');
      }
    },
  });

  const parsedSeatsToAdd = Number.parseInt(seatsToAdd, 10);
  const validSeatsToAdd = Number.isInteger(parsedSeatsToAdd) && parsedSeatsToAdd > 0;

  const summary = summaryQuery.data;
  const events = eventsQuery.data?.events ?? [];
  const meta = eventsQuery.data?.meta;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      <div className="flex flex-col lg:flex-row gap-8">
        {/* Desktop 240px Sidebar */}
        <aside className="lg:w-60 shrink-0 space-y-6">
          <div className="bg-surface-container-low border border-outline-variant rounded-xl p-4 space-y-4">
            <div className="flex items-center gap-2.5 text-on-surface">
              <LayoutDashboard className="w-5 h-5 text-primary" aria-hidden="true" />
              <div>
                <p className="font-headline text-title-sm">Admin studio</p>
                <p className="text-label-sm text-on-surface-variant">Event operations</p>
              </div>
            </div>
            <nav aria-label="Admin sections" className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  setCategory('');
                  setIncludeArchived(true);
                  setPage(1);
                }}
                className={`w-full text-left px-3 py-2 rounded-lg text-label-lg transition-colors ${
                  category === ''
                    ? 'bg-primary-container/20 text-primary font-medium'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                }`}
              >
                All events
              </button>
              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setCategory(opt.value);
                    setPage(1);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-lg text-label-lg transition-colors ${
                    category === opt.value
                      ? 'bg-primary-container/20 text-primary font-medium'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </nav>
            <div className="pt-3 border-t border-outline-variant">
              <button
                type="button"
                onClick={() => {
                  setEditingEvent(null);
                  setFormOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary-container text-on-primary-container font-medium text-label-lg hover:bg-primary-container/90 transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Create event
              </button>
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 space-y-6">
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="font-headline text-headline-md sm:text-display-sm text-on-surface">
                Event management
              </h1>
              <p className="font-body text-body-md text-on-surface-variant mt-1">
                Create events, manage venue capacity, and monitor live seat availability.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingEvent(null);
                setFormOpen(true);
              }}
              className="lg:hidden inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary-container text-on-primary-container font-medium text-label-lg"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Create event
            </button>
          </header>

          {/* Metrics Row */}
          <section aria-label="Platform metrics" className="grid grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-surface-container border border-outline-variant rounded-xl p-4">
              <div className="flex items-center justify-between text-on-surface-variant">
                <span className="text-label-md">Total events</span>
                <Calendar className="w-4 h-4 text-secondary" aria-hidden="true" />
              </div>
              <p className="font-headline text-headline-md text-on-surface tabular-nums mt-2">
                {summary ? summary.totalEvents : '—'}
              </p>
              <p className="text-body-sm text-on-surface-variant mt-0.5">
                {summary ? `${summary.archivedEvents} archived` : 'Loading...'}
              </p>
            </div>

            <div className="bg-surface-container border border-outline-variant rounded-xl p-4">
              <div className="flex items-center justify-between text-on-surface-variant">
                <span className="text-label-md">Active upcoming</span>
                <Calendar className="w-4 h-4 text-success" aria-hidden="true" />
              </div>
              <p className="font-headline text-headline-md text-on-surface tabular-nums mt-2">
                {summary ? summary.activeUpcomingEvents : '—'}
              </p>
              <p className="text-body-sm text-on-surface-variant mt-0.5">Open for discovery</p>
            </div>

            <div className="bg-surface-container border border-outline-variant rounded-xl p-4">
              <div className="flex items-center justify-between text-on-surface-variant">
                <span className="text-label-md">Confirmed tickets</span>
                <Ticket className="w-4 h-4 text-primary" aria-hidden="true" />
              </div>
              <p className="font-headline text-headline-md text-on-surface tabular-nums mt-2">
                {summary ? summary.confirmedTickets.toLocaleString('en-IN') : '—'}
              </p>
              <p className="text-body-sm text-on-surface-variant mt-0.5">Active bookings</p>
            </div>

            <div className="bg-surface-container border border-outline-variant rounded-xl p-4">
              <div className="flex items-center justify-between text-on-surface-variant">
                <span className="text-label-md">Seats available</span>
                <Users className="w-4 h-4 text-secondary" aria-hidden="true" />
              </div>
              <p className="font-headline text-headline-md text-on-surface tabular-nums mt-2">
                {summary ? summary.availableSeats.toLocaleString('en-IN') : '—'}
              </p>
              <p className="text-body-sm text-on-surface-variant mt-0.5 tabular-nums">
                {summary ? `of ${summary.totalSeats.toLocaleString('en-IN')} total` : 'Loading...'}
              </p>
            </div>
          </section>

          {/* Filter Bar */}
          <div className="bg-surface-container-low border border-outline-variant rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by event name, venue, city, or code..."
                aria-label="Search admin events"
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
              />
            </div>

            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as EventCategory | '');
                setPage(1);
              }}
              aria-label="Filter by category"
              className="px-3 py-2 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="">All categories</option>
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 text-body-sm text-on-surface-variant cursor-pointer select-none px-1">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => {
                  setIncludeArchived(e.target.checked);
                  setPage(1);
                }}
                className="rounded border-outline-variant bg-surface-container text-primary-container focus:ring-primary"
              />
              Show archived
            </label>
          </div>

          {/* Events List / Table */}
          {eventsQuery.isLoading ? (
            <div className="space-y-3 animate-pulse">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-20 bg-surface-container-high rounded-xl" />
              ))}
            </div>
          ) : eventsQuery.isError ? (
            <ErrorState
              title="Could not load events"
              message="Unable to fetch the event catalog."
              onRetry={() => eventsQuery.refetch()}
            />
          ) : events.length === 0 ? (
            <EmptyState
              title="No matching events"
              description="Adjust your search or create a new event to populate the schedule."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setEditingEvent(null);
                    setFormOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary-container text-on-primary-container text-label-lg"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Create event
                </button>
              }
            />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block bg-surface-container border border-outline-variant rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-outline-variant bg-surface-container-low text-label-md text-on-surface-variant">
                        <th className="py-3 px-4 font-medium">Event</th>
                        <th className="py-3 px-4 font-medium">Date</th>
                        <th className="py-3 px-4 font-medium">Price</th>
                        <th className="py-3 px-4 font-medium">Seats</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant text-body-sm">
                      {events.map((ev) => {
                        const archived = Boolean(ev.deletedAt);
                        const past = isPastDate(ev.date);
                        return (
                          <tr
                            key={ev.id}
                            data-testid={`admin-event-row-${ev.eventCode}`}
                            className="hover:bg-surface-container-high/50 transition-colors"
                          >
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-3">
                                <div className="w-12 h-9 rounded overflow-hidden shrink-0 bg-surface-container-low">
                                  <EventImage
                                    src={ev.imageUrl}
                                    alt={ev.name}
                                    category={ev.category}
                                    compact
                                  />
                                </div>
                                <div className="min-w-0">
                                  <Link
                                    to={`/events/${ev.id}`}
                                    className="font-medium text-on-surface hover:text-primary line-clamp-1"
                                  >
                                    {ev.name}
                                  </Link>
                                  <p className="text-label-sm text-on-surface-variant truncate">
                                    <span className="font-mono">{ev.eventCode}</span> · {ev.venue},{' '}
                                    {ev.city}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap text-on-surface-variant">
                              {formatShortDate(ev.date)}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums text-on-surface">
                              {formatInrFromPaise(ev.ticketPricePaise)}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums text-on-surface">
                              {ev.availableSeats} / {ev.totalSeats}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              {archived ? (
                                <span className="px-2 py-0.5 rounded-full bg-surface-container-highest text-on-surface-variant text-label-sm">
                                  Archived
                                </span>
                              ) : past ? (
                                <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant text-label-sm">
                                  Past
                                </span>
                              ) : ev.availableSeats === 0 ? (
                                <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container text-label-sm">
                                  Sold out
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container text-label-sm">
                                  Active
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={archived}
                                  onClick={() => {
                                    setEditingEvent(ev);
                                    setFormOpen(true);
                                  }}
                                  aria-label={`Edit ${ev.name}`}
                                  title="Edit event"
                                  className="p-2 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest disabled:opacity-35"
                                >
                                  <Edit3 className="w-4 h-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={archived}
                                  onClick={() => {
                                    setSeatError(null);
                                    setSeatsToAdd('50');
                                    setSeatTarget(ev);
                                  }}
                                  aria-label={`Add seats to ${ev.name}`}
                                  title="Add seats"
                                  className="p-2 rounded-lg text-on-surface-variant hover:text-secondary hover:bg-surface-container-highest disabled:opacity-35"
                                >
                                  <PlusCircle className="w-4 h-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={archived}
                                  onClick={() => {
                                    setArchiveError(null);
                                    setArchiveTarget(ev);
                                  }}
                                  aria-label={`Archive ${ev.name}`}
                                  title="Archive event"
                                  className="p-2 rounded-lg text-on-surface-variant hover:text-error hover:bg-surface-container-highest disabled:opacity-35"
                                >
                                  <Archive className="w-4 h-4" aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Card List (Zero Horizontal Overflow) */}
              <div className="md:hidden space-y-3">
                {events.map((ev) => {
                  const archived = Boolean(ev.deletedAt);
                  return (
                    <article
                      key={ev.id}
                      className="bg-surface-container border border-outline-variant rounded-xl p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <span className="font-mono text-mono-sm text-secondary">
                            {ev.eventCode} · {CATEGORY_LABELS[ev.category]}
                          </span>
                          <h3 className="font-headline text-title-md text-on-surface mt-0.5">
                            {ev.name}
                          </h3>
                          <p className="text-body-sm text-on-surface-variant">
                            {ev.venue}, {ev.city} · {formatShortDate(ev.date)}
                          </p>
                        </div>
                        <span className="font-mono text-body-md text-on-surface tabular-nums shrink-0">
                          {formatInrFromPaise(ev.ticketPricePaise)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-body-sm pt-2 border-t border-outline-variant">
                        <span className="font-mono text-on-surface-variant tabular-nums">
                          {ev.availableSeats} / {ev.totalSeats} seats
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={archived}
                            onClick={() => {
                              setEditingEvent(ev);
                              setFormOpen(true);
                            }}
                            className="px-2.5 py-1 rounded bg-surface-container-high text-label-md text-on-surface disabled:opacity-40"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={archived}
                            onClick={() => {
                              setSeatError(null);
                              setSeatsToAdd('50');
                              setSeatTarget(ev);
                            }}
                            className="px-2.5 py-1 rounded bg-surface-container-high text-label-md text-secondary disabled:opacity-40"
                          >
                            +Seats
                          </button>
                          <button
                            type="button"
                            disabled={archived}
                            onClick={() => {
                              setArchiveError(null);
                              setArchiveTarget(ev);
                            }}
                            className="px-2.5 py-1 rounded bg-surface-container-high text-label-md text-error disabled:opacity-40"
                          >
                            Archive
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Pagination */}
              {meta && meta.totalPages > 1 && (
                <div className="flex items-center justify-between pt-2">
                  <p className="text-body-sm text-on-surface-variant font-mono tabular-nums">
                    Page {meta.page} of {meta.totalPages} ({meta.total} events)
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="p-2 rounded-lg bg-surface-container border border-outline-variant text-on-surface disabled:opacity-40"
                      aria-label="Previous page"
                    >
                      <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={page >= meta.totalPages}
                      onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                      className="p-2 rounded-lg bg-surface-container border border-outline-variant text-on-surface disabled:opacity-40"
                      aria-label="Next page"
                    >
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Create / Edit Event Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/75 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saveMutation.isPending) {
              setFormOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="event-form-title"
            className="bg-surface-container-high border border-outline-variant rounded-xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-5"
          >
            <header className="flex items-center justify-between gap-4 border-b border-outline-variant pb-4">
              <div>
                <h2
                  id="event-form-title"
                  className="font-headline text-headline-sm text-on-surface"
                >
                  {editingEvent ? 'Edit event' : 'Create new event'}
                </h2>
                <p className="text-body-sm text-on-surface-variant mt-0.5">
                  {editingEvent
                    ? `Updating ${editingEvent.eventCode}. Use Add seats to modify capacity.`
                    : 'Fill in event details. Initial available seats will match total capacity.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="text-body-sm text-on-surface-variant hover:text-on-surface px-2 py-1"
              >
                Close
              </button>
            </header>

            {formError && (
              <div
                role="alert"
                className="rounded-lg bg-error-container/40 border border-error/50 p-3 flex items-start gap-2 text-body-sm text-on-error-container"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <form
              onSubmit={form.handleSubmit((values) => saveMutation.mutate(values))}
              className="space-y-4"
            >
              {/* Live 16:9 Image Preview */}
              <div className="aspect-[16/9] w-full rounded-lg overflow-hidden border border-outline-variant bg-surface-container-low">
                <EventImage
                  src={watchedImageUrl || undefined}
                  alt={watchedName || 'Event preview'}
                  category={watchedCategory}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="ev-name" className="block text-label-md text-on-surface mb-1">
                    Event name
                  </label>
                  <input
                    id="ev-name"
                    {...form.register('name')}
                    className="w-full px-3 py-2 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface"
                  />
                  {form.formState.errors.name && (
                    <p className="text-label-sm text-error mt-1">
                      {form.formState.errors.name.message}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="ev-artist" className="block text-label-md text-on-surface mb-1">
                    Artist / Speaker (optional)
                  </label>
                  <input
                    id="ev-artist"
                    {...form.register('artist')}
                    className="w-full px-3 py-2 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface"
                  />
                </div>

                <div>
                  <label htmlFor="ev-category" className="block text-label-md text-on-surface mb-1">
                    Category
                  </label>
                  <select
                    id="ev-category"
                    {...form.register('category')}
                    className="w-full px-3 py-2 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface"
                  >
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ev-venue" className="block text-label-md text-on-surface mb-1">
                    Venue
                  </label>
                  <input
                    id="ev-venue"
                    {...form.register('venue')}
                    className="w-full px-3 py-2 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface"
                  />
                  {form.formState.errors.venue && (
                    <p className="text-label-sm text-error mt-1">
                      {form.formState.errors.venue.message}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="ev-city" className="block text-label-md text-on-surface mb-1">
                    City
                  </label>
                  <input
                    id="ev-city"
                    {...form.register('city')}
                    className="w-full px-3 py-2 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface"
                  />
                  {form.formState.errors.city && (
                    <p className="text-label-sm text-error mt-1">
                      {form.formState.errors.city.message}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="ev-date" className="block text-label-md text-on-surface mb-1">
                    Date &amp; time
                  </label>
                  <input
                    id="ev-date"
                    type="datetime-local"
                    {...form.register('date')}
                    className="w-full px-3 py-2 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface"
                  />
                  {form.formState.errors.date && (
                    <p className="text-label-sm text-error mt-1">
                      {form.formState.errors.date.message}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="ev-price" className="block text-label-md text-on-surface mb-1">
                    Ticket price (INR ₹)
                  </label>
                  <input
                    id="ev-price"
                    type="number"
                    step="0.01"
                    min="0"
                    {...form.register('priceRupees')}
                    className="w-full px-3 py-2 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface font-mono"
                  />
                  {form.formState.errors.priceRupees && (
                    <p className="text-label-sm text-error mt-1">
                      {form.formState.errors.priceRupees.message}
                    </p>
                  )}
                </div>

                {!editingEvent && (
                  <div>
                    <label htmlFor="ev-seats" className="block text-label-md text-on-surface mb-1">
                      Total seats
                    </label>
                    <input
                      id="ev-seats"
                      type="number"
                      min="1"
                      step="1"
                      {...form.register('totalSeats')}
                      className="w-full px-3 py-2 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface font-mono"
                    />
                    {form.formState.errors.totalSeats && (
                      <p className="text-label-sm text-error mt-1">
                        {form.formState.errors.totalSeats.message}
                      </p>
                    )}
                  </div>
                )}

                <div className={editingEvent ? 'sm:col-span-2' : ''}>
                  <label htmlFor="ev-image" className="block text-label-md text-on-surface mb-1">
                    Cover image URL (optional)
                  </label>
                  <input
                    id="ev-image"
                    type="url"
                    placeholder="https://..."
                    {...form.register('imageUrl')}
                    className="w-full px-3 py-2 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface"
                  />
                  {form.formState.errors.imageUrl && (
                    <p className="text-label-sm text-error mt-1">
                      {form.formState.errors.imageUrl.message}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="ev-desc" className="block text-label-md text-on-surface mb-1">
                    Description
                  </label>
                  <textarea
                    id="ev-desc"
                    rows={3}
                    {...form.register('description')}
                    className="w-full px-3 py-2 rounded-lg bg-surface-container border border-outline-variant text-body-sm text-on-surface"
                  />
                  {form.formState.errors.description && (
                    <p className="text-label-sm text-error mt-1">
                      {form.formState.errors.description.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-outline-variant">
                <button
                  type="button"
                  disabled={saveMutation.isPending}
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-lg bg-surface-container border border-outline-variant text-label-lg text-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="px-5 py-2 rounded-lg bg-primary-container text-on-primary-container font-medium text-label-lg hover:bg-primary-container/90 disabled:opacity-60 inline-flex items-center gap-2"
                >
                  {saveMutation.isPending && (
                    <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                  )}
                  {editingEvent ? 'Save changes' : 'Create event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Seats Modal */}
      <Modal
        isOpen={Boolean(seatTarget)}
        onClose={() => {
          if (!addSeatsMutation.isPending) {
            setSeatTarget(null);
            setSeatError(null);
          }
        }}
        title="Add seats"
        subtitle={seatTarget ? `${seatTarget.name} (${seatTarget.eventCode})` : undefined}
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="add-seats-input" className="block text-label-md text-on-surface mb-1">
              Additional seats to release
            </label>
            <input
              id="add-seats-input"
              type="number"
              min="1"
              step="1"
              value={seatsToAdd}
              onChange={(e) => {
                setSeatsToAdd(e.target.value);
                setSeatError(null);
              }}
              className="w-full px-3 py-2 rounded-lg bg-surface-container border border-outline-variant text-body-md font-mono text-on-surface"
            />
          </div>

          {seatTarget && validSeatsToAdd && (
            <div className="bg-surface-container rounded-lg border border-outline-variant p-3.5 text-body-sm space-y-1.5">
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Updated total capacity</span>
                <span className="font-mono text-on-surface tabular-nums">
                  {seatTarget.totalSeats} → {seatTarget.totalSeats + parsedSeatsToAdd}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Updated seats available</span>
                <span className="font-mono text-success tabular-nums">
                  {seatTarget.availableSeats} → {seatTarget.availableSeats + parsedSeatsToAdd}
                </span>
              </div>
            </div>
          )}

          {seatError && (
            <div
              role="alert"
              className="rounded-lg bg-error-container/40 border border-error/50 p-3 flex items-start gap-2 text-body-sm text-on-error-container"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{seatError}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={addSeatsMutation.isPending}
              onClick={() => setSeatTarget(null)}
              className="px-4 py-2 rounded-lg bg-surface-container border border-outline-variant text-label-lg text-on-surface"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!validSeatsToAdd || addSeatsMutation.isPending}
              onClick={() =>
                seatTarget &&
                validSeatsToAdd &&
                addSeatsMutation.mutate({ id: seatTarget.id, seats: parsedSeatsToAdd })
              }
              className="px-4 py-2 rounded-lg bg-primary-container text-on-primary-container font-medium text-label-lg disabled:opacity-60 inline-flex items-center gap-2"
            >
              {addSeatsMutation.isPending && (
                <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
              )}
              Confirm seat addition
            </button>
          </div>
        </div>
      </Modal>

      {/* Archive Event Modal */}
      <Modal
        isOpen={Boolean(archiveTarget)}
        onClose={() => {
          if (!archiveMutation.isPending) {
            setArchiveTarget(null);
            setArchiveError(null);
          }
        }}
        title="Archive event?"
        subtitle={archiveTarget ? `${archiveTarget.name} (${archiveTarget.eventCode})` : undefined}
        role="alertdialog"
      >
        <div className="space-y-4">
          <p className="text-body-sm text-on-surface-variant">
            Archiving hides this event from public discovery while preserving historical data.
            Events with active confirmed bookings cannot be archived.
          </p>

          {archiveError && (
            <div
              role="alert"
              className="rounded-lg bg-error-container/40 border border-error/50 p-3 flex items-start gap-2 text-body-sm text-on-error-container"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{archiveError}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={archiveMutation.isPending}
              onClick={() => setArchiveTarget(null)}
              className="px-4 py-2 rounded-lg bg-surface-container border border-outline-variant text-label-lg text-on-surface"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={archiveMutation.isPending}
              onClick={() => archiveTarget && archiveMutation.mutate(archiveTarget.id)}
              className="px-4 py-2 rounded-lg bg-error text-[#370003] font-medium text-label-lg disabled:opacity-60 inline-flex items-center gap-2"
            >
              {archiveMutation.isPending && (
                <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
              )}
              Archive event
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
