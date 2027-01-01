# Canada Finance Daily

**Website:** https://technofront.org

Canada Finance Daily is a bilingual English/French financial information dashboard covering Canada and the United States.

## Features
- Daily-updated public banking, mortgage, savings and economic indicators.
- Canada and U.S. market filters.
- English and French editions.
- Source and observation date on every published indicator.
- Daily data-movement selection with threshold and weighted scoring.
- Rotating educational money lesson when no sufficiently recent data movement qualifies.
- Cloudflare Worker API and D1 historical observations.

## Project files
- docs/index.html — English dashboard.
- docs/fr/index.html — French dashboard.
- cloudflare/country-router.js — Cloudflare Worker and data-selection engine.
- wrangler.toml — existing Cloudflare Worker route and D1 binding.
- cloudflare/README.md — data sources, algorithm and deployment notes.

## Data sources
- Bank of Canada Valet API: https://www.bankofcanada.ca/valet/docs
- Federal Reserve Economic Data (FRED): https://fred.stlouisfed.org/
- Freddie Mac Primary Mortgage Market Survey: https://www.freddiemac.com/pmms

The dashboard shows public benchmarks, not personalized offers or financial advice. Check each source's observation date and the source notes before interpreting a value.

## Deploy
The existing site is published from the docs directory. The Cloudflare Worker route already attached to technofront.org is retained in the configuration.

To update that Worker, from the repository root:

```bash
npm install
npx wrangler login
npx wrangler deploy
```

The D1 binding reuses the existing stockpilot-visitor-counter database and adds finance tables without dropping existing data. Full instructions are in cloudflare/README.md.