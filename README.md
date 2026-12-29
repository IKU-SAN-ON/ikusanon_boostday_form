# ikusanon_boostday_form

Next.js + Prisma application for collecting and viewing Boost Day availability data.

## Table of Contents

- [Versions](#versions)
- [Quick Start](#quick-start)
- [Documentation](#documentation)
- [File Structure](#file-structure)
- [Browser Support](#browser-support)
- [Resources](#resources)
- [Reporting Issues](#reporting-issues)
- [FAQs](#faqs)
- [Licensing](#licensing)
- [Useful Links](#useful-links)

## Versions

- App: `0.1.0`
- Node.js: `>=20` (recommended)
- Package manager: `pnpm@10.30.1`
- Next.js: `16.1.6`
- React: `19.2.3`
- Prisma: `7.4.1`
- PostgreSQL: `15+` (Docker compose uses `postgres:15`)

## Quick Start

### 1) Install dependencies

```bash
pnpm install
```

### 2) Create environment file

Create `.env` in the project root (do not commit this file):

```env
DATABASE_URL=postgresql://...
POSTGRES_USER=<your_postgres_user>
POSTGRES_PASSWORD=<your_postgres_password>
POSTGRES_DB=<your_postgres_db>

# Admin dashboard authentication
BETTER_AUTH_SECRET=<random secret, at least 32 characters>
BETTER_AUTH_URL=http://localhost:3000
DISCORD_CLIENT_ID=<Discord OAuth2 client ID>
DISCORD_CLIENT_SECRET=<Discord OAuth2 client secret>
DISCORD_GUILD_ID=<Discord server ID>
DISCORD_ADMIN_ROLE_IDS=<comma-separated Discord role IDs>
```

The admin channel picker also calls the private bot API through the web server:

```env
BOT_API_URL=http://bot-api:8001
BOT_API_KEY=<shared secret shared with bot-api>
```

Register this redirect URL in the Discord Developer Portal:

```text
<BETTER_AUTH_URL>/api/auth/callback/discord
```

A `.env.example` has been attached for reference.

### 3) Generate Prisma client and run migrations

```bash
pnpm prisma generate
pnpm prisma migrate dev # for development purpose
```

### 4) Start development server

```bash
pnpm run dev
```

Open: `http://localhost:3000`

### Optional: Run with Docker Compose

```bash
docker compose up --build
```

## Documentation

### Main Routes

- `GET /` — landing page
- `GET /input/[token]` — input page
- `GET /login` — admin login with Discord OAuth
- `GET /admin` — protected admin dashboard shell
- `GET /team-courses/propose/[token]` — member team-course proposal pages

### API Endpoints

Public endpoints

- `POST /api/v1/submit` — submit selected dates using token

Internal endpoints

- `GET|POST /api/auth/[...all]` — Better Auth endpoints (Discord OAuth and sessions)
- `GET /api/v1/admin/discord/channels` — admin-protected proxy to the private bot API
- `GET /api/v1/team-courses/available` — token-protected member course list
- `GET|PUT /api/v1/team-courses/[id]/proposal[/topic|/songs]` — token-protected proposals
- `GET /api/v1/team-courses/songs/search` — token-protected canonical song search
- `/api/v1/admin/team-courses/...` — admin-protected course management
- `POST /api/v1/internal/team-courses/tick` — worker-protected team-course tick; blocked externally by Nginx
- `POST /api/v1/internal/auth/tokengen` — generate token for a user (internal)
- `GET /api/v1/internal/boostday/viewall?year=<yyyy>&month=<1-12>` — fetch all users' dates for a month (internal)
- `GET /api/v1/internal/boostday/viewuser?userId=<id>&year=<yyyy>&month=<1-12>` — fetch one user’s dates (internal)

### Data Model (Prisma)

- `tokenSessions` table
  - `id`, `token`, `userId`, `expiresAt`
- `availabilities` table
  - `id`, `userId`, `date`, `createdAt`
- Better Auth tables: `user`, `session`, `account`, `verification`

View `prisma/schema.prisma` for details.

## File Structure

```text
.
├─ prisma/
│  ├─ schema.prisma
│  └─ migrations/
├─ public/
│  └─ images/
├─ src/
│  ├─ app/
│  │  ├─ api/v1/
│  │  │  ├─ internal/
│  │  │  │  ├─ auth/tokengen/route.ts
│  │  │  │  └─ boostday/
│  │  │  │     ├─ viewall/route.ts
│  │  │  │     └─ viewuser/route.ts
│  │  │  └─ submit/route.ts
│  │  ├─ input/
│  │  │  ├─ page.tsx
│  │  │  └─ [token]/
│  │  │     ├─ page.tsx
│  │  │     └─ InputPageClientSide.tsx
│  │  ├─ layout.tsx
│  │  └─ page.tsx
│  ├─ components/
│  ├─ generated/prisma/
│  ├─ lib/
│  ├─ services/
│  └─ stores/
├─ docker-compose.yml
├─ Dockerfile
├─ next.config.ts
└─ package.json
```

## Browser Support

This project uses the following browser target from `package.json`:

- `> 1%`

For best compatibility, use current stable versions of:

- Chrome
- Edge
- Firefox
- Safari

## Resources

- Framework: Next.js App Router
- ORM: Prisma
- Database: PostgreSQL
- Validation: Zod
- State management: Zustand
- Date UI: react-day-picker
- Styling: Tailwind CSS + daisyUI

## Reporting Issues

When reporting an issue, include:

- Steps to reproduce
- Expected behavior
- Actual behavior
- Error logs (with secrets redacted)
- Environment details (OS, Node.js version, browser)

Please never paste secrets (for example: full database URLs, tokens, or passwords) into issues.

## FAQs

### Q: Where should I put environment variables?

In a local `.env` file in the project root.

### Q: I changed `schema.prisma`. What should I run?

Run Prisma commands to generate client and apply migrations.

### Q: Which endpoints are internal-only?

All routes under `/api/v1/internal/*` are intended for internal use.

## Licensing

No license file is currently included in this repository.

## Useful Links

- Next.js: https://nextjs.org/docs
- Prisma: https://www.prisma.io/docs
- PostgreSQL: https://www.postgresql.org/docs/
- Zod: https://zod.dev/
- Zustand: https://zustand.docs.pmnd.rs/
- Tailwind CSS: https://tailwindcss.com/docs
- daisyUI: https://daisyui.com/docs/intro/
