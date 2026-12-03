# ScoreLive

Open-source tournament platform for organizers, players, and fans. Create group stages, knockout brackets, league tables, or Swiss-system events, enter scores, and follow live standings — sport-agnostic, bilingual (BG/EN), WCAG 2.2 AAA-minded.

**Live demo:** [https://scorelive-app.vercel.app](https://scorelive-app.vercel.app) · **Repo:** [esmobg/scorelive](https://github.com/esmobg/scorelive)

## Stack

- Next.js (App Router) + TypeScript
- Tailwind CSS + shadcn/ui
- **Turso (libSQL)** via `@libsql/client` + Drizzle ORM for users, tournaments, and favorites
- Seeded demo tournaments still hydrate from the client for public browsing
- Organizer session via HttpOnly HMAC cookie; passwords hashed with bcrypt
- Custom i18n dictionaries + React context (Bulgarian / English)
- Class-based dark theme (`.dark` + `--tf-*` tokens) with header toggle

## Requirements

- Node.js 20+
- npm 10+
- A Turso database for production / shared multi-browser demos (optional locally)

## Setup

```bash
npm install
cp .env.example .env.local
npm run dev -- --port 43123
```

Open [http://127.0.0.1:43123](http://127.0.0.1:43123).

Without Turso env vars, the API uses a local file database at `.data/scorelive.db`.

### Create a Turso database

```bash
# Install CLI: https://docs.turso.tech/cli/installation
turso auth login
turso db create scorelive
turso db show scorelive --url
turso db tokens create scorelive
```

Set on the Vercel project `scorelive` (Production + Preview):

| Variable | Notes |
| --- | --- |
| `TURSO_DATABASE_URL` | `libsql://…` URL from `turso db show` |
| `TURSO_AUTH_TOKEN` | Token from `turso db tokens create` |
| `TURNYFLY_SESSION_SECRET` | **Required in production** (min 32 chars). Fail-closed if missing. |
| `DEMO_ADMIN_ENABLED` | Keep unset/`false` in production. |
| `NEXT_PUBLIC_SITE_URL` | `https://scorelive-app.vercel.app` |
| `RESEND_API_KEY` | Optional. With a from address, password-reset emails go via Resend. Unset means email recovery is disabled. |
| `RESEND_FROM_EMAIL` | Preferred from address (e.g. `ScoreLive <noreply@…>`). Aliases: `RESEND_FROM`, `EMAIL_FROM`. |

```bash
printf '%s' "$TURSO_DATABASE_URL" | npx vercel env add TURSO_DATABASE_URL production --scope esmobgs-projects --project scorelive
printf '%s' "$TURSO_AUTH_TOKEN" | npx vercel env add TURSO_AUTH_TOKEN production --scope esmobgs-projects --project scorelive
npx vercel deploy --prod --yes --scope esmobgs-projects --project scorelive
```

Schema is applied automatically on first API use (`ensureSchema`).

### Password-reset email (Resend)

Verify a sending domain in Resend, then set the variables in the
ScoreLive Vercel project. Keep the key out of Git and chat.

| Variable | Purpose |
| --- | --- |
| `RESEND_API_KEY` | Resend key restricted to sending for the approved domain |
| `RESEND_FROM_EMAIL` | A verified from address (aliases: `RESEND_FROM`, `EMAIL_FROM`) |
| `NEXT_PUBLIC_SITE_URL` | Canonical HTTPS site origin used in email links |

Without these settings, the request returns the same generic response but
does not send an email. Accounts without a recovery email cannot use email
recovery. Only a hashed token is stored; reset links and recipient details
are not written to server logs. After setup, confirm delivery and single use
with a test organizer account and inbox you control.

### Demo admin (local / e2e only)

| Field | Value |
| --- | --- |
| Username | `admin` |
| Password | `turnyfly-demo` |

Built-in demo admin is **enabled in local development** and **disabled on production** unless `DEMO_ADMIN_ENABLED=true`. Prefer registering at `/register` for shared demos.

## Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Start production server |
| `npm run lint` | ESLint |
| `npm run test` | Domain + DB + auth unit tests (Vitest) |
| `npm run test:e2e` | Playwright smoke tests |

## Features in this slice

- Discover home with demo tournaments + how-it-works / CTA sections
- Content pages: About, How it works, FAQ, Privacy, Terms
- Organizer flow: register/login (Turso users + revocable sessions), forgot/reset password, create tournament (DB), add teams, generate fixtures, enter scores
- Owner ACL on tournament PATCH/DELETE APIs (scores only via owner PATCH)
- Durable auth rate limits + `GET /api/health`
- Password reset tokens in Turso; Resend email when configured, otherwise server-log fallback
- Formats: groups, knockout, groups → knockout, league, **Swiss** (pairing by points, no rematches, bye, Buchholz)
- Favorites for logged-in users in Turso; guests keep localStorage + cookie sync
- Dark / light theme toggle (localStorage + `prefers-color-scheme`)
- Social footer + share controls + Open Graph / Twitter meta
- Security headers (CSP, frame denial, nosniff, referrer, permissions)
- Mobile-friendly header, scrollable tables, AAA contrast tokens in both themes

## Ops checklist (production)

| Item | Where |
| --- | --- |
| App + DB health | `GET /api/health` → `{ ok, db: "turso"\|"local"\|"down" }` |
| Request / error logs | Vercel project `scorelive` → Logs |
| Database console | [Turso dashboard](https://turso.tech) for the `scorelive` DB |
| Session revoke | Logout clears cookie **and** marks the `sessions` row revoked |
| Auth abuse | Turso `auth_rate_limits` — 10 login/register attempts per IP per minute |

### Env checklist (Vercel Production)

- `TURNYFLY_SESSION_SECRET` (min 32 chars; fail-closed)
- `TURSO_DATABASE_URL` (`libsql://…`)
- `TURSO_AUTH_TOKEN`
- `NEXT_PUBLIC_SITE_URL` (`https://scorelive-app.vercel.app`)
- `DEMO_ADMIN_ENABLED` unset / `false`
- `RESEND_API_KEY` + `RESEND_FROM_EMAIL` (or `RESEND_FROM` / `EMAIL_FROM`) — optional; unset means email recovery is disabled

### Backup / restore (Turso)

1. In Turso dashboard or CLI, create a dump/snapshot of the production DB (`turso db shell scorelive .dump > scorelive-backup.sql` or platform dump).
2. Store the dump outside the app (encrypted object storage / secure disk).
3. To restore: create a new DB (or wipe), apply the dump, then point `TURSO_DATABASE_URL` / token at the restored DB and redeploy if the URL changed.
4. After restore, smoke-check `/api/health`, register/login, and an owned tournament PATCH.

Schema auto-migrates on first API use (`ensureSchema`) for new tables (`sessions`, `auth_rate_limits`).

## Before a live event

- Run `npm run lint`, `npm test`, `npm run build`, and `npm run test:e2e`. The browser suite includes a registered organizer and a separate guest following two score updates.
- In a staging deployment, create a small trial tournament, generate fixtures, enter scores, and confirm the results update in an independent browser. After the first score, the organizer screen locks roster changes and fixture regeneration to protect recorded results.
- Verify `/api/health` reports `db: "turso"` on the production URL. Confirm a password reset email actually arrives for a test organizer if self-service recovery is offered.
- Test the organizer and public match views with a keyboard and a screen reader before relying on them at an event.

## Venue and stream scoreboard

Open any public tournament and choose **Отвори табло / Open scoreboard**. The board shows up to three completed and three upcoming fixtures in schedule order, not a match-in-progress indicator. A loss of connectivity keeps the last received scores visible and marks the view as stale until it reconnects. Seed demos use fixed data and are labeled as such.

For a TV or projector, use the board's **Full screen** button. For Streamlabs Desktop, paste **Streamlabs Browser Source URL** into a Browser Source and start with 1920 × 1080. The URL uses `?mode=stream` to hide the controls, with optional `&lang=en`. The QR code is generated locally by ScoreLive and links viewers to the public tournament page.

## Out of scope

OAuth, payments, accelerated/Dutch Swiss variants, automatic migration of every old localStorage tournament, referee assignment, drag-drop scheduler, native apps. (Password reset is in scope: email via Resend when configured, otherwise server-log delivery.)

## License

MIT — see [LICENSE](./LICENSE).

## Accessibility

See [ACCESSIBILITY.md](./ACCESSIBILITY.md).
