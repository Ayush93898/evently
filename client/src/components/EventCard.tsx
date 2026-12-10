import { Link } from 'react-router-dom';
import { EventItem } from '../types/api';
import { CATEGORY_LABELS, formatEventDate, formatInrFromPaise, isPastDate } from '../utils/format';
import { EventImage } from './EventImage';

interface EventCardProps {
  event: EventItem;
}

export function EventCard({ event }: EventCardProps) {
  const past = isPastDate(event.date);
  const soldOut = event.availableSeats === 0;
  const lowSeats = !soldOut && event.availableSeats <= 100;

  return (
    <article className="group bg-surface-container-low border border-outline-variant rounded-md overflow-hidden flex flex-col justify-between hover:border-outline transition-colors duration-state-change">
      <div>
        <Link to={`/events/${event.id}`} className="block aspect-[16/10] w-full overflow-hidden">
          <EventImage
            src={event.imageUrl}
            alt={event.name}
            category={event.category}
            className="group-hover:scale-[1.02] transition-transform duration-surface-enter"
          />
        </Link>
        <div className="p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex px-2.5 py-0.5 rounded-full bg-surface-container-high font-body text-label-md ${
                event.category === 'sports' ? 'text-secondary' : 'text-primary'
              }`}
            >
              {CATEGORY_LABELS[event.category]}
            </span>
            {past ? (
              <span className="font-mono text-mono-sm text-on-surface-variant">Ended</span>
            ) : soldOut ? (
              <span className="font-mono text-mono-sm text-error">Sold Out</span>
            ) : (
              <span
                className={`font-mono text-mono-sm tabular-nums ${
                  lowSeats ? 'text-warning' : 'text-success'
                }`}
              >
                {event.availableSeats.toLocaleString('en-IN')} seats left
              </span>
            )}
          </div>

          <h3 className="font-headline text-headline-sm text-on-surface mt-1 line-clamp-2">
            <Link to={`/events/${event.id}`} className="hover:text-primary transition-colors">
              {event.name}
            </Link>
          </h3>

          <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
            {formatEventDate(event.date)}
          </p>
          <p className="font-body text-body-sm text-on-surface-variant">
            {event.venue}, {event.city}
          </p>
        </div>
      </div>

      <footer className="px-5 py-4 bg-surface-container border-t border-outline-variant flex items-center justify-between gap-3">
        <div className="flex flex-col">
          <span className="font-body text-label-md text-on-surface-variant">Per ticket</span>
          <span className="font-headline text-title-lg text-on-surface tabular-nums">
            {formatInrFromPaise(event.ticketPricePaise)}
          </span>
        </div>
        <Link
          to={`/events/${event.id}`}
          className="inline-flex items-center justify-center px-4 py-2 rounded bg-primary-container text-on-primary-container font-body text-label-lg hover:bg-inverse-primary transition-colors duration-state-change"
        >
          View Details
        </Link>
      </footer>
    </article>
  );
}
