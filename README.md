# Bhandara.com — V1

> **Shaadi ho ya Bhandara, update milega tumhara!**
> A community-powered, location-based way to find real bhandaras, weddings, receptions and sangeet nights happening around you — with real photos, honest access labels and real upvotes.

Bhandara.com V1 is a complete full-stack web application:

- **`backend/`** — REST API built with Node.js, Express, TypeScript, MongoDB (Mongoose) and Cloudinary.
- **`frontend/`** — Single-page web app built with React, Vite, TypeScript, Tailwind CSS v4, TanStack Query, React Hook Form + Zod and Leaflet/OpenStreetMap.

Everything in this repository is runnable on a normal laptop with Node.js and a MongoDB connection (MongoDB Atlas or a local MongoDB). No Docker, no Redis, no Next.js.

---

## Table of Contents

1. [Overview](#1-overview)
2. [Features](#2-features)
3. [Architecture](#3-architecture)
4. [Tech Stack](#4-tech-stack)
5. [Project Structure](#5-project-structure)
6. [Database Schema](#6-database-schema)
7. [API Documentation](#7-api-documentation)
8. [Authentication Flow](#8-authentication-flow)
9. [Geospatial Discovery (Explore)](#9-geospatial-discovery-explore)
10. [File Storage & Cloudinary Setup](#10-file-storage--cloudinary-setup)
11. [Local Setup — Step by Step](#11-local-setup--step-by-step)
12. [Environment Variables](#12-environment-variables)
13. [MongoDB Atlas Setup](#13-mongodb-atlas-setup)
14. [Testing](#14-testing)
15. [Production Build & Deployment](#15-production-build--deployment)
16. [Seed Script (Development Only)](#16-seed-script-development-only)
17. [Security](#17-security)
18. [Known Limitations & Ideas for V2](#18-known-limitations--ideas-for-v2)

---

## 1. Overview

Bhandara.com answers one question: **"Where is there a good celebration to eat at / attend near me right now?"**

- **Guests** can open Explore without an account, share their location (or pick a place manually), choose a radius from 1 km to 40 km, and browse real upcoming celebrations in list or map view. Each card shows what it is (Bhandara, Wedding, Reception, Sangeet, Other), where, when, how far, how to attend, the dishes/family details, a real photo, an upvote count and — only when the organiser uploaded one — the invitation card.
- **Logged-in members** can upvote a celebration once (and remove their upvote), report misleading updates, and **Add an update**: pick a category, fill a short dynamic form, pin the venue on a map, take a live camera photo (or upload one), optionally attach the invitation card after confirming permission, and publish. They can edit or remove their own updates later from **My updates**.

V1 deliberately keeps the scope honest and small: real data only, no fake upvotes, no fake listings, no private information in public responses, and no location history stored on the server.

---

## 2. Features

### 2.1 Explore (works without an account)

- **Location detection** with explicit, human-readable states: granted, denied, unavailable, timeout, unsupported and "requesting". The browser's permission prompt is triggered once automatically when Explore opens without coordinates in the URL.
- **Manual fallback**: search for a place (OpenStreetMap Nominatim), click the map to drop a pin, or use the map centre. Picking a location works even if place search is unavailable.
- **Radius selector**: 1, 2, 3, 5, 10, 15, 20, 30 and 40 km (default 5 km). Changing the radius updates the URL and refetches results.
- **Nearby geospatial search** backed by MongoDB's `2dsphere` index and a `$geoNear` aggregation, with pagination.
- **Event cards** showing: category badge, access label, distance, event name, venue, date/time with a relative hint ("in 11 days"), family / bride / groom details for wedding-type events, dish chips + approximate crowd for bhandaras, the evidence photo (or a tasteful placeholder), the real upvote count, and an **Invitation** download link **only** when the organiser uploaded an invitation card.
- **Empty state**: *"No celebrations found within this radius."* with a one-click **Increase radius to X km** button (up to 40 km).
- **Filters**: category filter, and a **Show restricted listings** toggle. By default only `PUBLIC` and `ORGANIZER_APPROVED` events are discovered; `INVITATION_ONLY` and `UNKNOWN` events are hidden unless the visitor explicitly opts in.
- **List / Map view** with Leaflet + OpenStreetMap, custom pins and popups linking to the event.
- **Event details page**: large photo with evidence metadata, access guidance, real upvote button, invitation card preview/download (when uploaded), bhandara or family details, venue with map and directions links, owner actions (Edit / Remove), and a **Report this update** action for everyone else.
- **Shareable, reload-safe URLs**: `lat`, `lng`, `place`, `radius`, `type`, `restricted`, `page` and `view` live in the query string, so a refresh or shared link shows the same results.

### 2.2 Add / Edit Update (login required)

- **Category step** first: Bhandara, Wedding, Reception, Sangeet or Other — each with its own icon, tagline and dynamic form fields.
- **Dynamic forms**:
  - *Bhandara*: major dishes (optional, up to 20, comma-separated) and approximate crowd (optional).
  - *Wedding / Reception / Sangeet*: family name, bride's name, groom's name (all optional).
  - *Other*: just the shared basics.
- **Only the basics are required**: event name, category, venue name and full address, a future date & time, a valid map pin, and an honest access classification.
- **Venue map pin** in a dialog: search, click the map, or use the centre; the address label is filled by reverse geocoding and can be edited.
- **Photo evidence**:
  - **Live in-browser camera** via `getUserMedia` (rear/environment-facing camera preferred): live preview, **Capture photo**, preview, **Retake** or **Use this photo**, **Flip camera**, and clear permission/unsupported/no-camera error states. Tracks are always stopped when the dialog closes, unmounts, or after capture.
  - **File upload fallback** for JPG / PNG / WebP (up to 5 MB).
  - Camera captures record the **capture time separately** from the upload time; device uploads are labelled as uploads and never get a capture timestamp.
- **Invitation card** (optional): JPG / PNG / PDF up to 8 MB, with a preview and a mandatory *"I have permission to share this invitation card."* confirmation.
- **Success confirmation** with a link to the new update and to My updates.
- **Duplicate prevention**: the API rejects the same user submitting the same event name, venue, category and date/time twice, and the form shows a link to the existing update.
- **Retry-safe**: nothing is cleared on failure. If the network drops or the server rejects the request, every field, the camera photo, the invitation card and the capture time stay in the form so the visitor can simply press **Publish update** again.
- **Edit** any of your updates (change fields, retake/replace/remove the photo, replace/remove the invitation card) and **Remove** them (soft delete — hidden from the community and from Explore, but still listed in My updates as "Removed / Hidden from the community").

### 2.3 Accounts, Upvotes & Reports

- Register with name, email, password and confirm password; log in, log out, and stay logged in across reloads.
- Profile details (name, email, join date) are shown on My updates; the password hash is never returned by any API.
- **Real upvotes only**: auth-only, one per user per event (enforced by a unique database index), removable, and concurrency-safe. Counts shown anywhere come from the API — the UI never invents numbers.
- **Reporting**: logged-in users can report an active event (fake/scam, misleading access, wrong location, already over/cancelled, safety concern, something else) with optional details. One report per person per event; duplicates are rejected politely.

### 2.4 Trust & safety details

- Access labels are shown prominently everywhere, and the details page repeats the community rule for each access type ("Invitation only" means do not attend without a personal invitation; "Organizer approval needed" means ask first).
- Invitation cards are only downloadable when the organiser uploaded one; having the card does not change the access rules.
- Removed events disappear from Explore and from public details (404) and cannot be upvoted or reported.

---

## 3. Architecture

```text
┌──────────────────────────────────────────────────────────────────────┐
│  Browser (React SPA — Vite dev server :5173 / static build)          │
│  • React Router pages, TanStack Query cache, React Hook Form + Zod   │
│  • Leaflet + OpenStreetMap tiles loaded directly by the browser      │
│  • fetch(..., { credentials: 'include' })                            │
│    + header  X-Requested-With: bhandara-web  on every request        │
└───────────────────────────────┬──────────────────────────────────────┘
                                │  JSON / multipart over HTTP(S)
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│  Express REST API (:5000)  —  /api/*                                 │
│  1. helmet, CORS allowlist (credentials: true)                       │
│  2. express.json (1 MB), cookie-parser                               │
│  3. /uploads static (development fallback storage only)              │
│  4. /api: general rate limit → CSRF header guard → routes            │
│     ├─ /api/auth      register, login, logout, me                    │
│     ├─ /api/events    nearby, my-events, CRUD (multipart), upvotes,  │
│     │                 reports                                        │
│     └─ /api/health                                                   │
│  5. centralised 404 + error handler → consistent JSON envelope       │
│                                                                      │
│  Services: auth, events, upvotes, reports, expiry sweep (5 min),     │
│            storage driver (Cloudinary in production / local disk in  │
│            development when Cloudinary credentials are absent)       │
└───────────────┬──────────────────────────────────┬───────────────────┘
                │ Mongoose                         │ HTTPS
                ▼                                  ▼
┌───────────────────────────────┐      ┌───────────────────────────────┐
│  MongoDB (Atlas or local)     │      │  Cloudinary (production)      │
│  users · events ·             │      │  bhandara/events/evidence     │
│  event_upvotes · event_reports│      │  bhandara/events/invitations  │
│  (2dsphere index on events)   │      └───────────────────────────────┘
└───────────────────────────────┘
```

**Key ideas**

- **Stateless auth**: the JWT travels in an HTTP-only cookie, so the API keeps no session store.
- **URL as state** on Explore: coordinates, radius, filters, page and view mode are query parameters — no server-side location history.
- **Storage is pluggable**: one small `StorageDriver` interface with a Cloudinary driver (production) and a local-disk driver (development/test fallback). MongoDB stores only URLs and metadata, never file bytes.
- **Soft removal, automatic expiry**: removing an event sets `status: REMOVED`; events whose date/time has passed are treated as `EXPIRED` immediately by queries, and a lightweight in-process sweep updates the stored status every 5 minutes.
- **One error shape everywhere**: every failure returns `{ success: false, error: { code, message, details? } }`, and every success returns `{ success: true, data, meta? }`.

---

## 4. Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, Vite 7, TypeScript 5.9, Tailwind CSS v4 (`@tailwindcss/vite`), shadcn-style components built on Radix UI primitives (Dialog, Dropdown Menu, Select, Label, Slot), Lucide icons, React Router 7, TanStack Query 5, React Hook Form 7 + Zod 4 (`@hookform/resolvers`), Leaflet 1.9 + OpenStreetMap, Sonner toasts |
| **Backend** | Node.js ≥ 20.19, Express 5, TypeScript 5.9 (ESM), Mongoose 8, MongoDB (Atlas or local), `jsonwebtoken`, `bcryptjs`, `multer` (memory storage), `cloudinary`, `zod` 4, `sanitize-html`, `helmet`, `cors`, `cookie-parser`, `express-rate-limit`, `dotenv` |
| **Testing** | Vitest 4 + Supertest + `mongodb-memory-server` (backend), Vitest 4 + jsdom + Testing Library + jest-dom + user-event (frontend) |
| **Tooling** | ESLint 10 + typescript-eslint (both apps), `tsc --noEmit` type checks, `tsx` (backend dev + seed), `concurrently` (root convenience scripts) |
| **Maps & geocoding** | Leaflet with OpenStreetMap raster tiles; Nominatim for optional place search / reverse geocoding (public OpenStreetMap services) |

---

## 5. Project Structure

```text
bhandara-com/
├── package.json                  # root convenience scripts (install:all, dev, build, test, …)
├── .gitignore
├── README.md
│
├── backend/
│   ├── package.json              # scripts: dev, build, start, typecheck, lint, test, seed
│   ├── .env.example              # every backend variable with comments (placeholders only)
│   ├── tsconfig.json / tsconfig.test.json / vitest.config.ts / eslint.config.js
│   ├── src/
│   │   ├── server.ts             # starts HTTP server, DB connection, expiry sweep, graceful shutdown
│   │   ├── app.ts                # express app: helmet, CORS, JSON, cookies, /uploads, /api, errors
│   │   ├── config/
│   │   │   ├── env.ts            # Zod-validated environment config (production rules)
│   │   │   └── db.ts             # Mongoose connection helpers
│   │   ├── models/
│   │   │   ├── User.ts           # users collection
│   │   │   ├── Event.ts          # events collection + embedded sub-schemas + indexes
│   │   │   ├── EventUpvote.ts    # event_upvotes collection (unique userId+eventId)
│   │   │   └── EventReport.ts    # event_reports collection (unique eventId+reportedBy)
│   │   ├── validators/           # Zod schemas: auth, events (multipart-aware), common helpers
│   │   ├── middleware/           # auth, upload (multer), validate, rateLimit, error
│   │   ├── routes/               # /api, /api/auth, /api/events (+ upvotes & reports)
│   │   ├── controllers/          # thin request/response handlers
│   │   ├── services/
│   │   │   ├── auth.service.ts
│   │   │   ├── event.service.ts  # nearby aggregation, CRUD, dedupe, expiry, uploads
│   │   │   ├── upvote.service.ts
│   │   │   ├── report.service.ts
│   │   │   ├── expiry.service.ts
│   │   │   └── storage/          # StorageDriver interface, cloudinary.driver.ts, local.driver.ts
│   │   ├── serializers/          # event + user public shapes (never leaks private fields)
│   │   ├── utils/                # AppError, cookies, jwt, fileType (magic bytes), sanitize, mongo
│   │   ├── types/                # express request augmentation, auth types
│   │   └── scripts/seed.ts       # optional dev seed (refuses production)
│   └── tests/                    # Vitest + Supertest suites (7 files, 57 tests)
│       ├── setup.ts              # test env + mongodb-memory-server download cache
│       ├── helpers.ts
│       └── auth / events / nearby / upvotes / reports / rateLimit / storage tests
│
└── frontend/
    ├── package.json              # scripts: dev, build, preview, typecheck, lint, test
    ├── .env.example              # VITE_API_URL
    ├── vite.config.ts / tsconfig.json / eslint.config.js / index.html
    ├── public/favicon.svg
    └── src/
        ├── main.tsx / App.tsx    # providers + routes
        ├── index.css             # Tailwind v4 @theme tokens, patterns, Leaflet overrides
        ├── types/api.ts          # shared API types
        ├── lib/                  # api client, constants, utils, queryClient, navigation, evidence, eventCache
        ├── hooks/                # useGeolocation, auth-context
        ├── context/AuthProvider.tsx
        ├── components/
        │   ├── ui/               # button, input, dialog, dropdown-menu, select, badge, card, …
        │   ├── layout/           # Header, Footer, Layout, Logo
        │   ├── auth/             # AuthForm, AuthDialog, AuthPageShell, ProtectedRoute
        │   ├── events/           # EventForm, EventCard, CameraCapture, PhotoEvidenceField,
        │   │                     # InvitationCardField, UpvoteButton, ReportEventDialog,
        │   │                     # DeleteEventDialog, EventBadges, InvitationDownloadButton
        │   └── map/              # EventMap, LocationPicker, leafletIcons
        ├── pages/                # LandingPage, ExplorePage, EventDetailsPage, AddEventPage,
        │                         # EditEventPage, MyEventsPage, LoginPage, RegisterPage, NotFoundPage
        └── test/                 # setup, fixtures, render helpers
```

---

## 6. Database Schema

MongoDB database name: whatever you put in `MONGODB_URI` (for example `bhandara`). Four collections are used.

### 6.1 `users`

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | Primary key |
| `name` | String | 2–60 chars, trimmed |
| `email` | String | Lowercased, trimmed, unique index, max 254 |
| `passwordHash` | String | bcrypt hash; `select: false`; removed by `toJSON`; never serialized |
| `createdAt` | Date | Immutable |

**Indexes:** `{ email: 1 }` unique.

### 6.2 `events`

One document per celebration. Related details are **embedded** because they are always read and written together with the event.

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | Primary key |
| `createdBy` | ObjectId → `users` | Owner; never exposed as an id or email in public responses |
| `eventName` | String | 3–120 chars, sanitized |
| `eventType` | String enum | `BHANDARA`, `WEDDING`, `RECEPTION`, `SANGEET`, `OTHER` |
| `venueName` | String | 2–150 chars |
| `venueAddress` | String | 5–300 chars |
| `location` | GeoJSON Point | `{ type: 'Point', coordinates: [longitude, latitude] }` |
| `eventDateTime` | Date | Must be in the future when created/updated |
| `accessType` | String enum | `PUBLIC`, `ORGANIZER_APPROVED`, `INVITATION_ONLY`, `UNKNOWN` |
| `bhandaraDetails` | Embedded object (optional) | `{ majorDishes?: string[], approximateCrowd?: number }` |
| `weddingDetails` | Embedded object (optional) | `{ familyName?, brideName?, groomName? }` |
| `evidencePhotos` | Embedded array | Each: `{ imageUrl, publicId?, provider: 'cloudinary' \| 'local', resourceType?, capturedAt: Date \| null, uploadedAt: Date, source: 'CAMERA' \| 'UPLOAD' }` |
| `invitationCard` | Embedded object or `null` | `{ fileUrl, downloadUrl, publicId?, provider, resourceType?, fileType, fileName?, uploadedAt }` |
| `status` | String enum | `ACTIVE`, `EXPIRED`, `REMOVED` |
| `createdAt` / `updatedAt` | Date | Mongoose timestamps |

**Indexes**

| Index | Purpose |
| --- | --- |
| `{ location: '2dsphere' }` | Geospatial `$geoNear` discovery |
| `{ status: 1, eventDateTime: 1, accessType: 1 }` | Discovery filters and the expiry sweep |
| `{ createdBy: 1, createdAt: -1 }` | My updates listing, duplicate checks |
| `{ createdBy: 1 }` | Owner lookups (declared on the field) |

**Why embedding?** Bhandara details, wedding details, evidence photos and the invitation card are small, bounded and always needed together with the event. Embedding means one read renders a card or a details page — no joins.

**Status lifecycle**

- `ACTIVE` → `EXPIRED`: automatically when `eventDateTime` passes. Queries filter `eventDateTime > now` so discovery is accurate immediately; the stored status is also flipped by the expiry sweep every 5 minutes and on read of a single event. Re-scheduling an `EXPIRED` event to a future date makes it `ACTIVE` again.
- `ACTIVE`/`EXPIRED` → `REMOVED`: owner soft-delete. Removed events are excluded from Explore, return `404 EVENT_NOT_FOUND` on public details, cannot be edited/removed again, and still appear in the owner's My updates list marked "Removed".

**What is never stored in MongoDB:** image/PDF bytes. Only URLs, storage ids and metadata.

### 6.3 `event_upvotes`

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | Primary key |
| `userId` | ObjectId → `users` | Voter |
| `eventId` | ObjectId → `events` | Event |
| `createdAt` | Date | Immutable |

**Indexes:** `{ userId: 1, eventId: 1 }` **unique** (one upvote per person per event; concurrent duplicate inserts are rejected atomically by MongoDB and mapped to `409 ALREADY_UPVOTED`), plus `{ eventId: 1 }` for fast counts.

### 6.4 `event_reports`

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | Primary key |
| `eventId` | ObjectId → `events` | Reported event |
| `reportedBy` | ObjectId → `users` | Reporter |
| `reason` | String enum | `FAKE_OR_SCAM`, `MISLEADING_ACCESS`, `WRONG_LOCATION`, `ALREADY_OVER_OR_CANCELLED`, `SAFETY_CONCERN`, `OTHER` |
| `details` | String (optional) | Up to 500 chars, sanitized |
| `status` | String enum | `OPEN`, `RESOLVED`, `DISMISSED` (default `OPEN`) |
| `createdAt` | Date | Immutable |

**Indexes:** `{ eventId: 1, reportedBy: 1 }` **unique** (one report per person per event), plus `{ eventId: 1, status: 1 }`.

---

## 7. API Documentation

**Base URL (local):** `http://localhost:5000/api`
**Content types:** `application/json` (auth, upvotes, reports) and `multipart/form-data` (create/update event).
**Auth:** HTTP-only cookie `bhandara_token` set by register/login. Send requests with credentials included (the browser does this automatically for same-site requests; the frontend uses `credentials: 'include'`).

### 7.1 Conventions

**Success envelope**

```json
{ "success": true, "data": { }, "meta": { } }
```

`meta` is present on paginated lists:

```json
{ "page": 1, "limit": 12, "total": 27, "totalPages": 3 }
```

For nearby results `meta` also contains `radiusKm`. When there are no results, `total` is `0` and `totalPages` is `0`.

**Error envelope**

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please fix the highlighted fields and try again.",
    "details": [{ "field": "eventName", "message": "Event name must be at least 3 characters" }]
  }
}
```

**CSRF header (required on every state-changing request)**

Every `POST`, `PUT`, `PATCH` and `DELETE` request to `/api/*` must include:

```http
X-Requested-With: bhandara-web
```

Without it the API answers `403` with `error.code = "CSRF_HEADER_MISSING"`. Browsers cannot attach custom headers to cross-site requests without a CORS preflight, and the CORS allowlist only permits configured frontend origins — this blocks classic cookie-based CSRF. The frontend adds this header to every request in `frontend/src/lib/api.ts`.

**Common error codes**

| HTTP | `error.code` | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Zod validation failed; `details` lists `{ field, message }` |
| 400 | `INVALID_JSON` / `INVALID_INPUT` | Malformed JSON or invalid id format |
| 400 | `CAPTURE_TIMESTAMP_REQUIRED`, `INVALID_CAPTURE_TIMESTAMP` | Camera photo without a valid capture time |
| 400 | `INVITATION_AUTHORIZATION_REQUIRED` | Invitation card uploaded without confirming permission |
| 400 | `EMPTY_FILE` | Zero-byte upload |
| 401 | `UNAUTHENTICATED` | Missing, invalid or expired login cookie |
| 401 | `INVALID_CREDENTIALS` | Wrong email or password on login |
| 403 | `CSRF_HEADER_MISSING` | State-changing request without `X-Requested-With: bhandara-web` |
| 403 | `CORS_ORIGIN_DENIED` | Browser origin not in `CLIENT_URL` |
| 403 | `NOT_EVENT_OWNER` | Trying to edit/remove someone else's update |
| 404 | `EVENT_NOT_FOUND` | Unknown id, or the event is `REMOVED` |
| 404 | `UPVOTE_NOT_FOUND` | Removing an upvote that does not exist |
| 404 | `ROUTE_NOT_FOUND` | Unknown route |
| 409 | `EMAIL_IN_USE` | Registering with an existing email |
| 409 | `DUPLICATE_EVENT` | Same user + event name + venue + category + date/time already submitted; `details.existingEventId` points to it |
| 409 | `ALREADY_UPVOTED` | Second upvote on the same event by the same user |
| 409 | `ALREADY_REPORTED` | Second report on the same event by the same user |
| 409 | `EVENT_NOT_ACTIVE` | Upvoting or reporting an expired/ended event |
| 413 | `FILE_TOO_LARGE` | Evidence photo > 5 MB or invitation card > 8 MB (configurable) |
| 415 | `UNSUPPORTED_MEDIA_TYPE`, `INVALID_FILE_CONTENT`, `FILE_TYPE_MISMATCH` | Wrong file type, content that does not match a real image/PDF signature, or declared MIME not matching the bytes |
| 429 | `RATE_LIMITED` | Too many requests (see [Authentication Flow](#8-authentication-flow)) |
| 500 | `INTERNAL_ERROR` | Unexpected server error (no stack traces are sent) |
| 502 | `FILE_STORAGE_FAILED` | Cloudinary/storage failure while saving an upload |

### 7.2 Health

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | `{ status: "ok", service: "bhandara-api", timestamp }` |

### 7.3 Auth endpoints

| Method | Path | Auth | Body | Success | Notes |
| --- | --- | --- | --- | --- | --- |
| `POST` | `/auth/register` | Public (rate-limited) | `{ name, email, password, confirmPassword }` | `201 { user }` + sets cookie | Password 8–128 chars with lowercase, uppercase and a number; `confirmPassword` must match; `409 EMAIL_IN_USE` |
| `POST` | `/auth/login` | Public (rate-limited) | `{ email, password }` | `200 { user }` + sets cookie | `401 INVALID_CREDENTIALS` with a generic message |
| `POST` | `/auth/logout` | Public | — | `200 { loggedOut: true }` | Clears the cookie |
| `GET` | `/auth/me` | Cookie | — | `200 { user }` | `401 UNAUTHENTICATED` when logged out |

`user` shape: `{ "id", "name", "email", "createdAt" }` — never `passwordHash`.

### 7.4 Event endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/events/nearby` | Optional | Nearby discovery (see query parameters below) |
| `GET` | `/events/my-events` | Required | The logged-in user's own events, newest first, **all statuses** (`ACTIVE`, `EXPIRED`, `REMOVED`). Query: `page` (default 1), `limit` (default 9, max 50). Returns `{ data: Event[], meta }` |
| `POST` | `/events` | Required | Create an event (`multipart/form-data`). `201 { event }`. Rate-limited (20 per 15 min per IP by default) |
| `GET` | `/events/:id` | Optional | Single event (`200 { event }`). Works for `ACTIVE` and `EXPIRED`; `404 EVENT_NOT_FOUND` for `REMOVED` or unknown ids |
| `PATCH` | `/events/:id` | Owner | Partial update (`multipart/form-data`). Only the owner (`403 NOT_EVENT_OWNER` otherwise). Omitted fields stay unchanged; sending an empty string clears optional text/number fields; `majorDishes=[]` clears dishes |
| `DELETE` | `/events/:id` | Owner | Soft delete → `200 { id, status: "REMOVED" }` |

**`GET /events/nearby` query parameters**

| Parameter | Required | Rules |
| --- | --- | --- |
| `lat` | Yes | −90 to 90 |
| `lng` | Yes | −180 to 180 |
| `radiusKm` | No | 0.5–40; default 5 (the UI offers 1, 2, 3, 5, 10, 15, 20, 30, 40) |
| `page` | No | ≥ 1; default 1 |
| `limit` | No | 1–50; default 12 |
| `includeRestricted` | No | `true` to also include `INVITATION_ONLY` and `UNKNOWN`; default `false` |
| `eventType` | No | One of the five event types |

Default discovery only returns **ACTIVE, future** events with `accessType` in `PUBLIC` or `ORGANIZER_APPROVED`. Results are ordered by distance, then date/time. Each item includes `distanceKm`.

**`POST /events` and `PATCH /events/:id` multipart fields**

| Field | Create | Update | Notes |
| --- | --- | --- | --- |
| `eventName` | Required | Optional | 3–120 chars |
| `eventType` | Required | Optional | `BHANDARA` \| `WEDDING` \| `RECEPTION` \| `SANGEET` \| `OTHER` |
| `venueName` | Required | Optional | 2–150 chars |
| `venueAddress` | Required | Optional | 5–300 chars |
| `latitude`, `longitude` | Required | Optional (both together) | Valid ranges |
| `eventDateTime` | Required | Optional | ISO 8601, must be in the future |
| `accessType` | Required | Optional | `PUBLIC` \| `ORGANIZER_APPROVED` \| `INVITATION_ONLY` \| `UNKNOWN` |
| `majorDishes` | Optional | Optional | JSON array string (`["Puri","Halwa"]`) or comma-separated string; max 20 items, deduplicated. On update: `[]`, `""` or `null` clears dishes |
| `approximateCrowd` | Optional | Optional | Integer 0–1,000,000. On update: `""` clears it |
| `familyName`, `brideName`, `groomName` | Optional | Optional | Stored for `WEDDING`, `RECEPTION`, `SANGEET`; max 80 chars |
| `evidenceSource` | Optional | Optional | `UPLOAD` (default) or `CAMERA` |
| `evidenceCapturedAt` | Required with a camera photo | Same | ISO time recorded when the shutter was pressed; must be within the last 15 minutes (and not more than 2 minutes in the future) |
| `invitationAuthorized` | Required (`true`) when uploading an invitation card | Same | Confirms the uploader has permission to share it |
| `removeEvidencePhoto` | — | Optional | `true` removes the current evidence photo |
| `removeInvitationCard` | — | Optional | `true` removes the current invitation card |
| `evidencePhoto` (file) | Optional | Optional | JPG/PNG/WebP, max 5 MB (default) |
| `invitationCard` (file) | Optional | Optional | JPG/PNG/PDF, max 8 MB (default) |

> Only `evidencePhoto` and `invitationCard` are accepted as files; any other file field is rejected (`UPLOAD_ERROR`).

**Event object (public shape)**

```json
{
  "id": "6b2ad257084a93577331a82a",
  "eventName": "Sunday Bhandara at Hanuman Mandir",
  "eventType": "BHANDARA",
  "venueName": "Hanuman Mandir",
  "venueAddress": "Hanuman Mandir, Hazratganj, Lucknow, Uttar Pradesh 226001",
  "location": { "type": "Point", "coordinates": [80.9462, 26.8467] },
  "eventDateTime": "2027-01-02T07:00:00.000Z",
  "accessType": "PUBLIC",
  "status": "ACTIVE",
  "bhandaraDetails": { "majorDishes": ["Puri", "Sabzi", "Halwa"], "approximateCrowd": 250 },
  "evidencePhotos": [
    {
      "imageUrl": "http://localhost:5000/uploads/events/evidence-….jpg",
      "capturedAt": "2026-12-23T01:05:12.000Z",
      "uploadedAt": "2026-12-23T01:05:14.000Z",
      "source": "CAMERA"
    }
  ],
  "invitationCard": null,
  "upvoteCount": 1,
  "hasUpvoted": false,
  "isOwner": false,
  "organizer": { "name": "Asha Verma" },
  "distanceKm": 0.63,
  "createdAt": "2026-12-23T01:05:14.000Z"
}
```

Never present in public event payloads: organiser email, `createdBy` id, `passwordHash`, storage `publicId`s, `provider`, `__v`. When an invitation card exists, `invitationCard` is `{ fileUrl, downloadUrl, fileType, fileName, uploadedAt }`.

### 7.5 Upvote endpoints

| Method | Path | Auth | Success | Errors |
| --- | --- | --- | --- | --- |
| `POST` | `/events/:id/upvote` | Required | `201 { upvoted: true, upvoteCount }` | `409 ALREADY_UPVOTED`, `409 EVENT_NOT_ACTIVE`, `404 EVENT_NOT_FOUND` |
| `DELETE` | `/events/:id/upvote` | Required | `200 { upvoted: false, upvoteCount }` | `404 UPVOTE_NOT_FOUND`, `409 EVENT_NOT_ACTIVE`, `404 EVENT_NOT_FOUND` |
| `GET` | `/events/:id/upvotes` | Optional | `200 { upvoted, upvoteCount }` | `404 EVENT_NOT_FOUND` |

Only `ACTIVE`, future events can be upvoted or un-upvoted. The unique index on `{ userId, eventId }` guarantees one upvote per person even if two requests arrive at the same moment.

### 7.6 Report endpoint

| Method | Path | Auth | Body | Success | Errors |
| --- | --- | --- | --- | --- | --- |
| `POST` | `/events/:id/report` | Required (rate-limited: 10 per 15 min per IP by default) | `{ reason, details? }` | `201 { id, eventId, reason, status: "OPEN", createdAt }` | `409 ALREADY_REPORTED`, `409 EVENT_NOT_ACTIVE`, `404 EVENT_NOT_FOUND` |

`reason` must be one of `FAKE_OR_SCAM`, `MISLEADING_ACCESS`, `WRONG_LOCATION`, `ALREADY_OVER_OR_CANCELLED`, `SAFETY_CONCERN`, `OTHER`. `details` is optional, up to 500 characters. Reports are private: they are never returned by any public endpoint.

### 7.7 Quick PowerShell examples

```powershell
# Public nearby search
Invoke-RestMethod -Uri 'http://localhost:5000/api/events/nearby?lat=26.8467&lng=80.9462&radiusKm=5'

# Log in and keep the session cookie in $session (state-changing requests need the CSRF header)
$body = @{ email = 'demo@bhandara.test'; password = 'Bhandara@123' } | ConvertTo-Json
Invoke-RestMethod -Uri 'http://localhost:5000/api/auth/login' -Method Post `
  -ContentType 'application/json' -Headers @{ 'X-Requested-With' = 'bhandara-web' } `
  -Body $body -SessionVariable session

# Call an authenticated endpoint
Invoke-RestMethod -Uri 'http://localhost:5000/api/events/my-events' -WebSession $session
```

---

## 8. Authentication Flow

1. **Register** — `POST /api/auth/register` validates name, email, password strength and confirmation (Zod), sanitizes the name, checks for an existing email, hashes the password with bcrypt (`BCRYPT_ROUNDS`, default 10) and creates the user. A JWT (payload: user id) is signed with `JWT_SECRET` and set as the `bhandara_token` cookie. The response returns the public user only.
2. **Login** — `POST /api/auth/login` looks up the user by email, compares the password with bcrypt and sets the same cookie. Wrong email and wrong password produce the same `401 INVALID_CREDENTIALS` message.
3. **Cookie attributes** (`backend/src/utils/cookies.ts`)
   - `HttpOnly` — JavaScript cannot read it (an XSS bug cannot steal the session).
   - `Path=/`, `Max-Age=7 days` (cookie lifetime; JWT lifetime is `JWT_EXPIRES_IN`, default `7d`).
   - `SameSite`: `Lax` in development; `None` + `Secure` in production (for a frontend on a different domain than the API). Override with `COOKIE_SAME_SITE=lax|strict|none` if you deploy both on the same site.
4. **Authenticated requests** — the `authenticate` middleware reads the cookie, verifies the JWT, loads the user and attaches it to the request; `optionalAuth` does the same but lets anonymous visitors through (so public details and nearby results can include `hasUpvoted` / `isOwner` for logged-in viewers).
5. **Logout** — clears the cookie; the frontend also clears the entire React Query cache so no personal data lingers in memory.
6. **`/api/auth/me`** — used by the frontend on startup to restore the session.

**Frontend session handling**

- `AuthProvider` loads `/auth/me` once; while loading, protected routes show "Checking your login…".
- `ProtectedRoute` wraps `/add`, `/events/:id/edit` and `/my-events`. Logged-out visitors are redirected to `/login?next=<encoded path>` and returned there after login. `safeNextPath()` only allows same-site relative paths, preventing open redirects.
- In-place auth: clicking **Upvote** (or **Report**) while logged out opens the `AuthDialog` with a short explanation and remembers the pending action; after logging in or registering inside the dialog, the pending action runs automatically.
- On any `401` from the API, the frontend clears the cached user and shows the login prompt again.

**Rate limiting (per IP, per window — default 15 minutes, in-memory)**

| Limiter | Applies to | Default max |
| --- | --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login` | 30 |
| General API | all `/api/*` requests | 600 |
| Event create | `POST /events` | 20 |
| Reports | `POST /events/:id/report` | 10 |

All limits are configurable through environment variables and return `429 RATE_LIMITED`. Behind a reverse proxy set `TRUST_PROXY=1` (or the correct hop count) so rate limiting sees real client IPs.

---

## 9. Geospatial Discovery (Explore)

**Location sources**

- **Browser geolocation** (`navigator.geolocation.getCurrentPosition`, high accuracy, 10 s timeout) wrapped in `useGeolocation`. The hook exposes explicit statuses: `idle`, `requesting`, `granted`, `denied`, `unavailable`, `timeout`, `unsupported`, with clear messages and a **Try my location** retry. Explore requests location automatically once when the URL has no coordinates; the URL is updated with the resulting coordinates.
- **Manual selection** via the location picker dialog: search a place (Nominatim), click the map, or use the current map centre. If place search or reverse geocoding is unavailable, the coordinates from the map pin are still used and the label falls back to a readable coordinate string.
- **No location history**: Explore coordinates are never sent to or stored by our backend. Only the venue coordinates of an event you choose to publish are stored.

**Radius options**: 1, 2, 3, 5, 10, 15, 20, 30, 40 km (default 5 km). A horizontal row of pill buttons shows the active radius with `aria-pressed`. The empty state suggests the next larger radius and one click increases it ("Increase radius to 10 km"). At 40 km the hint explains this is the largest radius.

**Query pipeline** (`event.service.ts` → `nearbyEvents`)

1. `$geoNear` with `near: { type: 'Point', coordinates: [lng, lat] }`, `distanceField: 'distanceMeters'`, `maxDistance: radiusKm * 1000`, `spherical: true`, `key: 'location'`.
2. Filter inside `$geoNear.query`:
   - `status: 'ACTIVE'`
   - `eventDateTime: { $gt: now }` (ended events are never discoverable, even before the expiry sweep runs)
   - `accessType: { $in: ['PUBLIC', 'ORGANIZER_APPROVED'] }` unless `includeRestricted=true`, in which case all four access types are allowed
   - optional `eventType`
3. Sort by `distanceMeters`, then `eventDateTime`, then `_id` for stable pagination.
4. `$facet`: `items` (skip/limit for the requested page) and `totalCount` (`$count`).
5. Upvote counts for the page's event ids are fetched with one grouped aggregation; the viewer's own upvotes are fetched in one query; organiser names are fetched in one query (names only).
6. Each row is converted with `serializeEvent()`, adding `distanceKm`, `upvoteCount`, `hasUpvoted`, `isOwner` and `organizer.name`.
7. Response `meta`: `{ page, limit, total, totalPages, radiusKm }`.

**Frontend state**: `lat`, `lng`, `place`, `radius`, `type`, `restricted`, `page`, `view` live in the URL. TanStack Query caches each combination under `['events', 'nearby', {...}]`; changing a filter refetches and keeps the previous page visible while loading ("Updating…").

**Views**

- **List** — responsive card grid with pagination controls.
- **Map** — Leaflet map with custom pins, the visitor's location marker, popups with name/date/distance and a "View details" link. Clicking a pin does not lose the current filters.

---

## 10. File Storage & Cloudinary Setup

**Rules enforced on the server before anything is stored** (`backend/src/utils/fileType.ts`, `event.service.ts`, `middleware/upload.ts`)

- Files are received with Multer **memory storage** and validated in memory — nothing touches disk or Cloudinary until the whole request is valid.
- **Declared MIME type** must be allowed for the field:
  - `evidencePhoto`: `image/jpeg`, `image/png`, `image/webp` (max **5 MB** by default).
  - `invitationCard`: `image/jpeg`, `image/png`, `application/pdf` (max **8 MB** by default).
- **Magic-byte check**: the real file signature is inspected (JPEG `FF D8 FF`, PNG `89 50 4E 47`, WebP `RIFF….WEBP`, PDF `%PDF-`). A text file renamed to `.png` is rejected with `415 INVALID_FILE_CONTENT`; a real JPEG declared as `image/png` is rejected with `415 FILE_TYPE_MISMATCH`.
- **Camera capture timestamps**: when `evidenceSource=CAMERA` and a photo is present, `evidenceCapturedAt` is required (`CAPTURE_TIMESTAMP_REQUIRED`) and must be no more than 15 minutes old and not more than 2 minutes in the future (`INVALID_CAPTURE_TIMESTAMP`). Stored on the photo as `capturedAt` with `source: 'CAMERA'`. Device uploads are stored with `source: 'UPLOAD'` and `capturedAt: null` — even if a timestamp is sent, it is ignored for uploads.
- **Invitation authorization**: uploading an `invitationCard` requires `invitationAuthorized=true`, otherwise `400 INVITATION_AUTHORIZATION_REQUIRED`.
- **Orphan protection**: on create, everything is validated before any upload; if saving the document fails afterwards, uploaded files are destroyed. On update, replaced/removed files are destroyed after the document is saved.

**Storage drivers** (`backend/src/services/storage/`)

| Driver | When used | Where files go | Public URL |
| --- | --- | --- | --- |
| `cloudinary` | Whenever `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` are all set — **mandatory in production** (the server refuses to start without them) | Cloudinary folders `bhandara/events/evidence` and `bhandara/events/invitations`; images are limited to 1600 px wide with automatic quality; PDFs are uploaded as `raw` | `secure_url`; invitation `downloadUrl` adds the `fl_attachment` flag so browsers download instead of opening inline |
| `local` | Development/test only, when Cloudinary credentials are missing | `backend/uploads/events/<kind>-<uuid>.<ext>` (folder is git-ignored) | `<SERVER_URL or http://localhost:PORT>/uploads/events/<file>` |

MongoDB stores only the metadata shown in [Database Schema](#6-database-schema) — never file bytes.

**Cloudinary setup**

1. Create a free account at <https://cloudinary.com> and open the **Programmable Media → Dashboard**.
2. Copy **Cloud name**, **API Key** and **API Secret**.
3. Put them in `backend/.env`:
   ```env
   CLOUDINARY_CLOUD_NAME=your_cloud_name
   CLOUDINARY_API_KEY=your_api_key
   CLOUDINARY_API_SECRET=your_api_secret
   ```
4. Restart the backend. `GET /api/health` is unchanged; new uploads now go to Cloudinary. You can confirm in the Cloudinary Media Library under `bhandara/events/…`.

> In development you can skip Cloudinary entirely: with those three variables empty the API falls back to local disk storage automatically. In production the API validates the environment at startup and exits if Cloudinary credentials are missing or `JWT_SECRET` is shorter than 32 characters.

---

## 11. Local Setup — Step by Step

**Prerequisites**

- Node.js **20.19 or newer** (developed and tested on Node 25.2.1) and npm.
- A MongoDB database: either **MongoDB Atlas** (free M0 cluster — see [section 13](#13-mongodb-atlas-setup)) or a **local MongoDB** server.
- Cloudinary is optional for local development (local disk fallback is used when its variables are empty).
- All commands below are **PowerShell** commands, run from the project root unless stated otherwise.

### Step 1 — Go to the project folder

```powershell
cd C:\Users\LENOVO\bhandara-com
```

### Step 2 — Install dependencies

```powershell
npm install
npm install --prefix backend
npm install --prefix frontend
```

Or in one go: `npm run install:all` (installs root, backend and frontend).

### Step 3 — Create the environment files

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

### Step 4 — Fill in `backend/.env`

Open `backend/.env` in any editor and set at least:

```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/bhandara?retryWrites=true&w=majority
JWT_SECRET=<a long random string, at least 32 characters>
CLIENT_URL=http://localhost:5173
SERVER_URL=http://localhost:5000
```

Generate a strong secret with:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Leave the `CLOUDINARY_*` lines as placeholders to use the local disk fallback, or fill them in to use Cloudinary (see [section 10](#10-file-storage--cloudinary-setup)).

The frontend's `frontend/.env` already contains the correct local value (`VITE_API_URL=http://localhost:5000/api`).

### Step 5 — Make sure MongoDB is reachable

- **Atlas:** nothing to start locally — just make sure your current IP is allowed in Atlas (see [section 13](#13-mongodb-atlas-setup)).
- **Local MongoDB:** start the MongoDB service (for example `Get-Service MongoDB` / `Start-Service MongoDB` if installed as a service) and use `MONGODB_URI=mongodb://127.0.0.1:27017/bhandara`.

### Step 6 — Start the backend (Terminal 1)

```powershell
cd C:\Users\LENOVO\bhandara-com\backend
npm run dev
```

You should see `[db] Connected to MongoDB` and `[server] Bhandara.com API listening on http://localhost:5000 (development)`.
Check it in a browser or with PowerShell:

```powershell
Invoke-RestMethod -Uri 'http://localhost:5000/api/health'
```

### Step 7 — Start the frontend (Terminal 2)

```powershell
cd C:\Users\LENOVO\bhandara-com\frontend
npm run dev
```

Vite prints a local URL, normally **<http://localhost:5173>**. Open it in Chrome, Edge or Firefox.

> **Shortcut:** from the project root, `npm run dev` starts both servers together with `concurrently`. Two separate terminals are easier to read when something goes wrong.

### Step 8 — Try it

1. Open <http://localhost:5173/explore>, allow location (or choose a place manually, e.g. Lucknow), and browse. With no data you will see *"No celebrations found within this radius."*
2. Click **Join free** and create an account, then **Add update** → choose a category → fill the form → pin the venue → take a photo with your camera or upload one → **Publish update**.
3. Optionally seed sample data around Lucknow (see [section 16](#16-seed-script-development-only)) and log in as the demo user.

### Optional — production build locally

```powershell
cd C:\Users\LENOVO\bhandara-com
npm run build
```

This compiles the backend to `backend/dist` and the frontend to `frontend/dist`. You can then run the compiled backend with `npm start --prefix backend` and preview the frontend build with `npm run preview --prefix frontend` (<http://localhost:4173>, add `http://localhost:4173` to `CLIENT_URL` and restart the backend if you use the preview).

---

## 12. Environment Variables

### 12.1 Backend (`backend/.env`) — see `backend/.env.example`

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | `development`, `test` or `production`. Production adds strict startup checks |
| `PORT` | No | `5000` | API port |
| `MONGODB_URI` | **Yes** | — | MongoDB connection string, including the database name |
| `JWT_SECRET` | **Yes** | — | Secret used to sign login tokens. At least 16 chars; **at least 32 chars in production** |
| `JWT_EXPIRES_IN` | No | `7d` | Token lifetime (`zeit/ms` format, e.g. `7d`, `12h`) |
| `CLIENT_URL` | No | `http://localhost:5173` | Allowed frontend origin(s) for CORS and cookies; comma-separate multiple origins |
| `SERVER_URL` | No | `http://localhost:<PORT>` | Public base URL of this API; used to build local upload URLs in development |
| `CLOUDINARY_CLOUD_NAME` | Production: **Yes** | — | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Production: **Yes** | — | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Production: **Yes** | — | Cloudinary API secret |
| `COOKIE_SAME_SITE` | No | `lax` (dev) / `none` (prod) | `lax`, `strict` or `none`. `none` forces `Secure` cookies (HTTPS required) |
| `UPLOAD_DIR` | No | `uploads` (relative to `backend/`) | Folder for the local development storage driver |
| `BCRYPT_ROUNDS` | No | `10` | bcrypt cost factor (4–15) |
| `AUTH_RATE_LIMIT_MAX` | No | `30` | Login/register requests per IP per window |
| `GENERAL_RATE_LIMIT_MAX` | No | `600` | All `/api` requests per IP per window |
| `EVENT_CREATE_RATE_LIMIT_MAX` | No | `20` | Event creations per IP per window |
| `REPORT_RATE_LIMIT_MAX` | No | `10` | Reports per IP per window |
| `RATE_LIMIT_WINDOW_MINUTES` | No | `15` | Rate-limit window length |
| `MAX_EVIDENCE_PHOTO_MB` | No | `5` | Max evidence photo size in MB |
| `MAX_INVITATION_MB` | No | `8` | Max invitation card size in MB |
| `TRUST_PROXY` | No | `0` | Express `trust proxy` value; set `1` behind Render/Railway/Nginx so rate limiting sees real IPs |

### 12.2 Frontend (`frontend/.env` or `frontend/.env.local`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_URL` | No | `http://localhost:5000/api` | Base URL of the backend API, including `/api` and without a trailing slash. This value is embedded in the browser bundle at build time — **never put secrets in `VITE_*` variables** |

---

## 13. MongoDB Atlas Setup

1. Sign in at <https://www.mongodb.com/cloud/atlas> and create a **free M0 cluster** (any cloud provider/region close to your users).
2. **Database Access → Add New Database User**: choose password authentication, set a username and a strong password, and give it the *Read and write to any database* role (or scope it to your database).
3. **Network Access → Add IP Address**:
   - For local development, add **your current IP address** (Atlas shows "Add Current IP Address").
   - For a deployed backend (Render, Railway, Fly, etc.), add the outbound IPs of your host — or `0.0.0.0/0` if the host has no fixed IPs (acceptable for a hobby project; combine with a strong DB password).
4. **Database → Connect → Drivers** and copy the connection string, which looks like:
   ```text
   mongodb+srv://<db_username>:<db_password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
   ```
5. Put the database name **before** the query string and replace the placeholders:
   ```text
   mongodb+srv://bhandara_user:MySecretPass@cluster0.xxxxx.mongodb.net/bhandara?retryWrites=true&w=majority
   ```
   If your password contains special characters (`@ : / ? # [ ] %`), URL-encode them (for example `@` → `%40`) or choose an alphanumeric password.
6. Set that value as `MONGODB_URI` in `backend/.env`.
7. Start the backend. Mongoose creates the collections and indexes on first use, including the **`2dsphere` index on `events.location`**. You can verify it in Atlas under **Database → Browse Collections → events → Indexes**. If your user lacks permission to create indexes, create it manually: `{ "location": "2dsphere" }`, and `{ "status": 1, "eventDateTime": 1, "accessType": 1 }` for best performance.
8. **Network:** make sure your network allows outbound TLS to MongoDB Atlas. Corporate networks, VPNs or firewalls sometimes block port 27017 / SRV lookups; if the backend logs a connection error, check that first.

---

## 14. Testing

### 14.1 Commands

```powershell
cd C:\Users\LENOVO\bhandara-com

npm test                # backend tests, then frontend tests
npm run test:backend    # Vitest + Supertest + mongodb-memory-server
npm run test:frontend   # Vitest + jsdom + Testing Library
npm run typecheck       # tsc --noEmit (backend: src + tests; frontend: src + tests)
npm run lint            # ESLint (backend and frontend)
npm run build           # backend tsc build + frontend tsc + vite build
```

You can also run them inside each package (`cd backend; npm test`, `cd frontend; npm test`).

### 14.2 Backend test suites — 7 files, 57 tests

| File | What it verifies |
| --- | --- |
| `tests/auth.test.ts` | Register (201, cookie set, duplicate email 409, validation 400), login (wrong password 401, generic message), logout clears cookie, `/me` with and without cookie, `passwordHash` never returned, password strength rules |
| `tests/events.test.ts` | Create (validation, future date, sanitization, bhandara/wedding details, camera capture timestamp rules, invitation authorization, duplicate event 409 with `existingEventId`, multipart uploads), public details (404 for removed), edit (partial updates, clearing fields/dishes, replace/remove files, owner-only 403), soft delete, My updates (all statuses, newest first) |
| `tests/nearby.test.ts` | `$geoNear` radius filtering and ordering, default exclusion of `INVITATION_ONLY` / `UNKNOWN`, `includeRestricted=true`, category filter, pagination meta (including `totalPages: 0`), expired/removed events excluded, no private fields or emails in the response, `hasUpvoted`/`isOwner` for viewers |
| `tests/upvotes.test.ts` | Auth required, add (201), duplicate (409 `ALREADY_UPVOTED`), remove (200) and missing remove (404), counts, state endpoint, concurrency safety via the unique index, expired/removed events rejected |
| `tests/reports.test.ts` | Auth required, valid reasons, optional details validation, duplicate report 409, inactive events 409, unknown/removed events 404, reports never exposed publicly |
| `tests/storage.test.ts` | Magic-byte detection (JPEG/PNG/WebP/PDF and disguised files), MIME mismatch, size limits, Cloudinary driver with an injected fake client (upload options, folder, `fl_attachment` download URL, destroy), local driver fallback (files on disk, served URL), storage selection rules |
| `tests/rateLimit.test.ts` | Auth, report and general limiters return `429 RATE_LIMITED` in the standard error envelope |

Backend tests use **`mongodb-memory-server`**: each test file gets its own temporary, real MongoDB instance — no Atlas or local MongoDB needed for tests, and your development data is never touched.

> **First-run note (`mongodb-memory-server`).** On the first test run, `mongodb-memory-server` downloads a MongoDB binary (about 880 MB) into its cache. `backend/tests/setup.ts` and `backend/package.json` configure the cache folder as `backend/node_modules/.cache/mongodb-memory-server` so it is reused on every run. If your network blocks the download:
> - re-run once the network is available, or
> - point `MONGOMS_DOWNLOAD_DIR` at a folder where the binary is already cached, or
> - set `MONGOMS_SYSTEM_BINARY` to the full path of an existing `mongod` executable so no download is attempted.

### 14.3 Frontend test suites — 7 files, 43 tests

| File | What it verifies |
| --- | --- |
| `src/lib/utils.test.ts` | Formatting helpers, distance/time formatting, `toLocalDateTimeInput` / `fromLocalDateTimeInput` round-trips, default event date |
| `src/lib/navigation.test.ts` | `safeNextPath` rejects external URLs, protocol-relative paths, backslashes, newlines, auth pages; accepts safe internal paths |
| `src/components/events/EventCard.test.tsx` | Card renders category, access label, distance, date, dishes, family details, upvote count, invitation link only when a card exists, owner-agnostic actions |
| `src/components/auth/AuthForm.test.tsx` | Validation messages, password mismatch, API error display, successful submit payload |
| `src/components/events/CameraCapture.test.tsx` | Environment-facing camera request, capture → preview → timestamp → file, retake, flip camera stops the previous stream, cancel and unmount stop all tracks, unsupported-browser message, errors for denied / missing camera |
| `src/pages/AddEventPage.test.tsx` | Category step (five categories), dynamic fields per category, required-field validation, publish request shape, success screen, duplicate event error with link to the existing update, retry without losing form data |
| `src/pages/ExplorePage.test.tsx` | No-coordinates state, granted geolocation fills the URL and fetches, radius change refetches, category filter, restricted toggle, empty state and "Increase radius", results rendering, list/map switch |

### 14.4 Results actually observed

These are the real results from the final verification runs on the finished code in this workspace (Windows 11, Node v25.2.1, npm 11.6.2):

| Check | Command | Result |
| --- | --- | --- |
| Backend tests | `npm run test:backend` | **7 files, 57/57 tests passed** |
| Frontend tests | `npm run test:frontend` | **7 files, 43/43 tests passed** |
| Backend typecheck | `npm run typecheck --prefix backend` | Passed (exit 0) |
| Frontend typecheck | `npm run typecheck --prefix frontend` | Passed (exit 0) |
| Backend lint | `npm run lint --prefix backend` | Passed (exit 0) |
| Frontend lint | `npm run lint --prefix frontend` | Passed (exit 0) |
| Backend build | `npm run build --prefix backend` | Passed (exit 0) |
| Frontend build | `npm run build --prefix frontend` | Passed (exit 0); Vite reports a bundle-size warning (main chunk ≈ 975 kB) — informational only |

### 14.5 Live browser verification performed during development

In addition to the automated suites, the finished app was exercised end-to-end in a real browser during development, using a **temporary Playwright script** (not included in this repository) that drove installed **Google Chrome** against the real backend, the real Vite dev server and a real local MongoDB instance. External map tiles, Google Fonts and Nominatim were stubbed so the run did not depend on the internet, and Chrome's built-in fake camera device was used to exercise `getUserMedia`. All **16 scenarios passed** with no uncaught page errors:

1. Landing page loads for a logged-out visitor; header shows Log in / Join free.
2. Register via the auth dialog; HTTP-only cookie not readable from JavaScript; `/api/auth/me` returns the user with no password fields; session survives reload.
3. Explore auto-detects geolocation (coordinates appear in the URL), shows *"No celebrations found within this radius."*, increases radius to 10 km and 40 km, then back to 5 km.
4. Add a Bhandara: category step → form → map pin with reverse-geocoded label → live camera preview → **Capture photo** → **Use this photo** (camera badge + captured time shown separately) → publish → success screen.
5. Details page shows camera capture time, upload time, dishes, crowd, access label, owner actions, no report button for the owner, no invitation link without an uploaded card; upvote toggles 0 → 1 → 0.
6. Owner edits crowd and dishes; changes are saved.
7. Duplicate submission is blocked with the link to the existing update and the form keeps all values.
8. Invitation-only Wedding with uploaded photo and PDF invitation card: publishing without the permission checkbox is blocked and keeps all data; confirming and retrying succeeds.
9. Wedding details show family details, "Invitation only" label, "Authorized upload", preview and download links; the PDF is actually served by the backend with `%PDF-` bytes.
10. Explore hides invitation-only events by default, shows them with "Show restricted listings", shows the invitation link only on the event that has a card, and the map view pin popup navigates to details.
11. Logged-out upvote opens the auth dialog; switching to register and creating an account resumes the pending upvote (real count 1, persisted after reload).
12. A second user reports the event; the success state appears; a second report is rejected with the "already reported" message.
13. Owner sees the real upvote count from the other user; My updates lists both events; removing the wedding marks it "Removed / Hidden from the community", makes details return `404 EVENT_NOT_FOUND`, removes it from Explore even with restricted listings on.
14. Logout works; visiting `/add` redirects to `/login?next=/add`; a wrong password shows "Invalid email or password."; logging in returns to `/add`.
15. Live API security spot-checks: missing CSRF header → `403 CSRF_HEADER_MISSING`; another user editing/deleting → `403 NOT_EVENT_OWNER`; anonymous `/me` → `401`; public event payload contains no emails, `createdBy` or password fields; duplicate upvote → `409 ALREADY_UPVOTED`; duplicate report → `409 ALREADY_REPORTED`; a text file disguised as `fake.png` → `415 INVALID_FILE_CONTENT`; a past date → `400 VALIDATION_ERROR`; removing an upvote → `200` then `404 UPVOTE_NOT_FOUND`.
16. Mobile viewport (390×844): navigation menu works, Explore and details render, and landing, Explore, details, login and register pages have no horizontal page overflow.

The development seed script was also executed against the temporary database: first run created the demo user and 5 sample events; a second run created 0 and skipped 5; running with `NODE_ENV=production` exited with code 1 and the refusal message.

### 14.6 What was NOT tested

- **Live Cloudinary uploads** — no Cloudinary account/credentials were available in this environment. The Cloudinary driver is covered by unit tests with an injected fake client, and live verification exercised the local disk fallback driver instead.
- **A physical phone camera** — the camera pipeline was exercised in desktop Chrome with its fake media device, not on a real phone. `getUserMedia` requires HTTPS (or localhost) on real devices.
- **Real map tiles / Nominatim in the automated browser run** — these were stubbed during the scripted run. The app loads public OpenStreetMap tiles and Nominatim at runtime when the browser has internet access.
- **Deployment to a cloud host** — the production build and compiled server were run locally; no live cloud deployment was performed.

---

## 15. Production Build & Deployment

### 15.1 Build

```powershell
cd C:\Users\LENOVO\bhandara-com
npm run build
```

- Backend output: `backend/dist` (start with `npm start --prefix backend` → `node dist/server.js`).
- Frontend output: `frontend/dist` (static HTML/CSS/JS — host it anywhere that serves static files).

### 15.2 Backend hosting (Render, Railway, Fly.io, a VPS, …)

| Setting | Value |
| --- | --- |
| Root directory | `backend` |
| Build command | `npm install && npm run build` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Node version | 20.19+ |

Required environment variables in production:

```env
NODE_ENV=production
PORT=<provided by host or 5000>
MONGODB_URI=mongodb+srv://…/bhandara?retryWrites=true&w=majority
JWT_SECRET=<at least 32 random characters>
JWT_EXPIRES_IN=7d
CLIENT_URL=https://your-frontend-domain.example
SERVER_URL=https://api.your-domain.example
CLOUDINARY_CLOUD_NAME=…
CLOUDINARY_API_KEY=…
CLOUDINARY_API_SECRET=…
TRUST_PROXY=1
```

- In production the server **refuses to start** if Cloudinary credentials are missing or `JWT_SECRET` is shorter than 32 characters.
- `CLIENT_URL` must exactly match the browser origin of the frontend (scheme + host + port, no trailing slash). Multiple origins are comma-separated.
- `SERVER_URL` is the public HTTPS origin of the API.
- Use HTTPS everywhere: the auth cookie uses `SameSite=None; Secure` in production.

### 15.3 Frontend hosting (Netlify, Vercel, Cloudflare Pages, S3 + CloudFront, Nginx, …)

| Setting | Value |
| --- | --- |
| Root directory | `frontend` |
| Build command | `npm install && npm run build` |
| Output directory | `dist` |
| Environment variable | `VITE_API_URL=https://api.your-domain.example/api` |
| SPA fallback | Rewrite all unknown paths to `/index.html` (the app uses client-side routes such as `/explore`, `/events/:id`, `/add`) |

**Cookie / CORS checklist for a split deployment** (frontend on one domain, API on another):

1. `CLIENT_URL` on the backend lists the exact frontend origin(s), e.g. `https://bhandara.example.com`.
2. Both sites are served over HTTPS so the `Secure` cookie is accepted.
3. The frontend bundle was built with the public HTTPS `VITE_API_URL` (including `/api`).
4. Log in once and confirm the browser's cookie storage shows `bhandara_token` for the API domain with `HttpOnly`, `Secure` and `SameSite=None`.
5. If you instead put the API and frontend on the **same site** (for example `https://bhandara.example.com` with `/api` reverse-proxied to the backend), you can set `COOKIE_SAME_SITE=lax` and `VITE_API_URL=https://bhandara.example.com/api`.

### 15.4 Deployment notes

- **MongoDB Atlas** must allow the backend host's IP addresses (see [section 13](#13-mongodb-atlas-setup)).
- **Rate limiting** is in-memory and per process. On hosts that run several instances, limits apply per instance; a shared store would be needed for strict global limits (intentionally out of scope for V1 — no Redis).
- **Expiry sweep** runs every 5 minutes inside each API process; it is idempotent, and discovery queries filter by date regardless, so correctness does not depend on it.
- **Uploads** go to Cloudinary in production; the local `uploads/` folder is only a development fallback and is not used when Cloudinary credentials are configured.
- The compiled backend was run locally during verification; no managed cloud deployment was performed as part of this project.

---

## 16. Seed Script (Development Only)

The backend includes an **optional** seed script that adds clearly-labelled sample data so Explore and radius filters are easy to try before real people post.

```powershell
cd C:\Users\LENOVO\bhandara-com\backend
npm run seed
```

or from the project root: `npm run seed`.

**What it does**

- Refuses to run when `NODE_ENV=production` (prints a refusal message and exits with code 1).
- Creates (or reuses) a demo account:
  - Email: `demo@bhandara.test`
  - Password: `Bhandara@123`
  - Name: `Bhandara Demo Team`
- Creates **five sample events** around Lucknow (`26.8467, 80.9462`), every name prefixed with `Sample:`:
  1. Sunday Bhandara at Hanuman Mandir — `PUBLIC`, ~1 km away
  2. Sangeet Night — Aggarwal Family — `ORGANIZER_APPROVED`, ~2.4 km away
  3. Sharma–Verma Wedding Reception — `PUBLIC`, ~3.5 km away
  4. Invitation-Only Bhandara (restricted listing) — `INVITATION_ONLY`, ~1.7 km away (only visible with "Show restricted listings")
  5. Bhandara at Kanpur Community Ground — `PUBLIC`, ~26 km away (only visible at larger radii)
- Is **idempotent**: running it again skips events that already exist for the demo user and reports `0 created, 5 already present`.
- Uses the `MONGODB_URI` from `backend/.env`. Never run it against a production database — it is for local development and demos only.

After seeding, open Explore near Lucknow with a 5 km radius: you should see the first three public/approved events; tick **Show restricted listings** to see the invitation-only one; switch to 30 or 40 km to see the Kanpur one.

---

## 17. Security

| Area | What is implemented |
| --- | --- |
| **Passwords** | bcrypt hashing (`bcryptjs`, configurable cost), strength rules (8–128 chars, upper + lower + number), never logged or returned; `passwordHash` is `select: false` and stripped by `toJSON` |
| **Sessions** | JWT in an `HttpOnly` cookie (`SameSite=Lax` in dev, `None; Secure` in prod), 7-day lifetime, cleared on logout; no tokens in `localStorage` |
| **CSRF** | Every state-changing `/api` request must send `X-Requested-With: bhandara-web`; combined with the CORS allowlist this blocks cross-site form/fetch CSRF |
| **CORS** | Explicit origin allowlist from `CLIENT_URL`, `credentials: true`, restricted methods and headers |
| **Headers** | `helmet` (with `crossOriginResourcePolicy: cross-origin` so the frontend can display uploaded images), `x-powered-by` disabled |
| **Input validation** | Zod schemas on every body, query and route param; strict enums; numeric ranges; coordinate bounds; future-date checks; length limits; multipart strings coerced and validated |
| **Sanitization** | Free-text fields (names, venue, address, dishes, report details) are cleaned with `sanitize-html` (no HTML tags survive) and trimmed |
| **Output shaping** | Dedicated serializers return only public fields. Public payloads never include emails, `createdBy`, `passwordHash`, storage `publicId`s or `provider`. Organiser display name only |
| **Authorization** | Ownership checks on edit/delete (`403 NOT_EVENT_OWNER`); auth required for create, my-events, upvotes, reports; owner-only UI actions are also hidden client-side |
| **Upvotes & reports integrity** | Unique database indexes on `{ userId, eventId }` and `{ eventId, reportedBy }`; counts are computed from real records only; no fake counts or rewards |
| **File uploads** | Multer memory storage; per-field MIME allowlists; magic-byte signature checks; declared MIME must match the real type; per-kind size limits (5 MB photo / 8 MB invitation); invitation upload requires explicit authorization; camera timestamps validated to a tight window; files validated before any upload; orphans cleaned up |
| **Binary storage** | Files are never stored in MongoDB — only URLs and metadata; production requires Cloudinary; local fallback is served from `/uploads` with directory listing and dotfiles disabled |
| **Privacy** | Explore coordinates are never persisted (URL-only, client-side); public responses contain no emails or private account data; reports are private; no third-party analytics or trackers |
| **Abuse prevention** | Rate limits on auth (30/15 min), event creation (20/15 min), reports (10/15 min) and the whole API (600/15 min), all configurable; duplicate event submissions blocked; duplicate upvotes/reports blocked |
| **Error handling** | Centralised handler with one JSON error shape; unexpected errors log server-side and return a generic `INTERNAL_ERROR` with no stack trace; invalid ids return clean 400/404 errors |
| **Frontend safety** | React escapes all rendered text by default; `safeNextPath()` blocks open redirects after login; external links use `rel="noopener noreferrer"`; no `dangerouslySetInnerHTML` |
| **Secrets** | `.env` files are git-ignored; only `.env.example` files with placeholders are tracked; production startup validates Cloudinary credentials and JWT secret length |
| **Expiry / lifecycle** | Ended events cannot be discovered, upvoted or reported; removed events are hidden and return 404 publicly |

---

## 18. Known Limitations & Ideas for V2

**Current V1 limitations**

- **Single evidence photo in the UI.** The schema stores `evidencePhotos` as an array, but the Add/Edit form manages one photo at a time.
- **No moderation dashboard.** Reports are stored in `event_reports` with status `OPEN`; reviewing and resolving them is done manually in the database (or with future admin tooling). There is no in-app admin role.
- **No email verification, password reset or social login.** Accounts are email + password only.
- **No real-time push.** New or changed events appear on the next fetch/refetch (navigation, filter change, window focus or manual refresh).
- **Location search and reverse geocoding depend on public Nominatim**, which is rate-limited and requires internet access. When it fails, picking a pin on the map still works and uses the pin's coordinates.
- **Map tiles come from the public OpenStreetMap tile servers**, which are subject to the OSM tile usage policy. A high-traffic production deployment should use a commercial tile provider or self-hosted tiles.
- **Rate limiting and the expiry sweep are in-process** (in-memory limiter, 5-minute interval). That is fine for a single instance; multi-instance deployments would need a shared limiter store and a single scheduled job.
- **No Redis, no Docker, no Next.js** — by design for V1.
- **Local disk storage is a development-only fallback**; production requires Cloudinary.
- **Cloudinary live uploads and a physical phone camera were not exercised in this environment** (see [section 14.6](#146-what-was-not-tested)).
- **Large frontend bundle.** Vite warns that the main chunk is around 975 kB (≈ 292 kB gzipped) because Leaflet and the UI libraries are bundled together; route-level code splitting is not implemented yet.
- **Accessibility** has not been through a formal WCAG audit, although semantic landmarks, labels, focus styles and Radix primitives are used throughout.
- **English-only interface.** Copy has an Indian flavour but there is no language switcher.
- **No comments, chat, notifications or organiser verification.** Invitation cards are shared on the uploader's confirmation only.

**Possible V2 improvements**

- Multiple evidence photos with a gallery, plus image compression before upload.
- Admin/moderation screens for the report queue, event approval and user management.
- Email verification, password reset and optional Google login.
- Route-level code splitting and a configurable map tile provider.
- Push/browser notifications for saved areas or categories, and "remind me" for events.
- Organiser-claimed events and verified family/temple pages.
- Shared rate-limit store (e.g. Redis) and background worker for expiry once deployed on multiple instances.
- Hindi/regional language support and a formal accessibility audit.

---

*Built as Bhandara.com V1 — a complete, honest foundation to build on.*
