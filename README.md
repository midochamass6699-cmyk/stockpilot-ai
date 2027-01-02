# TechnoFront — Home Improvement & Smart Living

**Website:** https://technofront.org  
**Audience:** Homeowners in Canada and the United States  
**Languages:** English and French

TechnoFront is a home improvement information and shopping platform. It helps homeowners plan projects, compare materials and understand useful products before buying.

## Main departments
- Kitchen
- Bathroom
- Interior & Flooring
- Garage & Workshop
- Smart Home & Security
- Outdoor Living
- Tools & Materials

The previous CCTV catalogue and technical buying guides are preserved under:
- English: https://technofront.org/smart-home-security/cctv-catalogue/
- French: https://technofront.org/fr/securite-maison-intelligente/

## Site structure
- `docs/index.html` — English home improvement homepage.
- `docs/fr/index.html` — French home improvement homepage.
- `docs/<department>/index.html` — English department landing pages.
- `docs/fr/<department>/index.html` — French department landing pages.
- `docs/smart-home-security/cctv-catalogue/index.html` — preserved English CCTV storefront.
- `docs/fr/securite-maison-intelligente/index.html` — preserved French CCTV storefront.
- `docs/guides/` and `docs/fr/guides/` — existing technical CCTV buying guides.
- `docs/sitemap.xml` — sitemap for the published pages.
- `cloudflare/country-router.js` — Cloudflare Worker request routing and security headers.
- `wrangler.toml` — existing Worker route and D1 binding.

## Affiliate links
Amazon Canada product-search links currently use the existing Canadian tracking ID `contenu00-20`. Amazon US tracking must be configured with the separate US Associates tracking ID before US product links can earn commissions. Never reuse the Canadian ID for Amazon.com.

TechnoFront may earn commissions from qualifying purchases. Recommendations should remain relevant, clearly disclosed and based on useful product information. Always verify current prices, availability, compatibility, product specifications and local building requirements.

## Publish and deploy
The static website is maintained in the `docs` directory. The Cloudflare Worker route is separate from the static files and must allow the department and guide paths.

From the repository root, deploy the Worker with:

```bash
npm install
npx wrangler login
npx wrangler deploy
```

The existing Worker name, route, D1 binding and database are retained. Do not delete or recreate the D1 database.

After publishing, verify:
- https://technofront.org/
- https://technofront.org/fr/
- https://technofront.org/kitchen/
- https://technofront.org/smart-home-security/
- https://technofront.org/smart-home-security/cctv-catalogue/
- https://technofront.org/sitemap.xml

## Editorial principles
- Publish original, useful guides rather than thin keyword pages.
- Distinguish Canadian and US measurements, climate, product availability and code requirements where relevant.
- Do not invent product specifications, prices, reviews or project costs.
- Recommend qualified professionals for regulated or hazardous work.
