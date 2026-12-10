import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Search, Ticket } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { EventCard } from '../components/EventCard';
import { EventImage } from '../components/EventImage';
import { EventCardSkeletonGrid } from '../components/LoadingSkeleton';
import { useAuth } from '../features/auth/AuthContext';
import { fetchEvents } from '../services/eventsApi';
import { EventCategory } from '../types/api';
import {
  CATEGORY_LABELS,
  CATEGORY_OPTIONS,
  formatEventDate,
  formatInrFromPaise,
} from '../utils/format';

export function HomePage() {
  const [heroQuery, setHeroQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<EventCategory | ''>('');
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['events', 'home', selectedCategory],
    queryFn: () =>
      fetchEvents({
        category: selectedCategory || undefined,
        limit: 12,
        sort: 'date_asc',
      }),
  });

  const { data: allData } = useQuery({
    queryKey: ['events', 'home-featured'],
    queryFn: () => fetchEvents({ limit: 4, sort: 'date_asc' }),
  });

  const events = data?.events ?? [];
  const featuredEvents = allData?.events ?? events;
  const heroEvent = featuredEvents[0];
  const spotlightPrimary = featuredEvents[1] ?? heroEvent;
  const spotlightSecondary = featuredEvents.slice(2, 4);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = heroQuery.trim();
    navigate(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search');
  };

  return (
    <div>
      {/* Asymmetric Editorial Hero */}
      <section className="border-b border-outline-variant bg-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-6 flex flex-col gap-5 sm:gap-6">
            <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-surface-container border border-outline-variant">
              <span className="w-2 h-2 rounded-full bg-secondary" aria-hidden="true" />
              <span className="font-body text-label-md text-on-surface-variant">
                2027 Season · Mumbai, Bengaluru &amp; Delhi
              </span>
            </div>

            <h1 className="font-headline text-display-lg-mobile sm:text-display-lg text-on-surface text-balance">
              Make room for unforgettable experiences.
            </h1>

            <p className="font-body text-body-md sm:text-body-lg text-on-surface-variant max-w-prose">
              Curated live concerts, stadium fixtures, contemporary theatre, and flagship tech
              conferences across India. Book verified seats in seconds.
            </p>

            <form onSubmit={handleHeroSearch} className="flex flex-col sm:flex-row gap-3 pt-1">
              <label className="relative flex-1 flex items-center">
                <span className="sr-only">Search events, artists, or cities</span>
                <Search
                  className="w-4 h-4 absolute left-3.5 text-on-surface-variant pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={heroQuery}
                  onChange={(e) => setHeroQuery(e.target.value)}
                  placeholder="Search artists, venues, or Mumbai, Bengaluru..."
                  className="w-full rounded bg-surface-container-lowest border border-outline-variant pl-10 pr-4 py-3 text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-colors duration-state-change"
                />
              </label>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded bg-primary-container text-on-primary-container font-body text-label-lg hover:bg-inverse-primary transition-colors duration-state-change whitespace-nowrap"
              >
                Explore Events
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-6 pt-1 text-on-surface-variant">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-secondary" aria-hidden="true" />
                <span className="font-body text-body-sm">Instant booking reference</span>
              </div>
              <div className="flex items-center gap-2">
                <Ticket className="w-4 h-4 text-secondary" aria-hidden="true" />
                <span className="font-body text-body-sm">Live seat availability</span>
              </div>
            </div>
          </div>

          {/* Featured Event Card */}
          <div className="lg:col-span-6">
            {heroEvent ? (
              <Link
                to={`/events/${heroEvent.id}`}
                className="group block relative rounded-lg overflow-hidden border border-outline-variant bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <div className="aspect-[16/10] w-full overflow-hidden">
                  <EventImage
                    src={heroEvent.imageUrl}
                    alt={heroEvent.name}
                    category={heroEvent.category}
                    className="group-hover:scale-[1.02] transition-transform duration-surface-enter"
                  />
                </div>
                <div className="p-5 sm:p-6 bg-surface-container-low border-t border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="inline-flex px-2.5 py-0.5 rounded-full bg-primary-container/20 text-primary font-body text-label-md">
                        Featured {CATEGORY_LABELS[heroEvent.category]}
                      </span>
                      <span className="font-mono text-mono-sm text-secondary tabular-nums">
                        {heroEvent.availableSeats.toLocaleString('en-IN')} seats left
                      </span>
                    </div>
                    <h2 className="font-headline text-headline-sm sm:text-headline-md text-on-surface mt-1">
                      {heroEvent.name}
                    </h2>
                    <p className="font-body text-body-sm sm:text-body-md text-on-surface-variant tabular-nums">
                      {formatEventDate(heroEvent.date)} · {heroEvent.venue}, {heroEvent.city}
                    </p>
                  </div>
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                    <span className="font-body text-label-md text-on-surface-variant">From</span>
                    <span className="font-headline text-headline-sm text-on-surface tabular-nums">
                      {formatInrFromPaise(heroEvent.ticketPricePaise)}
                    </span>
                  </div>
                </div>
              </Link>
            ) : (
              <div className="aspect-[16/10] w-full rounded-lg bg-surface-container-low border border-outline-variant animate-pulse" />
            )}
          </div>
        </div>
      </section>

      {/* Category Discovery Strip */}
      <section
        id="categories"
        className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 border-b border-outline-variant"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-on-surface">Browse by category</h2>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              Filter upcoming experiences across four curated disciplines
            </p>
          </div>
          <div
            role="tablist"
            aria-label="Event categories"
            className="flex items-center gap-2 overflow-x-auto pb-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === ''}
              onClick={() => setSelectedCategory('')}
              className={`shrink-0 px-4 py-2 rounded-full font-body text-label-md sm:text-label-lg transition-colors duration-state-change ${
                selectedCategory === ''
                  ? 'bg-primary-container text-on-primary-container'
                  : 'bg-surface-container-low text-on-surface-variant border border-outline-variant hover:text-on-surface hover:border-outline'
              }`}
            >
              All Events
            </button>
            {CATEGORY_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={selectedCategory === opt.value}
                onClick={() => setSelectedCategory(opt.value)}
                className={`shrink-0 px-4 py-2 rounded-full font-body text-label-md sm:text-label-lg transition-colors duration-state-change ${
                  selectedCategory === opt.value
                    ? 'bg-primary-container text-on-primary-container'
                    : 'bg-surface-container-low text-on-surface-variant border border-outline-variant hover:text-on-surface hover:border-outline'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Spotlight (Asymmetric 7/5 Split) */}
      {spotlightPrimary && selectedCategory === '' && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
          <div className="flex items-end justify-between gap-4 mb-6 sm:mb-8">
            <div>
              <h2 className="font-headline text-headline-md sm:text-headline-lg text-on-surface">
                Featured this month
              </h2>
              <p className="font-body text-body-md text-on-surface-variant mt-1">
                Handpicked headline shows with high demand
              </p>
            </div>
            <Link
              to="/search"
              className="font-body text-label-lg text-primary hover:underline inline-flex items-center gap-1 shrink-0"
            >
              View all <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <article className="lg:col-span-7 bg-surface-container-low border border-outline-variant rounded-md overflow-hidden flex flex-col justify-between hover:border-outline transition-colors duration-state-change">
              <div>
                <div className="aspect-[16/9] w-full overflow-hidden">
                  <EventImage
                    src={spotlightPrimary.imageUrl}
                    alt={spotlightPrimary.name}
                    category={spotlightPrimary.category}
                  />
                </div>
                <div className="p-6 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex px-2.5 py-0.5 rounded-full bg-surface-container-high text-secondary font-body text-label-md">
                      {CATEGORY_LABELS[spotlightPrimary.category]}
                    </span>
                    <span className="font-mono text-mono-sm text-warning tabular-nums">
                      {spotlightPrimary.availableSeats.toLocaleString('en-IN')} left
                    </span>
                  </div>
                  <h3 className="font-headline text-headline-sm sm:text-headline-md text-on-surface mt-1">
                    {spotlightPrimary.name}
                  </h3>
                  <p className="font-body text-body-md text-on-surface-variant max-w-prose line-clamp-2">
                    {spotlightPrimary.description}
                  </p>
                </div>
              </div>
              <footer className="px-6 py-4 bg-surface-container border-t border-outline-variant flex items-center justify-between gap-4">
                <div className="flex flex-col">
                  <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                    {formatEventDate(spotlightPrimary.date)} · {spotlightPrimary.venue},{' '}
                    {spotlightPrimary.city}
                  </span>
                  <span className="font-headline text-title-lg text-on-surface tabular-nums mt-0.5">
                    {formatInrFromPaise(spotlightPrimary.ticketPricePaise)}
                  </span>
                </div>
                <Link
                  to={`/events/${spotlightPrimary.id}`}
                  className="inline-flex items-center justify-center px-5 py-2.5 rounded bg-primary-container text-on-primary-container font-body text-label-lg hover:bg-inverse-primary transition-colors duration-state-change shrink-0"
                >
                  View Details
                </Link>
              </footer>
            </article>

            <div className="lg:col-span-5 flex flex-col gap-6">
              {spotlightSecondary.map((ev) => (
                <article
                  key={ev.id}
                  className="flex-1 bg-surface-container-low border border-outline-variant rounded-md overflow-hidden hover:border-outline transition-colors duration-state-change"
                >
                  <div className="grid grid-cols-5 h-full">
                    <div className="col-span-2 overflow-hidden">
                      <EventImage src={ev.imageUrl} alt={ev.name} category={ev.category} />
                    </div>
                    <div className="col-span-3 p-4 sm:p-5 flex flex-col justify-between gap-3">
                      <div>
                        <span className="inline-flex px-2.5 py-0.5 rounded-full bg-surface-container-high text-primary font-body text-label-md">
                          {CATEGORY_LABELS[ev.category]}
                        </span>
                        <h3 className="font-headline text-title-md sm:text-title-lg text-on-surface mt-2 line-clamp-2">
                          {ev.name}
                        </h3>
                        <p className="font-body text-body-sm text-on-surface-variant tabular-nums mt-1">
                          {formatEventDate(ev.date)}
                        </p>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {ev.venue}, {ev.city}
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-outline-variant">
                        <span className="font-headline text-title-md text-on-surface tabular-nums">
                          {formatInrFromPaise(ev.ticketPricePaise)}
                        </span>
                        <Link
                          to={`/events/${ev.id}`}
                          className="font-body text-label-lg text-primary hover:underline"
                        >
                          View Details
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Upcoming Events Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 border-t border-outline-variant">
        <div className="flex items-end justify-between gap-4 mb-6 sm:mb-8">
          <div>
            <h2 className="font-headline text-headline-md sm:text-headline-lg text-on-surface">
              {selectedCategory ? `${CATEGORY_LABELS[selectedCategory]} events` : 'Upcoming events'}
            </h2>
            <p className="font-body text-body-md text-on-surface-variant mt-1">
              Live ticket inventory across concerts, theatre, sports, and conferences
            </p>
          </div>
          <Link
            to={selectedCategory ? `/search?category=${selectedCategory}` : '/search'}
            className="font-body text-label-lg text-primary hover:underline inline-flex items-center gap-1 shrink-0"
          >
            Explore all <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        {isLoading ? (
          <EventCardSkeletonGrid count={6} />
        ) : isError ? (
          <ErrorState
            message={error instanceof Error ? error.message : 'Failed to load events.'}
            onRetry={() => refetch()}
          />
        ) : events.length === 0 ? (
          <EmptyState
            title="No events in this category yet"
            description="Try viewing all categories or search across cities and dates."
            actionLabel="Show All Events"
            onAction={() => setSelectedCategory('')}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        )}
      </section>

      {/* Editorial Highlight Band */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-14 sm:pb-16">
        <div className="rounded-lg bg-surface-container-low border border-outline-variant p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          <div className="lg:col-span-8 flex flex-col gap-3">
            <span className="font-mono text-mono-sm text-secondary uppercase">
              Zero-friction ticketing
            </span>
            <h2 className="font-headline text-headline-md sm:text-headline-lg text-on-surface text-balance">
              Every booking, organized in one place.
            </h2>
            <p className="font-body text-body-md text-on-surface-variant max-w-prose">
              Track upcoming dates, copy your booking reference in one tap, or release seats if
              plans change—without digging through email threads.
            </p>
          </div>
          <div className="lg:col-span-4 flex lg:justify-end">
            <Link
              to={isAuthenticated ? '/bookings' : '/auth?mode=login&redirect=%2Fbookings'}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded bg-surface-container-high text-on-surface border border-outline-variant font-body text-label-lg hover:border-primary transition-colors duration-state-change"
            >
              Open My Bookings
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
