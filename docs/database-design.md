# EVENTLY — Database Design

## 1. Entity Relationship Overview
EVENTLY persists three core MongoDB collections managed through Mongoose (`server/src/modules/`):

- **Users (`users`)**: Authenticated end-users and platform administrators.
- **Events (`events`)**: Live events with capacity counters, integer paise pricing, and soft-archival (`deletedAt`).
- **Bookings (`bookings`)**: Immutable-history ticket reservations linking one `User` to one `Event` with price snapshots.

```
Users (1) ────────< Bookings (N) >──────── (1) Events
  _id                 userId, eventId          _id
  email (unique)      bookingReference (uniq)  eventCode (unique)
  role                status                   availableSeats <= totalSeats
```

## 2. Collection Schemas & Invariants

### 2.1 `User` (`server/src/modules/auth/user.model.ts`)
| Field | Type | Constraints / Rules |
| --- | --- | --- |
| `_id` | `ObjectId` | Primary key |
| `name` | `String` | Required, trimmed, 2–100 chars |
| `email` | `String` | Required, lowercase, trimmed, unique index |
| `passwordHash` | `String` | Required, bcrypt hash; never returned by API |
| `role` | `'user' \| 'admin'` | Default `'user'`; immutable via public API |
| `createdAt`, `updatedAt` | `Date` | Managed by Mongoose `timestamps: true` |

### 2.2 `Event` (`server/src/modules/events/event.model.ts`)
| Field | Type | Constraints / Rules |
| --- | --- | --- |
| `_id` | `ObjectId` | Primary key |
| `eventCode` | `String` | Required, uppercase, unique index |
| `name` | `String` | Required, trimmed |
| `artist` | `String` | Optional, trimmed |
| `description` | `String` | Required, trimmed |
| `category` | `'concert' \| 'conference' \| 'sports' \| 'theatre'` | Enum validated |
| `venue`, `city` | `String` | Required, trimmed |
| `date` | `Date` | Required; must be in the future on creation |
| `ticketPricePaise` | `Number` | Non-negative integer (e.g., ₹1,499 = `149900`) |
| `totalSeats` | `Number` | Positive integer |
| `availableSeats` | `Number` | Non-negative integer, invariant `0 <= availableSeats <= totalSeats` |
| `imageUrl` | `String` | Optional HTTP(S) URL |
| `createdBy` | `ObjectId` | Ref `User` |
| `deletedAt` | `Date \| null` | `null` when active; timestamp when soft-archived |
| `createdAt`, `updatedAt` | `Date` | Managed by Mongoose `timestamps: true` |

### 2.3 `Booking` (`server/src/modules/bookings/booking.model.ts`)
| Field | Type | Constraints / Rules |
| --- | --- | --- |
| `_id` | `ObjectId` | Primary key |
| `bookingReference` | `String` | Required, unique index (e.g., `EVT-4652-MUMC63`) |
| `userId` | `ObjectId` | Required, ref `User` |
| `eventId` | `ObjectId` | Required, ref `Event` |
| `tickets` | `Number` | Positive integer (1–10 per booking) |
| `ticketPriceAtBookingPaise` | `Number` | Snapshot of `event.ticketPricePaise` at booking time |
| `totalPricePaise` | `Number` | Backend-computed `ticketPriceAtBookingPaise * tickets` |
| `status` | `'confirmed' \| 'cancelled'` | Default `'confirmed'`; `'cancelled'` is terminal |
| `bookedAt` | `Date` | Timestamp of booking creation |
| `cancelledAt` | `Date \| null` | `null` while confirmed; set on cancellation |

## 3. Index Catalog
| Collection | Index Definition | Purpose |
| --- | --- | --- |
| `users` | `{ email: 1 }` (`unique: true`) | Fast login lookup & duplicate email prevention |
| `events` | `{ eventCode: 1 }` (`unique: true`) | Unique public event codes |
| `events` | `{ date: 1 }` | Chronological sorting & upcoming event queries |
| `events` | `{ category: 1, date: 1 }` | Category filter + date sort |
| `events` | `{ city: 1, date: 1 }` | City filter + date sort |
| `events` | `{ deletedAt: 1, date: 1 }` | Active vs. archived catalog queries |
| `events` | Text index on `name`, `artist`, `venue`, `city`, `description` | Keyword discovery |
| `bookings` | `{ bookingReference: 1 }` (`unique: true`) | Unique booking confirmation lookups |
| `bookings` | `{ userId: 1, bookedAt: -1 }` | User's `My Bookings` history ordered newest-first |
| `bookings` | `{ eventId: 1, status: 1 }` | Fast conflict checks before date change or event archive |
