# Bhandara.com — V1

> **Shaadi ho ya Bhandara, update milega tumhara!**
> A community-powered, location-based way to find real bhandaras, weddings, receptions and sangeet nights happening around you — with real photos, honest access labels and real upvotes.

Bhandara.com V1 is a complete full-stack web application:

- **`backend/`** — REST API built with Node.js, Express, TypeScript, MongoDB (Mongoose), Cloudinary and Web Push (VAPID via `web-push`).
- **`frontend/`** — Single-page web app built with React, Vite, TypeScript, Tailwind CSS v4, TanStack Query, React Hook Form + Zod, Leaflet/OpenStreetMap and a small Web Push service worker (`public/sw.js`).

On top of the core V1 app, the repository also includes three implemented increments: **contributor karma + leaderboard**, **camera-only primary photo evidence**, and **nearby Web Push alerts** (opt-in, 10 km, standard VAPID — see sections [19](#19-leaderboard--karma), [20](#20-camera-only-primary-evidence) and [21](#21-nearby-alerts-web-push)).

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
19. [Leaderboard & Karma](#19-leaderboard--karma)
20. [Camera-Only Primary Evidence](#20-camera-only-primary-evidence)
21. [Nearby Alerts (Web Push)](#21-nearby-alerts-web-push)

---

## 1. Overview

Bhandara.com answers one question: **"Where is there a good celebration to eat at / attend near me right now?"**

- **Guests** can open Explore without an account, share their location (or pick a place manually), choose a radius from 1 km to 40 km, and browse real upcoming celebrations in list or map view. Each card shows what it is (Bhandara, Wedding, Reception, Sangeet, Other), where, when, how far, how to attend, the dishes/family details, a real photo, an upvote count, the organiser's karma badge and — only when the organiser uploaded one — the invitation card. Anyone can open the public **Leaderboard** to see contributors ranked by karma.
- **Logged-in members** can upvote a celebration once (and remove their upvote), report misleading updates, and **Add an update**: pick a category, fill a short dynamic form, pin the venue on a map, take a live camera photo as the primary evidence (camera-only — no file upload for primary photos), optionally attach the invitation card after confirming permission, and publish. They can edit or remove their own updates later from **My updates**.
- **Nearby alerts**: signed-in members can optionally save one private alert area and turn on browser notifications (Web Push, standard VAPID) to hear about **new** celebrations published within **10 km** of that area. Every step is opt-in and alerts can be updated or turned off at any time.

Explore deliberately keeps the scope honest and small: real data only, no fake upvotes, no fake listings, no private information in public responses. Explore coordinates are never stored on the server; the only location persisted is the private alert area an opted-in member explicitly saves for nearby alerts (and it can be removed at any time).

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
- **Photo evidence (camera-only for primary photos)**:
  - **Live in-browser camera** via `getUserMedia` (rear/environment-facing camera preferred): live preview, **Capture photo**, preview, **Retake** or **Use this photo**, **Flip camera**, and clear permission/unsupported/no-camera error states. Tracks are always stopped when the dialog closes, unmounts, or after capture. Camera permission is requested only after an explicit click — never on page load.
  - There is **no file picker or upload control** for the primary evidence photo on new updates. The API rejects any primary photo sent without `evidenceSource=CAMERA` (`400 EVIDENCE_CAMERA_REQUIRED`).
  - Camera captures record the **capture time separately** from the upload time; the server stores its own receipt time as `uploadedAt` and treats the device-reported `capturedAt` as untrusted metadata (never proof of when or where the photo was taken).
  - **Legacy uploaded photos** (saved before the camera-only rule) stay visible on existing updates and are untouched when other fields are edited. They can only be replaced by a new camera capture or removed.
  - Invitation cards are separate from primary evidence and are still uploaded as JPG / PNG / PDF files after confirming permission.
- **Invitation card** (optional): JPG / PNG / PDF up to 8 MB, with a preview and a mandatory *"I have permission to share this invitation card."* confirmation.
- **Success confirmation** with a link to the new update and to My updates.
- **Duplicate prevention**: the API rejects the same user submitting the same event name, venue, category and date/time twice, and the form shows a link to the existing update.
- **Retry-safe**: nothing is cleared on failure. If the network drops or the server rejects the request, every field, the camera photo, the invitation card and the capture time stay in the form so the visitor can simply press **Publish update** again.
- **Edit** any of your updates (change fields, retake/replace/remove the photo, replace/remove the invitation card) and **Remove** them (soft delete — hidden from the community and from Explore, but still listed in My updates as "Removed / Hidden from the community").

### 2.3 Accounts, Upvotes & Reports

- Register with name, email, password and confirm password; log in, log out, and stay logged in across reloads.
- Profile details (name, email, join date) are shown on My updates; the password hash is never returned by any API.
- **Real upvotes only**: auth-only, one per user per event (enforced by a unique database index), removable, and concurrency-safe. Counts shown anywhere come from the API — the UI never invents numbers.
- **Karma (1 point per valid upvote received)**: every upvote on one of your events from someone else is worth 1 karma point. Karma is derived from real upvote rows on read — never stored as a counter — so self-upvotes, duplicate upvotes and concurrent retries can never inflate it, and removing an upvote or removing an event reverses the points. Ended (expired) events keep the points they earned; removed events drop out.
- **Rank badges**: `Bachelor` 0–9, `Bachelor` 10–49 (two distinct tiers with the same label), `Sadhu` 50–149, `Devta` 150–499, `Bhoj Raj` 500+. Thresholds live in one server config and come back in API responses; badges appear on event cards, the leaderboard and the account karma card.
- **Leaderboard** (`/leaderboard`): public, server-paginated ranking by karma, then updates contributed, then earlier account (deterministic ties). Shows rank, name, safe profile image or initials, karma, updates count and badge — never email or private data. Works logged in and logged out; logged-in members also see their own rank summary.
- **Reporting**: logged-in users can report an active event (fake/scam, misleading access, wrong location, already over/cancelled, safety concern, something else) with optional details. One report per person per event; duplicates are rejected politely.

### 2.4 Trust & safety details

- Access labels are shown prominently everywhere, and the details page repeats the community rule for each access type ("Invitation only" means do not attend without a personal invitation; "Organizer approval needed" means ask first).
- Invitation cards are only downloadable when the organiser uploaded one; having the card does not change the access rules.
- Removed events disappear from Explore and from public details (404) and cannot be upvoted or reported.

### 2.5 Nearby alerts (opt-in Web Push, within 10 km)

- **What it does**: signed-in members can opt in to a browser notification whenever a **new** celebration is published within **10 km** of their saved alert area. The message is: title *"Bhandara nearby"*, body *"You have a Bhandara nearby! Discover what's happening around you on Bhandara.com."* Tapping it opens that event's details page (`/events/:id`).
- **Post-signup onboarding**: after creating an account, a one-time dialog explains *"Discover celebrations happening near you! Allow location access so Bhandara.com can notify you when a new event is posted within 10 km."* It offers **Not now** (remembered on this browser so it is not shown again) and a two-step setup.
- **Explicit actions only**: no silent location collection. Device geolocation is read once only when the user clicks **Use my location**; browser notification permission is requested only after clicking **Allow notifications** / **Turn on nearby alerts**. A denied permission is never re-prompted. Registration and login work without any location or notification permission.
- **Alert area**: one point per account, chosen from a one-off device reading or manually with the existing map picker. Coordinates are rounded server-side to 4 decimal places (≈ 11 m), stored privately and never shown publicly. No `watchPosition`, no continuous tracking, no location history.
- **Management page** (`/nearby-alerts`, login required; linked from the account menu, mobile menu and footer): shows whether alerts are on/off/unavailable/blocked/unsupported, lets the user save or update the alert area, turn alerts on for this browser, turn alerts off (deletes every stored device subscription for the account), or remove the alert area (also turns alerts off and deletes subscriptions). Multiple devices per account are supported, and logging out unregisters the current browser.
- **Standard Web Push (VAPID), not FCM**: no Firebase account or SDK is required. The backend uses the `web-push` library and three optional VAPID environment variables (see [section 21](#21-nearby-alerts-web-push)); without them the app keeps working and the API reports alerts as unavailable.
- **Delivery rules**: only on newly published, discoverable (`PUBLIC` / `ORGANIZER_APPROVED`), future events with valid coordinates; never on edits, removal, rejection or invalid events; never to the event creator; at most one alert per event per user (enforced by a unique delivery row) and delivered to all of that user's registered devices.
- **Cleanup**: an endpoint answered with 404/410 is deleted immediately; transient failures are counted and the subscription is removed after 10 consecutive failures (success resets the counter).

---

## 3. Architecture

```text
┌──────────────────────────────────────────────────────────────────────┐
│  Browser (React SPA — Vite dev server :5173 / static build)          │
│  • React Router pages, TanStack Query cache, React Hook Form + Zod   │
│  • Leaflet + OpenStreetMap tiles loaded directly by the browser      │
│  • fetch(..., { credentials: 'include' })                            │
│    + header  X-Requested-With: bhandara-web  on every request        │
│  • Service worker public/sw.js (scope /): push display, click,       │
│    subscription refresh — no page caching, no cookie access          │
└───────────────────────────────┬──────────────────────────────────────┘
                                │  JSON / multipart over HTTP(S)
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│  Express REST API (:5000)  —  /api/*                                 │
│  1. helmet, CORS allowlist (credentials: true)                       │
│  2. express.json (1 MB), cookie-parser                               │
│  3. /uploads static (development fallback storage only)              │
│  4. /api: general rate limit → CSRF header guard → routes            │
│     ├─ /api/auth           register, login, logout, me               │
│     ├─ /api/events         nearby, my-events, CRUD (multipart),      │
│     │                      upvotes, reports                          │
│     ├─ /api/leaderboard    public ranking, my karma                  │
│     ├─ /api/notifications  config, private preferences, device subs  │
│     └─ /api/health                                                   │
│  5. centralised 404 + error handler → consistent JSON envelope       │
│                                                                      │
│  Services: auth, events, upvotes, reports, karma/leaderboard,        │
│            nearby-alert dispatch + Web Push (VAPID), expiry sweep    │
│            (5 min), storage driver (Cloudinary in production /       │
│            local disk in development when credentials are absent)    │
└───────────────┬──────────────────────────────────┬───────────────────┘
                │ Mongoose                         │ HTTPS
                ▼                                  ▼
┌───────────────────────────────┐      ┌───────────────────────────────┐
│  MongoDB (Atlas or local)     │      │  Cloudinary (production)      │
│  users · events ·             │      │  bhandara/events/evidence     │
│  event_upvotes · event_reports│      │  bhandara/events/invitations  │
│  push_subscriptions ·         │      └───────────────────────────────┘
│  push_deliveries              │
│  (2dsphere on events.location │      ┌───────────────────────────────┐
│   and users.notificationLoc.) │─────▶│ Browser push service (HTTPS, │
└───────────────────────────────┘      │ per-browser endpoint; standard│
                                       │ Web Push + VAPID, no FCM SDK) │
                                       └───────────────────────────────┘
```

**Key ideas**

- **Stateless auth**: the JWT travels in an HTTP-only cookie, so the API keeps no session store.
- **URL as state** on Explore: coordinates, radius, filters, page and view mode are query parameters — no server-side location history.
- **Storage is pluggable**: one small `StorageDriver` interface with a Cloudinary driver (production) and a local-disk driver (development/test fallback). MongoDB stores only URLs and metadata, never file bytes.
- **Soft removal, automatic expiry**: removing an event sets `status: REMOVED`; events whose date/time has passed are treated as `EXPIRED` immediately by queries, and a lightweight in-process sweep updates the stored status every 5 minutes.
- **One error shape everywhere**: every failure returns `{ success: false, error: { code, message, details? } }`, and every success returns `{ success: true, data, meta? }`.
- **Karma is derived, not stored**: `karma.service.ts` counts valid upvote rows on non-removed events (excluding self-upvotes) on read; thresholds/badges live in `backend/src/config/karma.ts`.
- **Primary evidence is camera-only**: the API refuses primary photo uploads unless `evidenceSource=CAMERA` with a recent capture timestamp; existing legacy `UPLOAD` photos remain readable until replaced or removed.
- **Nearby alerts use standard Web Push with VAPID**: newly published events trigger a server-side best-effort dispatch to opted-in users within 10 km via their saved push subscriptions; a root service worker displays the notification and opens `/events/:id` on click. No Firebase/FCM SDK is involved.

---

## 4. Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, Vite 7, TypeScript 5.9, Tailwind CSS v4 (`@tailwindcss/vite`), shadcn-style components built on Radix UI primitives (Dialog, Dropdown Menu, Select, Label, Slot), Lucide icons, React Router 7, TanStack Query 5, React Hook Form 7 + Zod 4 (`@hookform/resolvers`), Leaflet 1.9 + OpenStreetMap, Sonner toasts, Service Worker + Web Push API (`public/sw.js`) |
| **Backend** | Node.js ≥ 20.19, Express 5, TypeScript 5.9 (ESM), Mongoose 8, MongoDB (Atlas or local), `jsonwebtoken`, `bcryptjs`, `multer` (memory storage), `cloudinary`, `web-push` (VAPID), `zod` 4, `sanitize-html`, `helmet`, `cors`, `cookie-parser`, `express-rate-limit`, `dotenv` |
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
│   │   │   ├── env.ts            # Zod-validated environment config (production rules, optional VAPID)
│   │   │   ├── db.ts             # Mongoose connection helpers (+ model index init)
│   │   │   ├── karma.ts          # central karma rank tiers / badge helpers
│   │   │   └── notifications.ts  # 10 km radius, TTL, failure limit, push payload builder
│   │   ├── models/
│   │   │   ├── User.ts           # users collection (+ private pushEnabled / notificationLocation)
│   │   │   ├── Event.ts          # events collection + embedded sub-schemas + indexes
│   │   │   ├── EventUpvote.ts    # event_upvotes collection (unique userId+eventId)
│   │   │   ├── EventReport.ts    # event_reports collection (unique eventId+reportedBy)
│   │   │   ├── PushSubscription.ts # push_subscriptions collection (unique endpoint)
│   │   │   └── PushDelivery.ts   # push_deliveries collection (unique eventId+userId)
│   │   ├── validators/           # Zod schemas: auth, events, leaderboard, notifications, common
│   │   ├── middleware/           # auth, upload (multer), validate, rateLimit, error
│   │   ├── routes/               # /api, auth, events (+ upvotes & reports), leaderboard, notifications
│   │   ├── controllers/          # thin request/response handlers
│   │   ├── services/
│   │   │   ├── auth.service.ts
│   │   │   ├── event.service.ts  # nearby aggregation, CRUD, dedupe, expiry, camera-only uploads, alert trigger
│   │   │   ├── upvote.service.ts
│   │   │   ├── report.service.ts
│   │   │   ├── karma.service.ts  # read-derived karma, leaderboard aggregation, my-karma summary
│   │   │   ├── notification.service.ts # preferences, alert location, subscriptions, 10 km dispatch
│   │   │   ├── push/channel.ts   # VAPID detection + web-push send wrapper (never throws)
│   │   │   ├── expiry.service.ts
│   │   │   └── storage/          # StorageDriver interface, cloudinary.driver.ts, local.driver.ts
│   │   ├── serializers/          # event + user public shapes (organizer karma/badge; never leaks private fields)
│   │   ├── utils/                # AppError, cookies, jwt, fileType (magic bytes), sanitize, mongo
│   │   ├── types/                # express request augmentation, auth types
│   │   └── scripts/seed.ts       # optional dev seed (refuses production)
│   └── tests/                    # Vitest + Supertest suites (9 files, 100 tests)
│       ├── setup.ts              # test env + mongodb-memory-server download cache
│       ├── helpers.ts
│       └── auth / events / nearby / upvotes / reports / karma / notifications /
│           rateLimit / storage tests
│
└── frontend/
    ├── package.json              # scripts: dev, build, preview, typecheck, lint, test
    ├── .env.example              # VITE_API_URL
    ├── vite.config.ts / tsconfig.json / eslint.config.js / index.html
    ├── public/
    │   ├── favicon.svg
    │   └── sw.js                 # Web Push service worker (push display, click navigation, subscription refresh)
    └── src/
        ├── main.tsx / App.tsx    # providers + routes (incl. /leaderboard, protected /nearby-alerts)
        ├── index.css             # Tailwind v4 @theme tokens, patterns, Leaflet overrides
        ├── types/api.ts          # shared API types (incl. karma + notification types)
        ├── lib/                  # api client, constants, utils, queryClient, navigation, evidence,
        │                         # eventCache, karma (badge/tier helpers), notifications (push/geolocation helpers)
        ├── hooks/                # useGeolocation, useMyKarma, useNotifications, auth-context
        ├── context/AuthProvider.tsx # session, register/logout push onboarding + device cleanup
        ├── components/
        │   ├── ui/               # button, input, dialog, dropdown-menu, select, badge, card, …
        │   ├── layout/           # Header, Footer, Layout (+ NotificationSync / onboarding mount), Logo
        │   ├── auth/             # AuthForm, AuthDialog, AuthPageShell, ProtectedRoute
        │   ├── events/           # EventForm, EventCard, CameraCapture, PhotoEvidenceField,
        │   │                     # InvitationCardField, UpvoteButton, ReportEventDialog,
        │   │                     # DeleteEventDialog, EventBadges, InvitationDownloadButton
        │   ├── karma/            # KarmaBadge, KarmaSummaryCard
        │   ├── notifications/    # AlertLocationActions, NearbyAlertsOnboarding, NotificationSync
        │   └── map/              # EventMap, LocationPicker, leafletIcons
        ├── pages/                # LandingPage, ExplorePage, EventDetailsPage, AddEventPage,
        │                         # EditEventPage, MyEventsPage, LeaderboardPage, NearbyAlertsPage,
        │                         # LoginPage, RegisterPage, NotFoundPage
        └── test/                 # setup, fixtures, render helpers, notification API test helper
```

---

## 6. Database Schema

MongoDB database name: whatever you put in `MONGODB_URI` (for example `bhandara`). Six collections are used: `users`, `events`, `event_upvotes`, `event_reports`, `push_subscriptions` and `push_deliveries`.

### 6.1 `users`

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | Primary key |
| `name` | String | 2–60 chars, trimmed |
| `email` | String | Lowercased, trimmed, unique index, max 254 |
| `passwordHash` | String | bcrypt hash; `select: false`; removed by `toJSON`; never serialized |
| `profileImage` | String or null | Optional public profile image URL (`https`, or a local `/uploads/...` path in development). Sanitised by `safeProfileImage()` on output; anything else becomes `null` |
| `pushEnabled` | Boolean | Private nearby-alerts opt-in, default `false` (existing accounts are treated as opted out). Stripped from serialised users; never in any public response |
| `notificationLocation` | Embedded GeoJSON Point, or absent | Private alert area `{ type: 'Point', coordinates: [lng, lat], source: 'DEVICE' \| 'MANUAL', label, updatedAt }`. Absent until the user saves one (no default) and rounded server-side to 4 decimal places (≈ 11 m). Stripped from serialised users; returned only to the signed-in owner via `/api/notifications/preferences` |
| `createdAt` | Date | Immutable |

**Indexes:** `{ email: 1 }` unique; `{ notificationLocation: '2dsphere' }` **sparse** (geospatial lookup of opted-in users within 10 km of a newly published event; sparse so users without an alert area are not indexed as null points).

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

### 6.5 `push_subscriptions`

One row per browser/device push subscription (per push endpoint). Endpoints and keys are treated as secrets server-side — never returned by any API response and never written to logs.

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | Primary key |
| `userId` | ObjectId → `users` | Owner of the subscription |
| `endpoint` | String | Push service HTTPS endpoint, max 2048 chars, **unique** |
| `keys.p256dh` / `keys.auth` | String | Browser-generated subscription keys (max 200 / 100 chars) |
| `failureCount` | Number | Consecutive transient send failures (default 0, reset on success) |
| `lastFailureAt` / `lastSuccessAt` | Date or null | Last send outcome timestamps |
| `createdAt` / `updatedAt` | Date | Mongoose timestamps |

**Indexes:** `{ endpoint: 1 }` **unique** — one row per browser/device; upserting an existing endpoint refreshes its keys, resets failure counters and reassigns the device to the currently signed-in account if a different user registers the same browser. `{ userId: 1 }` — fetch all devices for a user and delete them on opt-out/logout cleanup.

### 6.6 `push_deliveries`

One row per `(event, user)` alert decision. The unique index makes duplicate/concurrent dispatch attempts safe: the first attempt claims the slot atomically and any later attempt for the same event and user is skipped.

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | Primary key |
| `eventId` | ObjectId → `events` | Newly published event |
| `userId` | ObjectId → `users` | Opted-in nearby user who was eligible |
| `status` | String enum | `PENDING`, `SENT`, `FAILED`, `SKIPPED` |
| `deviceCount` | Number | Number of device subscriptions considered |
| `sentCount` / `failedCount` / `expiredCount` | Number | Per-device outcome counts |
| `errorCode` | String or null | Safe machine-readable code (e.g. `HTTP_410`, `NETWORK_ERROR`, `NO_SUBSCRIPTIONS`) — never raw error text |
| `createdAt` / `updatedAt` | Date | Mongoose timestamps |

**Indexes:** `{ eventId: 1, userId: 1 }` **unique** (dedupe), plus `{ eventId: 1 }`.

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
| 400 | `EVIDENCE_CAMERA_REQUIRED` | Primary evidence photo sent without `evidenceSource=CAMERA` (device uploads are not accepted for primary photos) |
| 400 | `CAPTURE_TIMESTAMP_REQUIRED`, `INVALID_CAPTURE_TIMESTAMP` | Camera photo without a valid capture time |
| 400 | `LOCATION_REQUIRED` | Trying to turn on nearby alerts without a saved (or supplied) alert location |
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
| 503 | `PUSH_NOT_CONFIGURED` | Trying to turn on nearby alerts while VAPID keys are missing/invalid on the server |

### 7.2 Health

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | `{ status: "ok", service: "bhandara-api", timestamp }` |

### 7.3 Auth endpoints

| Method | Path | Auth | Body | Success | Notes |
| --- | --- | --- | --- | --- | --- |
| `POST` | `/auth/register` | Public (rate-limited) | `{ name, email, password, confirmPassword }` | `201 { user }` + sets cookie | Password 8–128 chars with lowercase, uppercase and a number; `confirmPassword` must match; `409 EMAIL_IN_USE` |
| `POST` | `/auth/login` | Public (rate-limited) | `{ email, password }` | `200 { user }` + sets cookie | `401 INVALID_CREDENTIALS` with a generic message |
| `POST` | `/auth/logout` | Public | — | `200 { message }` | Clears the cookie |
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
| `evidenceSource` | Required with `evidencePhoto` | Required with `evidencePhoto` | Must be `CAMERA` whenever an evidence photo is sent; `UPLOAD` (or omitted) is rejected with `400 EVIDENCE_CAMERA_REQUIRED`. Existing legacy `UPLOAD` photos remain on the event when no new photo is sent |
| `evidenceCapturedAt` | Required with a camera photo | Same | ISO time recorded when the shutter was pressed; must be within the last 15 minutes (and not more than 2 minutes in the future). Treated as untrusted device metadata; the server records its own receipt time as `uploadedAt` |
| `invitationAuthorized` | Required (`true`) when uploading an invitation card | Same | Confirms the uploader has permission to share it |
| `removeEvidencePhoto` | — | Optional | `true` removes the current evidence photo (including a legacy upload) |
| `removeInvitationCard` | — | Optional | `true` removes the current invitation card |
| `evidencePhoto` (file) | Optional | Optional | Camera-only primary photo: JPG/PNG/WebP, max 5 MB (default); accepted only with `evidenceSource=CAMERA` |
| `invitationCard` (file) | Optional | Optional | JPG/PNG/PDF, max 8 MB (default) |

> Only `evidencePhoto` and `invitationCard` are accepted as files; any other file field is rejected (`UPLOAD_ERROR`). Invitation cards are still ordinary file uploads; only the primary evidence photo is camera-only.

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
  "organizer": {
    "name": "Asha Verma",
    "karma": 12,
    "badge": { "key": "BACHELOR_II", "label": "Bachelor", "minKarma": 10 }
  },
  "distanceKm": 0.63,
  "createdAt": "2026-12-23T01:05:14.000Z"
}
```

Never present in public event payloads: organiser email, `createdBy` id, `passwordHash`, storage `publicId`s, `provider`, `__v`, or any nearby-alert preference/location. `organizer.karma` is computed from valid upvotes (see [section 19](#19-leaderboard--karma)) and `organizer.badge` from the central tier table. When an invitation card exists, `invitationCard` is `{ fileUrl, downloadUrl, fileType, fileName, uploadedAt }`.

### 7.5 Leaderboard endpoints

| Method | Path | Auth | Query | Success |
| --- | --- | --- | --- | --- |
| `GET` | `/leaderboard` | Public (`optionalAuth`) | `page` (default 1, max 100000), `limit` (default 10, 1–50) | `200 { data: LeaderboardEntry[], meta: { page, limit, total, totalPages } }` |
| `GET` | `/leaderboard/me` | Required | — | `200 { karma, updatesCount, rank, totalRanked, badge, nextBadge }` with `Cache-Control: no-store` |

`LeaderboardEntry`: `{ rank, id, name, profileImage, karma, updatesCount, badge: { key, label, minKarma }, isViewer }`. Only users with at least 1 valid karma appear. Ordering is karma desc, then updates count desc, then earlier account creation, then id — deterministic across pages and requests. `rank` is the global rank (`skip + index + 1`). `profileImage` is a safe `https` URL or a local `/uploads` path (otherwise `null`). Never includes email, password hash or notification data. `GET /leaderboard/me` returns `rank: null` for unranked users and `nextBadge: null` at the top tier.

**Karma rules**: +1 per valid upvote received on a non-removed event, where the voter is not the event creator. Derived from `event_upvotes` on every read — no stored counter. Removing an upvote, or removing the event, reverses the points. Tiers: `BACHELOR_I` 0–9 "Bachelor", `BACHELOR_II` 10–49 "Bachelor", `SADHU` 50–149 "Sadhu", `DEVTA` 150–499 "Devta", `BHOJ_RAJ` 500+ "Bhoj Raj".

### 7.6 Notification endpoints

| Method | Path | Auth | Body | Success | Notes |
| --- | --- | --- | --- | --- | --- |
| `GET` | `/notifications/config` | Public | — | `200 { enabled, publicKey, radiusKm }` | `Cache-Control: no-store`; `enabled: false` and `publicKey: null` when VAPID is not configured; `radiusKm` is always `10` |
| `GET` | `/notifications/preferences` | Required | — | `200 { pushEnabled, pushConfigured, radiusKm, location }` | Owner-only; `location` is `{ lat, lng, label, source, updatedAt }` or `null`; `no-store` |
| `PUT` | `/notifications/preferences` | Required | `{ pushEnabled?, location? }` (at least one) | `200 { pushEnabled, pushConfigured, radiusKm, location }` | See rules below; `no-store` |
| `POST` | `/notifications/subscriptions` | Required | `{ endpoint, keys: { p256dh, auth } }` | `200 { subscribed: true }` | Registers/refreshes this browser's subscription for the signed-in user; never echoes the endpoint or keys |
| `DELETE` | `/notifications/subscriptions` | Required | `{ endpoint }` | `200 { subscribed: false }` | Deletes only the caller's own subscription; idempotent |

**`PUT /notifications/preferences` rules**

- `location: { lat, lng, source: 'DEVICE' | 'MANUAL', label? }` stores (or replaces) the single private alert area. Coordinates are rounded to 4 decimal places (≈ 11 m). `label` defaults to `"My current location"` (DEVICE) or `"Selected map location"` (MANUAL) and is capped at 160 chars.
- `location: null` removes the alert area, sets `pushEnabled: false` and deletes **all** push subscriptions for the user.
- `pushEnabled: true` requires VAPID to be configured (`503 PUSH_NOT_CONFIGURED` otherwise) and an alert location to exist already or be supplied in the same request (`400 LOCATION_REQUIRED` otherwise).
- `pushEnabled: false` opts out and deletes all stored device subscriptions for the user.
- Unknown fields are rejected (`VALIDATION_ERROR`).

**`POST /notifications/subscriptions` validation**: `endpoint` must be a valid `https://` URL up to 2048 chars; `p256dh` and `auth` must match `[A-Za-z0-9_\-+/=]+` (20–200 and 8–100 chars). Registering an existing endpoint upserts it (one row per browser/device) and assigns it to the currently signed-in account.

**No client-triggerable sends**: there is no endpoint that lets a browser send or trigger a notification. Dispatch happens only inside the server-side event-creation path when a new event is successfully published (see [section 21](#21-nearby-alerts-web-push)). All notification endpoints require the session cookie; writes also require the CSRF header (`X-Requested-With: bhandara-web`), and the router is covered by the general API rate limit.

### 7.7 Upvote endpoints

| Method | Path | Auth | Success | Errors |
| --- | --- | --- | --- | --- |
| `POST` | `/events/:id/upvote` | Required | `201 { upvoted: true, upvoteCount }` | `409 ALREADY_UPVOTED`, `409 EVENT_NOT_ACTIVE`, `404 EVENT_NOT_FOUND` |
| `DELETE` | `/events/:id/upvote` | Required | `200 { upvoted: false, upvoteCount }` | `404 UPVOTE_NOT_FOUND`, `409 EVENT_NOT_ACTIVE`, `404 EVENT_NOT_FOUND` |
| `GET` | `/events/:id/upvotes` | Optional | `200 { upvoted, upvoteCount }` | `404 EVENT_NOT_FOUND` |

Only `ACTIVE`, future events can be upvoted or un-upvoted. The unique index on `{ userId, eventId }` guarantees one upvote per person even if two requests arrive at the same moment. Karma for the event's organiser is derived from these same upvote rows on read (see [section 7.5](#75-leaderboard-endpoints)).

### 7.8 Report endpoint

| Method | Path | Auth | Body | Success | Errors |
| --- | --- | --- | --- | --- | --- |
| `POST` | `/events/:id/report` | Required (rate-limited: 10 per 15 min per IP by default) | `{ reason, details? }` | `201 { id, eventId, reason, status: "OPEN", createdAt }` | `409 ALREADY_REPORTED`, `409 EVENT_NOT_ACTIVE`, `404 EVENT_NOT_FOUND` |

`reason` must be one of `FAKE_OR_SCAM`, `MISLEADING_ACCESS`, `WRONG_LOCATION`, `ALREADY_OVER_OR_CANCELLED`, `SAFETY_CONCERN`, `OTHER`. `details` is optional, up to 500 characters. Reports are private: they are never returned by any public endpoint.

### 7.9 Quick PowerShell examples

```powershell
# Public nearby search
Invoke-RestMethod -Uri 'http://localhost:5000/api/events/nearby?lat=26.8467&lng=80.9462&radiusKm=5'

# Public leaderboard + nearby-alert availability
Invoke-RestMethod -Uri 'http://localhost:5000/api/leaderboard?page=1&limit=10'
Invoke-RestMethod -Uri 'http://localhost:5000/api/notifications/config'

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
5. **Logout** — while the session cookie is still valid, the frontend asks the API to delete this browser's push subscription and unsubscribes the browser locally (so alerts for the previous account stop on that device); it then clears the session cookie and clears the entire React Query cache (including notification caches) so no personal data lingers in memory.
6. **`/api/auth/me`** — used by the frontend on startup to restore the session.

**Frontend session handling**

- `AuthProvider` loads `/auth/me` once; while loading, protected routes show "Checking your login…". Registering or logging in clears cached notification data.
- `ProtectedRoute` wraps `/add`, `/events/:id/edit`, `/my-events` and `/nearby-alerts`. Logged-out visitors are redirected to `/login?next=<encoded path>` and returned there after login. `safeNextPath()` only allows same-site relative paths, preventing open redirects. `/leaderboard` is public.
- After a successful registration, `AuthProvider` sets a one-session flag so the layout can show the one-time nearby-alerts onboarding dialog. It never blocks registration or login, never requests location or notification permission on its own, and can be dismissed with **Not now** (remembered in localStorage on that browser).
- While signed in with alerts opted in and browser permission already granted, `NotificationSync` silently re-registers the current browser's push subscription on app load (no permission prompt) so rotated subscriptions stay in sync.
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
- **No Explore location history**: Explore coordinates are never sent to or stored by our backend. Only the venue coordinates of an event you choose to publish are stored. Separately, a signed-in member who opts in to nearby alerts can save one private alert area (see [section 21](#21-nearby-alerts-web-push)); it is unrelated to Explore and can be removed at any time.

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
- **Camera-only primary evidence**: if an `evidencePhoto` file is sent on create or update, `evidenceSource` must be `CAMERA` — any other value is rejected with `400 EVIDENCE_CAMERA_REQUIRED` before anything is stored. When the source is `CAMERA`, `evidenceCapturedAt` is required (`CAPTURE_TIMESTAMP_REQUIRED`) and must be no more than 15 minutes old and not more than 2 minutes in the future (`INVALID_CAPTURE_TIMESTAMP`). Stored photos get `source: 'CAMERA'`, the device-reported timestamp as `capturedAt` (untrusted metadata), and the server's receipt time as `uploadedAt`. Legacy `UPLOAD` photos already stored on existing events stay readable; they are untouched when other fields are edited and can only be removed or replaced by a camera photo. Invitation cards are unaffected and still upload as files (JPG/PNG/PDF).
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

**Optional — nearby Web Push alerts.** Alerts stay disabled (the API reports `enabled: false`) when VAPID variables are absent, and the rest of the app works normally. To enable them, generate a key pair once and add all three values to `backend/.env`:

```powershell
npx web-push generate-vapid-keys
```

```env
VAPID_PUBLIC_KEY=<publicKey from the command output>
VAPID_PRIVATE_KEY=<privateKey from the command output — keep secret>
VAPID_SUBJECT=mailto:you@example.com
```

`VAPID_SUBJECT` must be a `mailto:` address or an `https://` URL; an invalid value also disables alerts. Restart the backend afterwards: the startup log prints `[push] Web Push configured (nearby alerts enabled)` or explains that Web Push is disabled. Do **not** commit real keys — `backend/.env` is git-ignored and only `backend/.env.example` (placeholders) is tracked. See [section 21](#21-nearby-alerts-web-push) for details.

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
2. Click **Join free** and create an account. Registration works without any location or notification permission. If VAPID is configured, a one-time **Nearby alerts** onboarding appears (choose **Not now** or set it up); you can reopen it from **Nearby alerts** in the account menu (`/nearby-alerts`).
3. Click **Add update** → choose a category → fill the form → pin the venue → **Take photo** with your camera (primary photos are camera-only; there is no upload option) → **Publish update**. Invitation cards are still optional uploads.
4. Upvote an event from another account and open <http://localhost:5173/leaderboard> to see karma and badges.
5. Optional — try nearby alerts: sign in, open `/nearby-alerts`, save an alert area (one-off device location or map pick), click **Turn on nearby alerts** and allow notifications in the browser. Publish a new public event from a different account whose venue is within 10 km of that alert area; the first account should receive the notification (tapping it opens the event).
   - Web Push requires a secure context: `http://localhost` counts as secure in desktop browsers, so it works locally. Real phones need **HTTPS** (use a tunnel/reverse proxy) — `http://<LAN-IP>` is not a secure context.
   - Chrome/Edge/Firefox on desktop and Chrome on Android are supported; on iPhone/iPad Safari, Web Push requires iOS 16.4+ and adding the site to the Home Screen first. In-app browsers (Instagram, Facebook, etc.) generally do not support Web Push.
6. Optionally seed sample data around Lucknow (see [section 16](#16-seed-script-development-only)) and log in as the demo user.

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
| `VAPID_PUBLIC_KEY` | No | — | Web Push public key (URL-safe Base64, from `npx web-push generate-vapid-keys`). Nearby alerts are enabled only when all three VAPID variables are valid; the public key is served to the browser via `GET /api/notifications/config` |
| `VAPID_PRIVATE_KEY` | No | — | Web Push private key from the same command. **Secret** — backend only, never put it in `VITE_*` or the frontend |
| `VAPID_SUBJECT` | No | — | Contact URI sent to push services with each VAPID token: `mailto:you@example.com` or `https://…`; anything else disables nearby alerts |

### 12.2 Frontend (`frontend/.env` or `frontend/.env.local`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_URL` | No | `http://localhost:5000/api` | Base URL of the backend API, including `/api` and without a trailing slash. A relative value such as `/api` is supported for same-origin proxies (e.g. the Vercel rewrite in `frontend/vercel.json`). This value is embedded in the browser bundle at build time - **never put secrets in `VITE_*` variables** |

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
7. Start the backend. Mongoose creates the collections and indexes on first use, including the **`2dsphere` index on `events.location`**, the sparse **`2dsphere` index on `users.notificationLocation`**, and the unique indexes on `event_upvotes`, `event_reports`, `push_subscriptions.endpoint` and `push_deliveries` (`{ eventId, userId }`). You can verify them in Atlas under **Database → Browse Collections → Indexes**. If your user lacks permission to create indexes, create them manually: `{ "location": "2dsphere" }` and `{ "status": 1, "eventDateTime": 1, "accessType": 1 }` on `events`; `{ "notificationLocation": "2dsphere" }` (sparse) on `users`; plus the indexes listed in [section 6](#6-database-schema).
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

### 14.2 Backend test suites — 9 files, 100 tests

| File | What it verifies |
| --- | --- |
| `tests/auth.test.ts` | Register (201, cookie set, duplicate email 409, validation 400), login (wrong password 401, generic message), logout clears cookie, `/me` with and without cookie, `passwordHash` never returned, password strength rules |
| `tests/events.test.ts` | Create (validation, future date, sanitization, bhandara/wedding details, camera-only primary evidence — `EVIDENCE_CAMERA_REQUIRED` for missing/`UPLOAD` source while a camera photo is sent, capture timestamp rules, invitation authorization, duplicate event 409 with `existingEventId`, multipart uploads), public details (404 for removed), edit (partial updates, clearing fields/dishes, replacement requires `CAMERA`, legacy upload stays readable and untouched when editing other fields, owner-only 403), soft delete, My updates (all statuses, newest first) |
| `tests/nearby.test.ts` | `$geoNear` radius filtering and ordering, default exclusion of `INVITATION_ONLY` / `UNKNOWN`, `includeRestricted=true`, category filter, pagination meta (including `totalPages: 0`), expired/removed events excluded, no private fields or emails in the response, `hasUpvoted`/`isOwner` for viewers, organizer `{ name, karma, badge }` shape |
| `tests/upvotes.test.ts` | Auth required, add (201), duplicate (409 `ALREADY_UPVOTED`), remove (200) and missing remove (404), counts, state endpoint, concurrency safety via the unique index, expired/removed events rejected |
| `tests/reports.test.ts` | Auth required, valid reasons, optional details validation, duplicate report 409, inactive events 409, unknown/removed events 404, reports never exposed publicly |
| `tests/karma.test.ts` | Central rank table (0–9 "Bachelor", 10–49 "Bachelor", 50–149 "Sadhu", 150–499 "Devta", 500+ "Bhoj Raj"), safe profile image URLs, 1 karma point per valid upvote on leaderboard/account summary/event cards, no self-upvote karma, no duplicate or concurrent double points, reversal on unvote and on removed events, deterministic tie-breakers + server-side pagination, badge progression, no emails/password/location leaked, pagination validation |
| `tests/notifications.test.ts` | 30 tests: VAPID config detection (`enabled` / `publicKey`) and invalid subjects, CORS `PUT` preflight, auth + CSRF on preferences/subscriptions, safe defaults for new and pre-existing accounts, opt-in requires location and configured push (`LOCATION_REQUIRED`, `PUSH_NOT_CONFIGURED`), private location save/update/delete, payload validation, private fields never exposed anywhere, subscription upsert (one row per device, never echoed, malformed rejected), owner-scoped idempotent delete, opt-out deletes all subscriptions, 10 km delivery (inside, just inside, outside), creator excluded, discoverable future ACTIVE events only, no alerts on edit, sequential + concurrent dedupe, multi-device fan-out with one delivery row, 404/410 cleanup + partial failures, transient failure counting/removal/reset, `SKIPPED` when no devices, opt-out respected, no-op when push is unconfigured, no client-accessible route to trigger notifications |
| `tests/storage.test.ts` | Magic-byte detection (JPEG/PNG/WebP/PDF and disguised files), MIME mismatch, size limits, Cloudinary driver with an injected fake client (upload options, folder, `fl_attachment` download URL, destroy), local driver fallback (files on disk, served URL), storage selection rules |
| `tests/rateLimit.test.ts` | Auth, report and general limiters return `429 RATE_LIMITED` in the standard error envelope |

Web Push sends are mocked with `vi.mock('web-push')` in the notification tests; VAPID env fields are mutated per test and restored afterwards. No real push service is contacted by the test suite.

Backend tests use **`mongodb-memory-server`**: each test file gets its own temporary, real MongoDB instance — no Atlas or local MongoDB needed for tests, and your development data is never touched.

> **First-run note (`mongodb-memory-server`).** On the first test run, `mongodb-memory-server` downloads a MongoDB binary (about 880 MB) into its cache. `backend/tests/setup.ts` and `backend/package.json` configure the cache folder as `backend/node_modules/.cache/mongodb-memory-server` so it is reused on every run. If your network blocks the download:
> - re-run once the network is available, or
> - point `MONGOMS_DOWNLOAD_DIR` at a folder where the binary is already cached, or
> - set `MONGOMS_SYSTEM_BINARY` to the full path of an existing `mongod` executable so no download is attempted.

### 14.3 Frontend test suites — 18 files, 125 tests

| File | What it verifies |
| --- | --- |
| `src/lib/utils.test.ts` | Formatting helpers, distance/time formatting, `toLocalDateTimeInput` / `fromLocalDateTimeInput` round-trips, default event date |
| `src/lib/navigation.test.ts` | `safeNextPath` rejects external URLs, protocol-relative paths, backslashes, newlines, auth pages; accepts safe internal paths |
| `src/lib/karma.test.ts` | Progress between server-provided tiers, next-tier description incl. shared Bachelor label and top tier, style coverage for every tier key, profile-image URL resolution |
| `src/lib/evidence.test.ts` | Camera-only evidence helper creates picked evidence with a device-reported capture timestamp; invitation-card helpers still accept images and PDFs |
| `src/lib/notifications.test.ts` | Push support detection, service worker URL carries the API base, VAPID key decoding, no permission prompt unless explicitly requested, denied/dismissed handling, SW registration + subscribe + reuse, normalised failures, logout cleanup order (server DELETE before local unsubscribe) and resilience, `unsubscribeCurrentDevice`, one-off geolocation rounding + error messages + no `watchPosition`, onboarding flag/dismissal helpers |
| `src/lib/serviceWorker.test.ts` | Loads the real `public/sw.js` in a stubbed worker scope: install/activate, push display with payload + malformed-data fallback, click opens event URL / navigates and focuses an existing tab / rejects external or malformed URLs, `pushsubscriptionchange` re-registers the rotated subscription with the API + CSRF header (or resubscribes with the old key), failure swallowing |
| `src/components/karma/KarmaSummaryCard.test.tsx` | Signed-in karma summary (karma, rank, updates, progress), shared Bachelor tier copy, top-tier state, unranked zero-karma state, retry error state, signed-out renders nothing |
| `src/pages/LeaderboardPage.test.tsx` | Top-three podium + remaining rows + badges + signed-in standing, server-side pagination, error + retry, empty state and logged-out prompt, unranked standing, stepping back from an out-of-range page |
| `src/components/events/CameraCapture.test.tsx` | Environment-facing camera request, capture → preview → timestamp → file, retake, flip camera stops previous stream, cancel/unmount stop all tracks, blocked camera permission without upload fallback + retry, no-camera/busy errors, unsupported browser |
| `src/components/events/PhotoEvidenceField.test.tsx` | No upload control; permission only after explicit click; capture/preview with device-time wording/retake/remove; legacy upload shown with "Replace with camera"/Remove only; existing camera photo; pending-removal undo |
| `src/components/events/EventForm.test.tsx` | Publish sends `CAMERA` source + device capture time; server camera requirement error keeps form, location and photo; editing other fields leaves a legacy upload untouched while invitation uploads still work |
| `src/components/events/EventCard.test.tsx` | Card renders category, access label, distance, date, dishes, family details, upvote count, organizer karma badge only once earned, invitation link only when a card exists, upvote interactions, ended overlay |
| `src/components/auth/AuthForm.test.tsx` | Validation messages, password mismatch, API error display, successful login/register payloads — existing auth flow unchanged and passing |
| `src/components/notifications/NearbyAlertsOnboarding.test.tsx` | Hidden without a fresh registration; exact signup explanation copy; explicit clicks only before reading location or asking permission; device location → permission → done; map pick (manual); "Not now" persists dismissal; hidden when push disabled/unsupported/denied/dismissed; blocked-permission guidance; rollback DELETE when opt-in fails |
| `src/pages/NearbyAlertsPage.test.tsx` | Opt-in flow (subscribe → POST subscription → PUT opt-in) only after click; blocked-permission state and opt-out from it; manual map area then opt-in; one-off device area update while alerts stay on; remove location → alerts off + unsubscribe; push-not-configured state (area can still be saved); unsupported browser + iPhone guidance; refused permission stores nothing; retry for preferences and config load errors |
| `src/context/AuthProvider.test.tsx` | Registration sets the onboarding flag and clears notification caches; login does not arm onboarding and clears caches; logout releases this browser's push device before `/auth/logout`, clears notifications/leaderboard/my-events caches; cleanup still happens when the logout request fails |
| `src/pages/AddEventPage.test.tsx` | Category step (five categories), dynamic fields per category, required-field validation, publish request shape, success screen, duplicate event error with link to the existing update, retry without losing form data |
| `src/pages/ExplorePage.test.tsx` | Empty state + increase radius, 40 km cap, cards with access labels and invitation link only when uploaded, explicit geolocation with denied state and manual fallback |

### 14.4 Results actually observed

These are the real results from the final verification runs on the finished code in this workspace (Windows 11, Node v25.2.1, npm 11.6.2):

| Check | Command | Result |
| --- | --- | --- |
| Backend tests | `npm run test:backend` | **9 files, 100/100 tests passed** |
| Frontend tests | `npm run test:frontend` | **18 files, 125/125 tests passed** |
| Backend typecheck | `npm run typecheck --prefix backend` | Passed (exit 0) |
| Frontend typecheck | `npm run typecheck --prefix frontend` | Passed (exit 0) |
| Backend lint | `npm run lint --prefix backend` | Passed (exit 0) |
| Frontend lint | `npm run lint --prefix frontend` | Passed (exit 0) |
| Backend build | `npm run build --prefix backend` | Passed (exit 0) |
| Frontend build | `npm run build --prefix frontend` | Passed (exit 0); Vite reports a bundle-size warning (main chunk ≈ 1,035 kB / ≈ 306 kB gzipped) and zod annotation warnings — informational only |

Test-environment notes (Windows, Node v25.2.1):

- Node 25's built-in Web Storage object is not functional under jsdom, so `frontend/src/test/setup.ts` installs a small in-memory `localStorage`/`sessionStorage` shim for tests.
- During one earlier concurrent full-suite run, three tests in `EventForm.test.tsx` timed out under heavy CPU load; the file passed on its own (3/3) and the next full frontend run passed 125/125.

### 14.5 Live browser verification performed during development

Before the karma/leaderboard, camera-only primary evidence and nearby-alert increments were added, the core V1 app was exercised end-to-end in a real browser during development, using a **temporary Playwright script** (not included in this repository) that drove installed **Google Chrome** against the real backend, the real Vite dev server and a real local MongoDB instance. External map tiles, Google Fonts and Nominatim were stubbed so the run did not depend on the internet, and Chrome's built-in fake camera device was used to exercise `getUserMedia`. All **16 scenarios passed** with no uncaught page errors. Some UI details have changed since then (for example, primary evidence is now camera-only and registration can show the optional nearby-alerts onboarding), and the three later increments were **not** part of that browser run — they are covered by the automated suites above:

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

- **Real Web Push delivery was verified live in Chrome on Windows; some follow-up checks remain.** On Dec 28, with VAPID keys configured and the real local stack (frontend `http://localhost:5173`, backend `http://localhost:5000`, throwaway local MongoDB), a live check in an automated Chrome 159 profile confirmed the pipeline up to FCM: `GET /api/notifications/config` returned `enabled: true`, the browser created a real FCM subscription (`fcm.googleapis.com`) with the configured public key, subscription/preference calls returned `200`, and a new event from a second account produced a real `web-push` send that FCM accepted (`push_deliveries` `SENT`, `sentCount: 1`, `errorCode: null`; subscription `failureCount: 0`, `lastSuccessAt` set). In the user's normal Chrome profile, the first live send for `demo@gmail.com` was received by Chrome and submitted to Windows at the exact send time, but Windows' Notification Platform rejected it with `PolicyReason [ToastSettingDisabled]` because Google Chrome notifications were turned off in Windows Settings. After enabling **Google Chrome** under Windows Settings → System → Notifications, a second live event from `demob@gmail.com` (within 10 km, camera-source photo uploaded to Cloudinary) was delivered end-to-end: server `push_deliveries` `SENT`; Windows event log recorded `Toast ... is delivered to Chrome on session 1`; a test Chrome profile's `getNotifications()` returned the notification; and the Windows Action Center database contained the toast with title *"Bhandara nearby"*, the expected body and tag `bhandara-event-<eventId>` at delivery time. Test accounts/events/subscriptions were removed and test Cloudinary images destroyed afterwards. **Still not observed live:** clicking/tapping the notification through to `/events/:id`, the real 404/410 push-service cleanup path, multiple real devices, and non-Chrome browsers/OSes (Firefox, Edge, Safari/iOS, Android). Those remain covered only by automated tests (mocked `web-push`, stubbed worker scope) or the manual checklist in [section 21.8](#218-verification-checklist-manual).
- **Live Cloudinary uploads** — live checks uploaded small camera-source test PNGs through the real Cloudinary driver (the test images were destroyed afterwards) and also exercised the local disk fallback. The Cloudinary driver is additionally covered by unit tests with an injected fake client; a physical phone camera and production storage policy were not tested.
- **Physical phones / real devices** — the camera pipeline was exercised in desktop Chrome with its fake media device (and is now camera-only), and push is covered by automated tests with mocked browser APIs. Neither a real phone camera nor real-device Web Push (including iOS 16.4+ Add to Home Screen web apps, Android Chrome, or in-app browsers) has been exercised on a physical device. `getUserMedia` and Web Push both require HTTPS (or `localhost`) on real devices.
- **Real map tiles / Nominatim in the automated browser run** — these were stubbed during the scripted run. The app loads public OpenStreetMap tiles and Nominatim at runtime when the browser has internet access.
- **Deployment to a cloud host** — the production build and compiled server were run locally; no live cloud deployment was performed. Web Push in a deployed environment also depends on serving the frontend over HTTPS with `/sw.js` at the site root.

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
| Build command | `npm ci --include=dev && npm run build` (on Render, `NODE_ENV=production` makes plain `npm install` skip TypeScript and other build devDependencies; `--include=dev` keeps them for the build) |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Node version | 20.19+ (Render: `engines.node` is `>=20.19.0`; pin an LTS with `NODE_VERSION`, e.g. `24.24.0`, or accept Render's default) |
| Port | Do not set `PORT` manually — Render injects it and the server reads it |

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
# Optional — nearby Web Push alerts (enable by setting all three values)
VAPID_PUBLIC_KEY=<publicKey from npx web-push generate-vapid-keys>
VAPID_PRIVATE_KEY=<privateKey from the same output — keep secret>
VAPID_SUBJECT=mailto:you@your-domain.example
```

- In production the server **refuses to start** if Cloudinary credentials are missing or `JWT_SECRET` is shorter than 32 characters.
- **Nearby alerts are optional**: without all three `VAPID_*` variables the API still starts and reports alerts as disabled. Generate one key pair with `npx web-push generate-vapid-keys`, keep `VAPID_PRIVATE_KEY` only in the backend host's secret environment, and use the **same key pair on every backend instance** — changing it invalidates existing browser subscriptions, which then need to be re-created.
- `VAPID_SUBJECT` must be a `mailto:` address or an `https://` URL you control (used as the JWT `sub` claim sent to browser push services).
- `CLIENT_URL` must exactly match the browser origin of the frontend (scheme + host + port, no trailing slash). Multiple origins are comma-separated.
- `SERVER_URL` is the public HTTPS origin of the API.
- Use HTTPS everywhere: the auth cookie uses `SameSite=None; Secure` in production, and Web Push/service workers also require a secure context.

### 15.3 Frontend hosting (Netlify, Vercel, Cloudflare Pages, S3 + CloudFront, Nginx, …)

| Setting | Value |
| --- | --- |
| Root directory | `frontend` |
| Build command | `npm install && npm run build` |
| Output directory | `dist` |
| Environment variable | `VITE_API_URL=/api` when the frontend proxies `/api` on the same origin (e.g. Vercel + Render, preconfigured in `frontend/vercel.json`), **or** `VITE_API_URL=https://api.your-domain.example/api` when calling a separate API domain. Set it in the host's dashboard **before** building; Vite bakes it into the bundle, so redeploy after changing it. |
| API proxy (Vercel + Render) | `frontend/vercel.json` rewrites `/api/:path*` to `https://bhandara-com.onrender.com/api/:path*` before the SPA fallback. The browser only talks to the Vercel origin, so the auth cookie is first-party and works even when third-party cookies are blocked. Change the destination if your API host differs. |
| SPA fallback | Rewrite all unknown paths to `/index.html` (the app uses client-side routes such as `/explore`, `/events/:id`, `/add`). On Vercel this is already configured in `frontend/vercel.json` (`rewrites: /(.*) → /index.html`; real files such as `/sw.js` and `/assets/*` still take precedence). |
| Service worker | `public/sw.js` is copied to `dist/sw.js` on build; it must be reachable at `/sw.js` on the site root (do not rewrite `/sw.js` to `/index.html`). `frontend/vercel.json` also sets `Cache-Control: public, max-age=0, must-revalidate` on `/sw.js` so updates roll out promptly. |

**Cookie / CORS checklist for a split deployment** (frontend on one domain, API on another):

1. `CLIENT_URL` on the backend lists the exact frontend origin(s), e.g. `https://bhandara.example.com`.
2. Both sites are served over HTTPS so the `Secure` cookie is accepted.
3. The frontend bundle was built with the public HTTPS `VITE_API_URL` (including `/api`), or `VITE_API_URL=/api` for the same-origin proxy.
4. Log in once and confirm the browser's cookie storage shows `bhandara_token` for the frontend domain (same-origin proxy) or the API domain (split domains) with `HttpOnly` and `Secure`.
5. **Recommended for raw Vercel + Render hostnames (`*.vercel.app` + `*.onrender.com`):** keep `VITE_API_URL=/api` and let the `/api/:path*` rewrite in `frontend/vercel.json` forward API calls to Render. `bhandara_token` is then stored for the Vercel host as a first-party cookie, so Chrome's "Block third-party cookies" setting and Safari cannot drop it. Keep `CLIENT_URL` set to the Vercel origin, and set `COOKIE_SAME_SITE=lax` on Render for extra CSRF hardening (optional; `none` also works through the proxy). Users log in once after switching from direct API calls.
6. **Alternative with your own domain:** put both on the **same site** (for example `https://bhandara.example.com` with `/api` reverse-proxied to the backend, or `https://app.example.com` + `https://api.example.com`). Set `VITE_API_URL` to the proxied/public API URL and optionally `COOKIE_SAME_SITE=lax`; keep `CLIENT_URL` matching the browser origin.

**Nearby alerts / service worker checklist**

1. **HTTPS is required** for service workers and Web Push (browsers treat `http://localhost` as secure for local testing, but a deployed site must be HTTPS).
2. `/sw.js` must be served from the frontend origin root so its scope is `/` (the app registers it with `{ scope: '/' }`). Serve it with `Cache-Control: no-cache` (or a short max-age) so service worker updates roll out promptly.
3. The registration URL includes the API base as a query parameter (`/sw.js?api=<encoded VITE_API_URL>`). The worker uses it for `pushsubscriptionchange` re-registration. With `VITE_API_URL=/api` it posts to the same origin (proxied by Vercel, first-party cookie). With an absolute API URL the API origin must allow that request's `X-Requested-With: bhandara-web` header in CORS (it already does via the frontend allowlist) and accept the session cookie (`credentials: 'include'`, requires `CLIENT_URL` to match the frontend origin). `subscribeDevice` re-registers the worker automatically if an older registration used a different API base.
4. No Firebase/FCM project, VAPID-less service config or extra push SDK is needed on either side — just the backend `VAPID_*` variables.
5. If a CDN/proxy adds a strict `Content-Security-Policy`, allow `worker-src 'self'` (and `connect-src` to the API origin) for the service worker to register and re-register subscriptions.

### 15.4 Deployment notes

- **MongoDB Atlas** must allow the backend host's IP addresses (see [section 13](#13-mongodb-atlas-setup)). Render's free web services do not have fixed outbound IPs, so Atlas network access usually needs `0.0.0.0/0` (or Render's static outbound IPs on a paid instance). The server creates its indexes on startup (`Model.init()`), including the sparse `2dsphere` alert-location index and the unique push-delivery index.
- **Cookies and third-party cookie blocking:** raw Vercel (`*.vercel.app`) + Render (`*.onrender.com`) are different sites, so calling the Render API directly makes the auth cookie cross-site (`SameSite=None; Secure`). Browsers that block third-party cookies - including Chrome with "Block third-party cookies" enabled and Safari by default - then drop `bhandara_token`: the login response looks successful and the UI briefly shows the signed-in user, but every authenticated request returns `401 UNAUTHENTICATED` ("Please log in to continue") and a refresh logs the user out. The repository's `frontend/vercel.json` avoids this without a custom domain by proxying `/api/*` to Render on the Vercel origin (`VITE_API_URL=/api`); the cookie is then first-party. If you prefer separate origins, use same-site subdomains of your own domain (e.g. `https://app.example.com` on Vercel + `https://api.example.com` on Render), set `CLIENT_URL` to the app origin, `VITE_API_URL` to `https://api.example.com/api`, and optionally `COOKIE_SAME_SITE=lax`. For the proxy, keep every exact browser origin in `CLIENT_URL` (comma-separated) because state-changing requests still carry the `Origin` header; Vercel Preview Deployment URLs are separate origins and will be rejected unless you add them to `CLIENT_URL`. Requests to `/api/*` are forwarded by Vercel's edge router (proxied-request timeout 120 s) and are not Vercel Functions, so the 4.5 MB Functions body cap does not apply to uploads.
- **Render free instance** spins down after inactivity, so the first API request can be slow; run a single instance (in-memory rate limits and the expiry sweep are per process, and nearby-alert dispatch runs in-process).
- **Rate limiting** is in-memory and per process. On hosts that run several instances, limits apply per instance; a shared store would be needed for strict global limits (intentionally out of scope for V1 — no Redis).
- **Expiry sweep** runs every 5 minutes inside each API process; it is idempotent, and discovery queries filter by date regardless, so correctness does not depend on it.
- **Uploads** go to Cloudinary in production; the local `uploads/` folder is only a development fallback and is not used when Cloudinary credentials are configured.
- **Nearby alert dispatch** runs in-process immediately after a new event is created (best effort, one `web-push` send per registered device). A unique `push_deliveries` index on `{ eventId, userId }` prevents duplicate alerts even if dispatch runs twice or several backend instances are active. There is no retry queue: failed sends are recorded, 404/410 endpoints are deleted, transient failures are counted, and endpoints are removed after 10 consecutive failures.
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
| **CSRF** | Every state-changing `/api` request (`POST`, `PUT`, `PATCH`, `DELETE`) must send `X-Requested-With: bhandara-web`; combined with the CORS allowlist this blocks cross-site form/fetch CSRF |
| **CORS** | Explicit origin allowlist from `CLIENT_URL`, `credentials: true`, restricted methods (`GET, POST, PUT, PATCH, DELETE, OPTIONS`) and headers |
| **Headers** | `helmet` (with `crossOriginResourcePolicy: cross-origin` so the frontend can display uploaded images), `x-powered-by` disabled |
| **Input validation** | Zod schemas on every body, query and route param; strict enums; numeric ranges; coordinate bounds; future-date checks; length limits; multipart strings coerced and validated |
| **Sanitization** | Free-text fields (names, venue, address, dishes, report details, alert location labels) are cleaned with `sanitize-html` (no HTML tags survive) and trimmed |
| **Output shaping** | Dedicated serializers return only public fields. Public payloads never include emails, `createdBy`, `passwordHash`, storage `publicId`s, `provider`, `pushEnabled`, `notificationLocation`, push endpoints/keys or delivery rows. Organiser display name, derived karma and badge only |
| **Authorization** | Ownership checks on edit/delete (`403 NOT_EVENT_OWNER`); auth required for create, my-events, upvotes, reports, notification preferences and subscription registration/deletion; subscription deletion is scoped to the caller's own rows; owner-only UI actions are also hidden client-side |
| **Karma integrity** | Karma is counted from valid `event_upvotes` rows on every read (non-removed event, voter not the creator); self-upvotes, duplicate rows and removed events can never add points; tiers come from one server-side config |
| **Camera-only primary evidence** | New primary evidence photos must be `CAMERA` uploads with a fresh capture timestamp, enforced server-side (`EVIDENCE_CAMERA_REQUIRED`) before any file is stored; the server receipt time (`uploadedAt`) is authoritative and the client timestamp is treated as untrusted metadata |
| **Upvotes & reports integrity** | Unique database indexes on `{ userId, eventId }` and `{ eventId, reportedBy }`; counts are computed from real records only; no fake counts or rewards |
| **File uploads** | Multer memory storage; per-field MIME allowlists; magic-byte signature checks; declared MIME must match the real type; per-kind size limits (5 MB photo / 8 MB invitation); invitation upload requires explicit authorization; camera timestamps validated to a tight window; files validated before any upload; orphans cleaned up |
| **Binary storage** | Files are never stored in MongoDB — only URLs and metadata; production requires Cloudinary; local fallback is served from `/uploads` with directory listing and dotfiles disabled |
| **Privacy** | Explore coordinates are never persisted (URL-only, client-side); public responses contain no emails or private account data; reports are private; no third-party analytics or trackers. The only stored location besides an event's venue is the optional private alert area (`users.notificationLocation`, rounded to 4 decimal places, excluded from serializers, returned only to its owner and never included in notifications or logs) |
| **Nearby alerts** | Opt-in only; location is read once on an explicit click, only after sign-in, and never tracked continuously; `pushEnabled` is private (default `false`); push subscriptions are keyed by endpoint, reassigned on re-registration and deleted on opt-out, location removal or logout of that browser; an event creator never receives an alert for their own event; at most one alert per event per user (unique `push_deliveries` index); no API exists for clients to trigger arbitrary notifications |
| **Abuse prevention** | Rate limits on auth (30/15 min), event creation (20/15 min), reports (10/15 min) and the whole API (600/15 min), all configurable; duplicate event submissions blocked; duplicate upvotes/reports blocked |
| **Error handling** | Centralised handler with one JSON error shape; unexpected errors log server-side and return a generic `INTERNAL_ERROR` with no stack trace; invalid ids return clean 400/404 errors. Push logs contain only event ids and counts — never endpoints, keys, tokens or coordinates |
| **Frontend safety** | React escapes all rendered text by default; `safeNextPath()` blocks open redirects after login; external links use `rel="noopener noreferrer"`; no `dangerouslySetInnerHTML`; the service worker never caches pages or reads cookies, and notification clicks only open app-relative or same-origin URLs |
| **Secrets** | `.env` files are git-ignored; only `.env.example` files with placeholders are tracked; production startup validates Cloudinary credentials and JWT secret length; `VAPID_PRIVATE_KEY` stays server-side only and subscription endpoints/keys are never echoed by the API; real VAPID keys must never be committed or exposed through `VITE_*` variables |
| **Expiry / lifecycle** | Ended events cannot be discovered, upvoted or reported; removed events are hidden and return 404 publicly |

---

## 18. Known Limitations & Ideas for V2

**Current V1 limitations**

- **Single evidence photo in the UI.** The schema stores `evidencePhotos` as an array, but the Add/Edit form manages one photo at a time.
- **No moderation dashboard.** Reports are stored in `event_reports` with status `OPEN`; reviewing and resolving them is done manually in the database (or with future admin tooling). There is no in-app admin role.
- **No email verification, password reset or social login.** Accounts are email + password only.
- **Nearby alerts are new-event only and best-effort.** Alerts fire once, immediately after a new discoverable event is published, for opted-in users whose saved alert area is within 10 km of the venue. There are no alerts for edits, reminders, cancellations, expiring events or ended events; no retry queue; no in-app notification inbox; and dispatch runs in-process (a crash between saving the event and sending the push skips that alert). The radius is fixed at 10 km and the saved area is a single point, not a polygon.
- **Nearby alerts depend on browser/OS push support.** Standard Web Push works in current Chrome/Edge/Firefox on desktop and Chrome on Android. On iPhone/iPad, Safari requires iOS 16.4+ and the site added to the Home Screen; in-app browsers (Instagram, Facebook, etc.) and some private/enterprise browsers do not support Web Push. Users must grant notification permission, and OS-level do-not-disturb/battery settings can delay or hide notifications. Delivery is controlled by the browser vendor's push service.
- **Real Web Push is verified on desktop Chrome/Windows only so far.** A Dec 28 live check confirmed FCM acceptance, Windows delivery and the toast in Action Center for a new nearby event in Chrome 159 on Windows. Click-through, 404/410 cleanup against a real push service, and delivery on Firefox/Edge/Safari/iOS/Android have not been observed live (see [section 14.6](#146-what-was-not-tested) and [section 21.8](#218-verification-checklist-manual)).
- **Other real-time updates** still appear on the next fetch/refetch (navigation, filter change, window focus or manual refresh); nearby alerts are the only push channel.
- **Location search and reverse geocoding depend on public Nominatim**, which is rate-limited and requires internet access. When it fails, picking a pin on the map still works and uses the pin's coordinates.
- **Map tiles come from the public OpenStreetMap tile servers**, which are subject to the OSM tile usage policy. A high-traffic production deployment should use a commercial tile provider or self-hosted tiles.
- **Rate limiting and the expiry sweep are in-process** (in-memory limiter, 5-minute interval). That is fine for a single instance; multi-instance deployments would need a shared limiter store and a single scheduled job.
- **No Redis, no Docker, no Next.js** — by design for V1.
- **Local disk storage is a development-only fallback**; production requires Cloudinary.
- **A physical phone camera, real-device Web Push on mobile, live notification click-through and a cloud deployment were not exercised in this environment** (see [section 14.6](#146-what-was-not-tested)).
- **Large frontend bundle.** Vite warns that the main chunk is around 1,035 kB (≈ 306 kB gzipped) because Leaflet and the UI libraries are bundled together; route-level code splitting is not implemented yet.
- **Accessibility** has not been through a formal WCAG audit, although semantic landmarks, labels, focus styles and Radix primitives are used throughout.
- **English-only interface.** Copy has an Indian flavour but there is no language switcher.
- **No comments, chat or organiser verification.** Invitation cards are shared on the uploader's confirmation only, and the only notifications are the opt-in nearby alerts described in [section 21](#21-nearby-alerts-web-push).

**Possible V2 improvements**

- Multiple evidence photos with a gallery, plus image compression before upload.
- Admin/moderation screens for the report queue, event approval and user management.
- Email verification, password reset and optional Google login.
- Route-level code splitting and a configurable map tile provider.
- Configurable alert radius / multiple saved areas, category filters, event reminders and a small in-app notification inbox on top of the existing Web Push foundation.
- Organiser-claimed events and verified family/temple pages.
- Shared rate-limit store (e.g. Redis) and background worker for expiry and push retries once deployed on multiple instances.
- Hindi/regional language support and a formal accessibility audit.

---

## 19. Leaderboard & Karma

### 19.1 Rules

- **+1 karma per valid upvote received.** A valid upvote is a row in `event_upvotes` for an event that still exists and is not `REMOVED`, where the voter is not the event creator.
- **Derived on read, never stored.** `backend/src/services/karma.service.ts` counts valid upvote rows every time karma is needed (leaderboard page, `/leaderboard/me`, event cards). There is no karma counter that can drift or be inflated by races.
- **Reversals.** Removing an upvote removes the point; re-upvoting awards it again. Removing an event removes all its points (its upvote rows are ignored even if they still exist). Ended (expired) events keep the points they earned.
- **No self-karma.** Creators upvoting their own events get no karma.
- **Who appears:** only accounts with at least 1 valid karma point. Zero-karma accounts get their own summary from `GET /leaderboard/me` (`rank: null`).
- **Deterministic order:** karma desc → updates contributed desc → earlier account (`createdAt` asc) → `_id` asc. Pagination is server-side (`page`, `limit`), so pages never overlap or drift between requests.
- **Leaderboard counts as "updates contributed"** the user's non-`REMOVED` events.

### 19.2 Rank tiers (`backend/src/config/karma.ts`)

| Key | Karma | Label shown |
| --- | --- | --- |
| `BACHELOR_I` | 0–9 | Bachelor |
| `BACHELOR_II` | 10–49 | Bachelor |
| `SADHU` | 50–149 | Sadhu |
| `DEVTA` | 150–499 | Devta |
| `BHOJ_RAJ` | 500+ | Bhoj Raj |

The two lowest tiers share the label **Bachelor** deliberately (the spec keeps "Bachelor" literally for 0–9 and 10–49); each response includes the full badge object `{ key, label, minKarma }`. Tier thresholds live only in this config file and are exposed to the frontend through API responses — the UI has no hard-coded thresholds.

### 19.3 API & UI

- `GET /api/leaderboard?page=1&limit=10` — public, optional auth. Returns `LeaderboardEntry[]` plus pagination `meta`; when signed in each entry has `isViewer`.
- `GET /api/leaderboard/me` — auth required, `Cache-Control: no-store`. Returns `{ karma, updatesCount, rank, totalRanked, badge, nextBadge }`.
- Every event payload includes `organizer: { name, karma, badge }` and `hasUpvoted` (reflects the signed-in viewer; `false` when logged out) and `isOwner`. `users.profileImage` (optional, safe URLs only) is used on the leaderboard and falls back to initials.
- Frontend: `/leaderboard` page (podium + table + your standing, pagination, loading/empty/error states, works logged in and out), `KarmaBadge` on event cards/details, `KarmaSummaryCard` on My updates, `useMyKarma` hook, `src/lib/karma.ts` helpers.
- **Never exposed:** email, password hash, `createdBy`, notification preferences or alert location. Only `name`, safe `profileImage`, karma, update count, badge and rank.

### 19.4 Files (Phase 1)

- Backend: `src/config/karma.ts`, `src/services/karma.service.ts`, `src/controllers/leaderboard.controller.ts`, `src/routes/leaderboard.routes.ts`, edits to `models/User.ts` (`profileImage`), `serializers/event.serializer.ts`, `routes/index.ts`, `tests/nearby.test.ts`, `tests/auth.test.ts`, new `tests/karma.test.ts` (12 tests).
- Frontend: `src/types/api.ts`, `src/lib/karma.ts` + test, `src/hooks/useMyKarma.ts`, `src/components/karma/KarmaBadge.tsx`, `src/components/karma/KarmaSummaryCard.tsx` + test, `src/pages/LeaderboardPage.tsx` + test, updates to `App.tsx`, `Header.tsx`, `Footer.tsx`, `EventCard.tsx`, `EventDetailsPage.tsx`, `MyEventsPage.tsx`, `LandingPage.tsx`.

---

## 20. Camera-Only Primary Evidence

### 20.1 What changed

- The primary evidence photo can only be taken with the in-app camera on new updates. The Add/Edit form has **no file picker or upload control** for it.
- Invitation cards are separate and remain ordinary uploads (JPG/PNG/PDF, with the authorization checkbox).
- Photos uploaded before this rule (**legacy `UPLOAD` photos**) stay visible on existing events and their details page / cards; editing other fields leaves them untouched. They can only be **replaced by a new camera capture** or **removed** — never uploaded again.

### 20.2 Server enforcement

- `POST /api/events` and `PATCH /api/events/:id` reject any `evidencePhoto` unless `evidenceSource=CAMERA` → `400 EVIDENCE_CAMERA_REQUIRED`. Validation happens **before** any file is stored, so rejected uploads leave no orphan files.
- With `evidenceSource=CAMERA`, `evidenceCapturedAt` is required (`400 CAPTURE_TIMESTAMP_REQUIRED`) and must be within the last 15 minutes and not more than 2 minutes in the future (`400 INVALID_CAPTURE_TIMESTAMP`).
- Stored photo metadata: `{ url, downloadUrl?, ... , source: 'CAMERA', capturedAt: <device-reported ISO time>, uploadedAt: <server receipt time> }`.
  - `uploadedAt` is recorded by the server and is authoritative.
  - `capturedAt` comes from the browser at shutter time and is treated as **untrusted metadata** — it is not proof of when or where the photo was taken (a malicious client could send anything within the accepted window). The server timestamp and the 15-minute window are the controls.
- Legacy photos keep `source: 'UPLOAD'` and `capturedAt: null`; the serializer still returns them.
- On edit, omitting `evidencePhoto` preserves the current photo (camera or legacy). Sending `removeEvidencePhoto=true` removes it; sending a new file must satisfy the camera rules.
- No precise coordinates are stored with photos, and nothing about the device/sensor is exposed publicly.

### 20.3 Frontend

- `CameraCapture.tsx` requests `getUserMedia({ video: { facingMode: 'environment' ... }, audio: false })` only after an explicit **Take photo** click inside the capture dialog; prefers the rear camera, offers **Flip camera** when multiple cameras exist, shows live preview, **Capture photo**, preview with **Retake** / **Use this photo**, and clear error messages for permission denied / no camera / camera busy / unsupported browser. All media tracks are stopped on capture, cancel, error, dialog close and unmount.
- `PhotoEvidenceField.tsx` shows the camera-only field: no upload input; for a legacy photo it shows "Current photo · older upload" with **Replace with camera** and **Remove**; for a camera photo it shows the device capture time, **Retake** and **Remove**; pending removal can be undone before saving.
- `EventForm.tsx` sends `evidenceSource: 'CAMERA'` and the ISO `evidenceCapturedAt` with the captured `evidencePhoto` file, keeps the form state (including location and photo) when the server rejects it, and still uploads invitation cards as before.
- `src/lib/evidence.ts` builds camera evidence with the capture timestamp.

### 20.4 Browser / device limitations

- `getUserMedia` requires a secure context: `https://` or `http://localhost`. On a phone accessing a dev server via `http://<LAN-IP>` the camera will not open — use HTTPS or a tunnel.
- Camera permission must be granted to the site; after a denial the browser remembers it and the UI explains how to re-enable it.
- Desktop webcams generally only offer a front-facing camera, which still works for primary evidence.
- Mobile browsers pause the camera in background tabs; reopening the capture dialog restarts the preview.
- Automated tests stub `navigator.mediaDevices.getUserMedia` and canvas capture in jsdom; no physical phone camera was tested here.

### 20.5 Files (Phase 2)

- Backend: `src/validators/event.validators.ts`, `src/services/event.service.ts`, `src/controllers/event.controller.ts`, `tests/events.test.ts`.
- Frontend: `src/lib/evidence.ts` + test, `src/components/events/CameraCapture.tsx` + test, `src/components/events/PhotoEvidenceField.tsx` + test, `src/components/events/EventForm.tsx`, `src/pages/EventDetailsPage.tsx`, `src/components/events/EventCard.tsx`, `src/types/api.ts`, `src/components/events/EventForm.test.tsx`.

---

## 21. Nearby Alerts (Web Push)

### 21.1 Overview

Signed-in members can opt in to one browser notification when a **new** event is published within **10 km** of their saved alert area:

- **Title:** `Bhandara nearby`
- **Body:** `You have a Bhandara nearby! Discover what's happening around you on Bhandara.com.`
- **Tap:** opens `/events/:id` (focusing an existing tab when one is open, otherwise opening a new one).
- **Tag:** `bhandara-event-<eventId>` so repeated delivery of the same event replaces rather than stacks.

The implementation uses **standard Web Push with VAPID** (`web-push` on the backend, Service Worker + Push API in the browser) rather than Firebase Cloud Messaging: no Firebase project, no SDK, no proprietary credentials, and it works in Chrome, Edge, Firefox and Safari 16.4+ (Home Screen web apps on iOS/iPadOS). The trade-off is that iOS requires Add to Home Screen, and delivery still depends on each browser vendor's push service.

### 21.2 Configuration

Alerts are **off by default** and the app runs normally without keys. To enable them:

1. Generate a key pair once: `npx web-push generate-vapid-keys` (in `backend/`).
2. Put all three variables into `backend/.env` (and into the backend host's environment when deployed):

   | Variable | Example / format | Notes |
   | --- | --- | --- |
   | `VAPID_PUBLIC_KEY` | URL-safe Base64 public key, e.g. `BEl62iUYgU...` (≈ 87 chars) | Served to the browser via `GET /api/notifications/config` |
   | `VAPID_PRIVATE_KEY` | URL-safe Base64 private key from the same output | **Secret** — backend only, never in frontend env or git |
   | `VAPID_SUBJECT` | `mailto:you@example.com` or `https://your-domain.example` | Contact URI sent to push services with the VAPID token; must match that pattern or alerts stay disabled |

3. Restart the backend. Startup logs `[push] Web Push configured (nearby alerts enabled)` or the disabled explanation. `GET /api/notifications/config` returns `{ enabled: true, publicKey, radiusKm: 10 }` when configured.

Keep the same key pair across restarts/instances: changing the keys invalidates existing browser subscriptions (they simply won't receive pushes until the browser re-subscribes; `pushsubscriptionchange` handles rotation of the subscription itself).

### 21.3 Data & privacy

- `users.pushEnabled` — private boolean, default `false` (existing accounts default to opted out). Never serialized publicly.
- `users.notificationLocation` — private GeoJSON Point `{ type: 'Point', coordinates: [lng, lat] }` with `source: 'DEVICE' | 'MANUAL'`, `label`, `updatedAt`. Absent until the member saves an alert area; sparse `2dsphere` index. Coordinates are rounded server-side to 4 decimal places (≈ 11 m). Returned only to the owner via `GET/PUT /api/notifications/preferences`; never included in public responses, notifications, or logs. One point per account, no history, no continuous tracking (`watchPosition` is never used).
- `push_subscriptions` — one row per browser push endpoint: `userId`, `endpoint` (unique, `https_` URL), `keys.p256dh`, `keys.auth`, `failureCount`, timestamps. Endpoints and keys are never returned by the API or written to logs. Registering an endpoint that already exists refreshes it and assigns it to the currently signed-in account (shared-browser case).
- `push_deliveries` — one row per `(event, user)` decision (`PENDING | SENT | FAILED | SKIPPED`, `deviceCount`, `sentCount`, `failedCount`, `expiredCount`, safe `errorCode`). The unique `{ eventId, userId }` index is the dedupe lock.

### 21.4 API

See [section 7.6](#76-notification-endpoints) for request/response shapes. Summary:

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/notifications/config` | Public | `{ enabled, publicKey, radiusKm }` for the browser |
| `GET` | `/api/notifications/preferences` | Required | Current opt-in state, configuration state and private alert location |
| `PUT` | `/api/notifications/preferences` | Required + CSRF | Save/update/remove alert location; turn alerts on/off |
| `POST` | `/api/notifications/subscriptions` | Required + CSRF | Register/refresh this browser's push subscription |
| `DELETE` | `/api/notifications/subscriptions` | Required + CSRF | Remove this browser's push subscription (owner-scoped) |

Rules enforced server-side: `pushEnabled: true` requires configured VAPID and an existing or supplied location; `pushEnabled: false` or `location: null` deletes all of the user's subscriptions; removing the location also turns alerts off. There is **no endpoint that can trigger a notification** — sends happen only inside the server's event-creation path.

### 21.5 User flow (frontend)

1. **After registration**, `AuthProvider` sets a session-scoped flag; when VAPID is configured and the browser supports push and permission is not denied and the user hasn't dismissed it before, `NearbyAlertsOnboarding` opens a one-time dialog with the exact explanation: *"Discover celebrations happening near you! Allow location access so Bhandara.com can notify you when a new event is posted within 10 km."*
   - **Not now** closes it and remembers the dismissal in `localStorage` (`bhandara:push-onboarding-dismissed`).
   - The set-up steps are explicit: choose the alert area (**Use my location** reads the device position once, or **Pick on map** uses the existing LocationPicker and Nominatim search), then click **Allow notifications** which is the only action that calls `Notification.requestPermission()` and `pushManager.subscribe()`.
   - If saving opt-in fails after subscribing, the browser subscription is removed (rollback) and nothing is left enabled.
2. **Anytime**: `/nearby-alerts` (protected; linked from the account menu, mobile menu and footer) lets the member:
   - see status: alerts on/off, push not configured on server, browser unsupported, permission blocked/prompt, multiple devices allowed;
   - save or update the alert area (one-off device reading or manual map pick) — when alerts are already on, updating the area keeps them on;
   - **Turn on nearby alerts** (subscribes this browser, POSTs the subscription, then PUTs `pushEnabled: true`) or **Allow on this browser** (when opted in on another device but this browser lacks permission);
   - **Turn off** (PUT `pushEnabled: false` + unsubscribe locally; server deletes all subscriptions);
   - **Remove alert area** (PUT `location: null`; server turns alerts off and deletes subscriptions);
   - a privacy card explaining the stored data, plus an iOS Home Screen note.
3. **Silent sync**: while signed in with alerts on, a saved location and permission already granted, `NotificationSync` silently re-registers the browser's existing subscription on app load (no permission prompt) so rotated subscriptions are repaired.
4. **Logout**: `AuthProvider` first calls `DELETE /api/notifications/subscriptions` for the current browser endpoint (while the cookie still exists) and unsubscribes locally, then logs out; notification caches are cleared on login, register and logout.
5. **Service worker** (`frontend/public/sw.js`): registered at scope `/` with `?api=<encoded API base>`. Handles `push` (safe payload parsing, shows the notification), `notificationclick` (opens `/events/:id`; only app-relative or same-origin targets accepted, fallback `/`), and `pushsubscriptionchange` (resubscribes and POSTs the new subscription to the API with the CSRF header and credentials; failures are swallowed). It does not cache pages or read cookies.

### 21.6 Dispatch pipeline (backend)

`createEvent` → after `EventModel.create` succeeds → `notifyNearbyUsersForNewEvent(event, creatorId)` (wrapped in try/catch so alerting can never fail event creation):

1. Re-check the event is `ACTIVE`, discoverable (`PUBLIC` or `ORGANIZER_APPROVED`), has a future `eventDateTime` and valid coordinates. Otherwise do nothing.
2. Find candidate users with `$nearSphere` on `users.notificationLocation` (`maxDistance: 10_000` m), `pushEnabled: true`, `_id != creatorId`, projected to `_id` only.
3. For each candidate, atomically claim the unique `push_deliveries` row for `(eventId, userId)` (duplicate key → already handled, skip).
4. Load the user's subscriptions. None → mark `SKIPPED` / `NO_SUBSCRIPTIONS`.
5. Send to every device through `services/push/channel.ts` (`web-push` with VAPID details, `TTL: 24h`, `urgency: 'normal'`; `sendNotification` never throws — network/HTTP errors become safe codes like `HTTP_410`, `NETWORK_ERROR`).
6. `404`/`410` → delete the subscription and count `expiredCount`. Other failures increment `failureCount` (delete at 10 consecutive failures). Any success resets `failureCount` and sets `lastSuccessAt`.
7. Delivery row status: `SENT` if at least one device succeeded, else `FAILED`; counts and safe error code recorded. Logs (suppressed in tests) contain only event id and counts — no endpoints, keys, user ids, tokens or coordinates.

No notifications are sent for edits, rejection, removal, expired/past events, restricted/unknown access types or events with invalid coordinates.

### 21.7 Platform limitations

- **Secure context required:** `https://` or `http://localhost`. A phone hitting a laptop dev server over `http://192.168.x.x` cannot register a service worker or receive push.
- **iOS/iPadOS:** Safari 16.4+ only, and only after the user adds the site to the Home Screen (standalone web app). Notifications do not work in iOS Safari tabs; the UI shows this guidance.
- **In-app browsers** (Instagram, Facebook, WhatsApp, etc.) and some private/enterprise browsers do not support Web Push or service workers.
- **Desktop/mobile support:** current Chrome, Edge, Firefox, Opera on desktop; Chrome/Firefox/Samsung Internet on Android; Safari 16.4+ Home Screen web apps on iOS/iPadOS.
- **Permission:** once a user blocks notifications in browser settings, the page cannot prompt again; the UI shows guidance to unblock in site settings. Tests confirm denied permission never triggers repeat prompts.
- **Browser push services:** final delivery is controlled by Google/Mozilla/Apple push services. Do-not-disturb, battery savers or disabled notifications can delay or suppress display; message payloads are encrypted end-to-end per subscription by `web-push`.
- **Windows notifications for Chrome must be enabled at OS level.** Even when the site is allowed to send notifications in Chrome, Google Chrome notifications can be turned off in Windows Settings → System → Notifications. In that state Chrome receives the push and calls `showNotification`, but Windows drops the toast (`PolicyReason [ToastSettingDisabled]`) and nothing is visible. Turn the **Google Chrome** toggle on in Windows Settings (toggling it in the Settings app is more reliable than editing the registry directly), and check that Do not disturb is off.
- **No retries/inbox:** see [section 18](#18-known-limitations--ideas-for-v2).
- **Multiple devices:** each browser that turns alerts on gets its own subscription row and its own notification; turning alerts off or removing the location deletes them all.

### 21.8 Verification checklist (manual)

Automated tests cover the logic with mocked transport. The Dec 28 live check recorded in [section 14.6](#146-what-was-not-tested) confirmed delivery and Windows Action Center display in Chrome; use this checklist for click-through, negative checks, multi-device, cleanup and other browsers/devices:

**Windows tip:** if Chrome allows notifications for `localhost:5173` but no toast appears, enable **Google Chrome** in Windows Settings → System → Notifications (toggle it off and on if it already looks on) and turn Do not disturb off. In the Dec 28 verification this was the only reason the toast was not shown — the push itself had already reached Chrome.

1. Confirm the backend log says `[push] Web Push configured (nearby alerts enabled)` and `GET http://localhost:5000/api/notifications/config` returns `enabled: true` with the public key (once VAPID keys are in `backend/.env`).
2. Open `http://localhost:5173`, register or log in as **Account A**, open `/nearby-alerts`, save an alert area near Lucknow and click **Turn on nearby alerts**; allow notifications in the browser.
3. In a separate browser profile (or incognito window, so the session cookie is separate), log in as **Account B** and publish a **new** public event within 10 km of Account A's alert area, with a future date and valid location.
4. Account A should receive one OS/browser notification *"Bhandara nearby — You have a Bhandara nearby! Discover what's happening around you on Bhandara.com."*; clicking it should open/focus `/events/<id>`.
5. Negative checks: publishing more than 10 km away, publishing as Account A (own event), editing an event, or publishing with alerts off should produce no notification; repeated requests/retries should never produce duplicates (one `push_deliveries` row per event/user).
6. Multi-device: turn alerts on from a second browser/profile for Account A and confirm both receive one notification each; log out in one browser and confirm its `push_subscriptions` row is removed while the other keeps working.
7. Cleanup: with alerts on, turn alerts off (or remove the alert area) and confirm all of the account's rows in `push_subscriptions` are gone and `pushEnabled` is `false`.

### 21.9 Files (Phase 3)

- Backend: `src/config/env.ts`, `src/config/notifications.ts`, `src/config/db.ts`, `src/models/User.ts`, `src/models/PushSubscription.ts`, `src/models/PushDelivery.ts`, `src/services/push/channel.ts`, `src/services/notification.service.ts`, `src/services/event.service.ts`, `src/validators/notification.validators.ts`, `src/controllers/notifications.controller.ts`, `src/routes/notification.routes.ts`, `src/routes/index.ts`, `src/app.ts`, `src/server.ts`, `tests/notifications.test.ts` (30 tests).
- Frontend: `public/sw.js`, `src/lib/notifications.ts` + test, `src/lib/serviceWorker.test.ts`, `src/hooks/useNotifications.ts`, `src/components/notifications/AlertLocationActions.tsx`, `NearbyAlertsOnboarding.tsx` (+ test), `NotificationSync.tsx`, `src/pages/NearbyAlertsPage.tsx` (+ test), `src/context/AuthProvider.tsx` (+ new `AuthProvider.test.tsx`), `src/lib/api.ts` (`put`, `delete` with body), `src/types/api.ts`, `src/components/layout/Header.tsx`, `Footer.tsx`, `Layout.tsx`, `src/App.tsx`, `eslint.config.js`, `src/test/setup.ts`, `src/test/notifications.ts`.

---

*Built as Bhandara.com V1 — a complete, honest foundation to build on.*
