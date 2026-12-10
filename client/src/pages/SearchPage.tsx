import { useQuery } from '@tanstack/react-query';
import { Search, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { EventCard } from '../components/EventCard';
import { EventCardSkeletonGrid } from '../components/LoadingSkeleton';
import { EventQueryParams, fetchEvents } from '../services/eventsApi';
import { EventCategory } from '../types/api';
import { CATEGORY_LABELS, CATEGORY_OPTIONS } from '../utils/format';

const CITIES = ['Mumbai', 'Bengaluru', 'New Delhi', 'Hyderabad', 'Pune', 'Goa'];

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get('q') || '';
  const rawCategory = searchParams.get('category') || '';
  const category = (
    ['concert', 'sports', 'theatre', 'conference'].includes(rawCategory) ? rawCategory : ''
  ) as EventCategory | '';
  const city = searchParams.get('city') || '';
  const venue = searchParams.get('venue') || '';
  const dateFrom = searchParams.get('dateFrom') || '';
  const dateTo = searchParams.get('dateTo') || '';
  const rawSort = searchParams.get('sort') || 'date_asc';
  const sort = (
    ['date_asc', 'price_asc', 'price_desc'].includes(rawSort) ? rawSort : 'date_asc'
  ) as NonNullable<EventQueryParams['sort']>;
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);

  const queryParams: EventQueryParams = {
    q: q || undefined,
    category: category || undefined,
    city: city || undefined,
    venue: venue || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    sort,
    page,
    limit: 9,
  };

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['events', 'search', queryParams],
    queryFn: () => fetchEvents(queryParams),
  });

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value.trim()) {
      next.set(key, value.trim());
    } else {
      next.delete(key);
    }
    if (key !== 'page') {
      next.delete('page');
    }
    setSearchParams(next, { replace: true });
  };

  const clearAllFilters = () => {
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const activeChips: Array<{ key: string; label: string }> = [
    q ? { key: 'q', label: `Query: ${q}` } : null,
    category ? { key: 'category', label: CATEGORY_LABELS[category] } : null,
    city ? { key: 'city', label: `City: ${city}` } : null,
    venue ? { key: 'venue', label: `Venue: ${venue}` } : null,
    dateFrom ? { key: 'dateFrom', label: `From: ${dateFrom}` } : null,
    dateTo ? { key: 'dateTo', label: `To: ${dateTo}` } : null,
  ].filter(Boolean) as Array<{ key: string; label: string }>;

  const events = data?.events ?? [];
  const meta = data?.meta ?? { page: 1, limit: 9, total: 0, totalPages: 1 };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 flex flex-col gap-8">
      <section className="flex flex-col gap-5 border-b border-outline-variant pb-8">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Search events</h1>
          <p className="font-body text-body-md text-on-surface-variant mt-1">
            Search by event name, artist, venue, or city and combine filters.
          </p>
        </div>

        {/* Filter Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <label className="md:col-span-4 relative flex items-center">
            <span className="sr-only">Search events by name, artist, venue, or city</span>
            <Search
              className="w-4 h-4 absolute left-3.5 text-on-surface-variant pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={q}
              onChange={(e) => updateParam('q', e.target.value)}
              placeholder="Search event, artist, venue, or city..."
              className="w-full rounded bg-surface-container-lowest border border-outline-variant pl-10 pr-4 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
          </label>

          <label className="md:col-span-2">
            <span className="sr-only">Category</span>
            <select
              aria-label="Category"
              value={category}
              onChange={(e) => updateParam('category', e.target.value)}
              className="w-full rounded bg-surface-container-lowest border border-outline-variant px-3 py-2.5 text-body-md text-on-surface focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="">All Categories</option>
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="md:col-span-2">
            <span className="sr-only">City</span>
            <select
              aria-label="City"
              value={city}
              onChange={(e) => updateParam('city', e.target.value)}
              className="w-full rounded bg-surface-container-lowest border border-outline-variant px-3 py-2.5 text-body-md text-on-surface focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="">All Cities</option>
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="md:col-span-2">
            <span className="sr-only">From date</span>
            <input
              type="date"
              aria-label="From date"
              value={dateFrom}
              onChange={(e) => updateParam('dateFrom', e.target.value)}
              className="w-full rounded bg-surface-container-lowest border border-outline-variant px-3 py-2.5 text-body-md text-on-surface focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
          </label>

          <label className="md:col-span-2">
            <span className="sr-only">Venue</span>
            <input
              type="text"
              aria-label="Venue filter"
              value={venue}
              onChange={(e) => updateParam('venue', e.target.value)}
              placeholder="Filter by venue..."
              className="w-full rounded bg-surface-container-lowest border border-outline-variant px-3 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
          </label>
        </div>

        {/* Active Filter Chips + Sort + Result Count */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-body text-body-md text-on-surface-variant tabular-nums mr-2">
              {isLoading
                ? 'Searching events...'
                : `Showing ${meta.total} ${meta.total === 1 ? 'event' : 'events'}`}
            </span>

            {activeChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container border border-outline-variant text-label-md text-on-surface"
              >
                {chip.label}
                <button
                  type="button"
                  aria-label={`Remove ${chip.label}`}
                  onClick={() => updateParam(chip.key, '')}
                  className="text-on-surface-variant hover:text-on-surface"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </span>
            ))}

            {activeChips.length > 0 && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="px-3 py-1 text-label-md text-primary hover:underline"
              >
                Clear All Filters
              </button>
            )}
          </div>

          <label className="flex items-center gap-2">
            <span className="font-body text-label-md text-on-surface-variant">Sort by</span>
            <select
              aria-label="Sort by"
              value={sort}
              onChange={(e) => updateParam('sort', e.target.value)}
              className="rounded bg-surface-container-low border border-outline-variant px-3 py-1.5 text-body-sm text-on-surface focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="date_asc">Date: Earliest first</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </label>
        </div>
      </section>

      {/* Results Area */}
      {isLoading ? (
        <EventCardSkeletonGrid count={6} />
      ) : isError ? (
        <ErrorState
          title="Could not load search results"
          message={error instanceof Error ? error.message : 'Please try again in a moment.'}
          onRetry={() => refetch()}
        />
      ) : events.length === 0 ? (
        <EmptyState
          title="No matching events found"
          description="We couldn't find any events matching your active filters. Try clearing your category, date, city, or venue filter to explore all upcoming events."
          actionLabel="Clear All Filters"
          onAction={clearAllFilters}
        />
      ) : (
        <>
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </section>

          {meta.totalPages > 1 && (
            <nav
              aria-label="Pagination"
              className="flex items-center justify-between border-t border-outline-variant pt-6"
            >
              <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                Page {meta.page} of {meta.totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={meta.page <= 1}
                  onClick={() => updateParam('page', String(meta.page - 1))}
                  className="px-4 py-2 rounded bg-surface-container-high border border-outline-variant text-label-md text-on-surface hover:border-primary disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => updateParam('page', String(meta.page + 1))}
                  className="px-4 py-2 rounded bg-surface-container-high border border-outline-variant text-label-md text-on-surface hover:border-primary disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
