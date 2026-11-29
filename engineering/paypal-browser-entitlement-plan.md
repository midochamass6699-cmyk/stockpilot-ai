# PayPal browser-specific notification entitlement — implementation plan

Status: design only; not deployed.

## Existing production components to preserve

- Cloudflare Worker: `stockpilot-country-router`
- Route: `technofront.org/*`
- Existing D1 binding: `VISITOR_DB` → `stockpilot-visitor-counter`
- Existing visitor tables: `visitor_counter`, `visitor_sequence`, and `visitors`
- Existing OneSignal app and service worker must remain unchanged.
- Existing OneSignal subscribers remain free; the new one-time CAD $4.99 offer applies only to new eligible opt-ins after the feature is launched.

## Intended customer flow

1. Customer clicks the new paid-alert offer on TechnoFront.
2. Worker creates a short-lived pending checkout record and sets a random, Secure, HttpOnly, SameSite=Lax browser cookie.
3. Worker redirects the customer to the existing PayPal payment link.
4. PayPal returns the customer to `/payment-return`.
5. Worker verifies the transaction directly with PayPal before granting anything. URL query parameters alone are never proof of payment.
6. Worker checks completed status, exact amount (4.99), currency (CAD), expected merchant identity, transaction uniqueness, and the pending browser session.
7. Only then does it create a browser-scoped entitlement and show the required payment confirmation/receipt message.
8. The customer separately grants browser notification permission through the existing OneSignal SDK. Payment never forces browser permission.

## Verification design and limitations

- PayPal's Canadian Pay Links help page says PDT is supported when Auto-Return is enabled.
- PDT is a legacy mechanism. Treat it as a candidate for the existing hosted link, not as the only production-grade signal until verified in a real Sandbox test and confirmed for this exact account/link.
- A PDT return is verified server-to-server using the `tx` value and the private PDT identity token. The token must be stored only as a Cloudflare Worker secret and must never appear in source control, browser JavaScript, logs, or chat.
- A successful PDT response must be parsed and validated server-side. Require `payment_status=Completed`, `mc_gross=4.99`, `mc_currency=CAD`, the expected receiver/merchant identifier, and a unique `txn_id`.
- A browser cookie associates the returning browser with the pending checkout. A return without a valid pending session must not create an entitlement.
- PayPal Account Optional may allow some buyers to remain on PayPal and choose whether to return. Test this behavior with the current setting and link; a webhook cannot safely associate a payment with a browser unless the payment contains a unique checkout correlation value.
- Webhooks are desirable for independent asynchronous confirmation and refund/reversal handling, but webhook events must be signature-verified and correlated to the pending browser session before granting browser access.
- Never grant access from the browser's query string, a screenshot, a receipt page, or an unverified webhook.

## Proposed D1 tables

Create new tables only; do not alter or reset existing visitor tables:

- `paid_alert_checkout_sessions`: hashed opaque session identifier, created/expiry timestamps, status.
- `paid_alert_payments`: unique PayPal transaction ID, amount, currency, merchant identifier, verification source, status, timestamps.
- `paid_alert_entitlements`: hashed browser entitlement token, payment reference, creation/expiry/revocation timestamps.

Use prepared statements, uniqueness constraints, bounded session expiry, and idempotent processing. Store no card details or PayPal credentials in D1.

## Routes to implement after review

- `POST /api/paid-alerts/start`: create pending session and redirect to the existing hosted PayPal link.
- `GET /payment-return`: verify the PayPal return and associate the completed transaction with the pending browser session.
- `GET /api/paid-alerts/status`: report whether this browser has a verified entitlement.
- Optional webhook route: only after confirming that this specific PayPal payment-link flow emits the expected events and that a secure browser-correlation mechanism exists.

## Required configuration (never commit values)

Cloudflare Worker secrets may eventually include the PDT identity token and, if using REST webhooks, the relevant PayPal API/webhook verification configuration. No secret values belong in GitHub.

## Acceptance tests before production

1. Successful Sandbox payment grants entitlement only to the initiating browser.
2. Cancelled, pending, failed, mismatched amount/currency, wrong merchant, invalid PDT, expired session, and missing-cookie returns grant nothing.
3. Replaying the same transaction cannot grant a second entitlement.
4. A different browser cannot use the first browser's entitlement.
5. Clearing the browser's site data removes its local entitlement, consistent with the agreed no-recovery design.
6. Existing free OneSignal subscribers remain unaffected.
7. Existing visitor counter and country routing continue to work.
8. Refund/reversal handling is tested before enabling live paid access.
9. Production rollout occurs only after explicit review and a successful test deployment.

## Current status

This branch contains planning notes only. No production Worker, D1 schema, PayPal setting, payment link, OneSignal code, or live website button has been changed.
