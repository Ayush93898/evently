# EVENTLY — API Contract (v1)

Base path: `/api/v1`  
Interactive Swagger UI: `/api/docs` (raw OpenAPI JSON at `/api/docs.json`)

## 1. Response Envelopes

### Success
```json
{
  "success": true,
  "data": { ... },
  "meta": { "page": 1, "limit": 12, "total": 8, "totalPages": 1 }
}
```

### Error
```json
{
  "success": false,
  "error": {
    "code": "INSUFFICIENT_SEATS",
    "message": "Only 2 seats remaining for this event.",
    "details": [{ "field": "tickets", "message": "..." }]
  }
}
```

## 2. Endpoints

### System
| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | Public | Returns service & database health status |

### Authentication
| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/register` | Public | Registers a `user` account and sets `HttpOnly` JWT cookie |
| `POST` | `/api/v1/auth/login` | Public | Authenticates credentials and sets `HttpOnly` JWT cookie |
| `POST` | `/api/v1/auth/logout` | Public | Clears the authentication cookie |
| `GET` | `/api/v1/auth/me` | Auth | Returns the authenticated user profile |

### Events (Public & Admin)
| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/events` | Public | Lists active upcoming events (paginated) |
| `GET` | `/api/v1/events/search` | Public | Filters by `q`, `category`, `city`, `venue`, `dateFrom`, `dateTo`, `sort`, `page`, `limit` |
| `GET` | `/api/v1/events/:id` | Public | Returns single event details |
| `POST` | `/api/v1/events` | Admin | Creates an event (`availableSeats = totalSeats`) |
| `PUT` | `/api/v1/events/:id` | Admin | Updates event metadata (rejects seat count edits; rejects date change if confirmed bookings exist) |
| `POST` | `/api/v1/events/:id/add-seats` | Admin | Atomically increments `totalSeats` and `availableSeats` by `seats` |
| `DELETE` | `/api/v1/events/:id` | Admin | Soft-archives event (`deletedAt`); returns `409` if confirmed bookings exist |
| `GET` | `/api/v1/admin/events` | Admin | Lists events including archived ones with filters and pagination |
| `GET` | `/api/v1/admin/dashboard/summary` | Admin | Returns live database-backed event, seat, and confirmed-ticket metrics |

### Bookings
| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/events/:eventId/book` | Auth | Atomically reserves `tickets` inside a MongoDB transaction; returns `201` with booking snapshot |
| `GET` | `/api/v1/bookings/me` | Auth | Lists the authenticated user's bookings (including archived events) |
| `GET` | `/api/v1/bookings/:bookingId` | Auth | Fetches a single booking owned by the caller (used by confirmation page) |
| `POST` | `/api/v1/bookings/:bookingId/cancel` | Auth | Atomically cancels an upcoming confirmed booking and restores seats |
