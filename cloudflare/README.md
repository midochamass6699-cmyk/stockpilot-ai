# Canada Finance Daily — Cloudflare Worker

The existing Cloudflare Worker name and domain route are intentionally retained so the current technofront.org/* route can be updated in place.

## What this Worker does
- Serves the new Canada Finance Daily pages from the existing static-site origin.
- Provides a read-only GET /api/dashboard endpoint and GET /api/health.
- Collects Bank of Canada Valet and U.S. FRED observations.
- Stores dated history in new finance_observations and finance_refresh_runs tables in the existing D1 database.
- Runs a scheduled collection once daily at 22:00 UTC.
- Returns HTTP 410 for retired TechnoFront/StockPilot paths so old pages are not left visible.

## Data sources

### Canada — Bank of Canada Valet API
No API key is needed for the public Valet API. Series currently collected:
- V39079 — target for the overnight rate.
- V80691311 — typical major-bank prime rate.
- V80691333, V80691334, V80691335 — typical posted 1-, 3- and 5-year conventional mortgage rates.
- V80691339, V80691340, V80691341 — typical posted 1-, 3- and 5-year GIC rates.
- V80691337 — daily-interest savings rate for balances over CAD $100,000.
- V80691338 — non-chequable savings deposit rate.
- FXUSDCAD — daily average USD/CAD exchange rate.

Bank of Canada posted-rate series are benchmarks drawn from major-bank posted rates, not personalized customer offers. The savings series has specific balance/deposit conditions and must not be described as a general high-interest savings offer.
Source: https://www.bankofcanada.ca/valet/docs

### United States — FRED
The Worker downloads public CSV series:
- DFF — effective federal funds rate.
- DPRIME — bank prime loan rate.
- DGS10 — 10-year Treasury constant-maturity yield.
- MORTGAGE30US — Freddie Mac 30-year fixed mortgage weekly average.
- MORTGAGE15US — Freddie Mac 15-year fixed mortgage weekly average.

Freddie Mac PMMS figures are weekly survey averages, not personal mortgage quotes.
Source: https://fred.stlouisfed.org/

## Daily selection algorithm
1. Fetch each public source and validate the observation date and numeric value.
2. Upsert all valid dated observations into D1. Previous observations are retained.
3. Compare the latest observation with the previous observation for the same series.
4. Apply a per-series movement threshold and weight.
5. Only feature sufficiently recent observations; weekly series are not presented as daily updates.
6. Select the highest-scoring meaningful movement. If none qualifies, publish the date-rotating bilingual money lesson.
7. Always show the source and observation date. If a source does not publish on a given day, the last available observation remains labelled with its actual date.

No missing figures are estimated or fabricated.

## Update the existing Worker
From the repository root, run:

```bash
npm install
npx wrangler login
npx wrangler deploy
```

The Worker name, existing route, D1 binding, database name and database ID are retained in wrangler.toml. This updates the existing stockpilot-country-router Worker rather than creating a second route.

The Worker creates the two finance tables using CREATE TABLE IF NOT EXISTS. It does not drop or reset the existing visitor counter, blog tables, or other D1 data.

After deployment, verify:
- https://technofront.org/api/health
- https://technofront.org/api/dashboard
- https://technofront.org/
- https://technofront.org/fr/

The cron schedule is 22:00 UTC daily (5 p.m. Eastern during standard time, 6 p.m. Eastern during daylight time).

## Compliance and display notes
- Preserve Bank of Canada attribution and link to the original source and terms.
- FRED identifies the original series source; link to the specific FRED series.
- The dashboard is educational and informational. It does not provide personal financial advice, loan eligibility decisions, rate guarantees, or lender approvals.
- The Bank of Canada exchange-rate average is indicative and not a customer transaction quote.
- A bank's posted mortgage rate and a Freddie Mac weekly average are not equivalent to an offer an individual will receive.
- The savings benchmark for balances over CAD $100,000 must retain that condition wherever it is displayed.
- This initial release contains no affiliate links or affiliate conversion features.