# GAME INDUSTRY ATLAS — web application

This is the first runnable UI scaffold. It contains the dashboard shell, responsive navigation, global section search, overview screen and explicit empty states for planned modules.

## Requirements

- Node.js 20.9 or newer (Node 22 LTS is recommended).
- npm 10 or newer.

## Setup

From the repository root:

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Scripts

```bash
npm run lint
npm run typecheck
npm run build
```

## Current limitations

- No database or live data connectors are configured.
- Overview metrics intentionally display `—` until verified records exist.
- The world-map panel is an illustrative placeholder, not a live geographic map.
- Directory and intelligence modules have explicit empty states.
- Authentication, administration, map tiles, ingestion workers and source integrations are later milestones.

Do not replace empty states with invented company, game, sales, award, location or financial data.
