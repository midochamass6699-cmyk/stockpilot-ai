-- PayPal browser-specific notification entitlement tables.
-- REVIEW ONLY: do not execute in production until the full Worker flow is tested.
-- Existing visitor_counter, visitor_sequence, visitors, and _cf_KV tables are untouched.
-- Store only SHA-256 hashes of opaque browser/session tokens, never raw tokens.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS paid_alert_checkout_sessions (
  session_hash TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'expired', 'cancelled', 'rejected')),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  completed_at INTEGER,
  CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_paid_alert_checkout_sessions_expiry
  ON paid_alert_checkout_sessions(status, expires_at);

CREATE TABLE IF NOT EXISTS paid_alert_payments (
  paypal_txn_id TEXT PRIMARY KEY,
  session_hash TEXT NOT NULL UNIQUE,
  amount_cents INTEGER NOT NULL CHECK (amount_cents = 499),
  currency TEXT NOT NULL CHECK (currency = 'CAD'),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('completed', 'refunded', 'reversed')),
  receiver_id TEXT NOT NULL,
  verification_source TEXT NOT NULL CHECK (verification_source IN ('pdt', 'webhook')),
  verified_at INTEGER NOT NULL,
  FOREIGN KEY (session_hash)
    REFERENCES paid_alert_checkout_sessions(session_hash)
);

CREATE TABLE IF NOT EXISTS paid_alert_entitlements (
  entitlement_hash TEXT PRIMARY KEY,
  session_hash TEXT NOT NULL UNIQUE,
  paypal_txn_id TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  revoked_at INTEGER,
  revocation_reason TEXT,
  FOREIGN KEY (session_hash)
    REFERENCES paid_alert_checkout_sessions(session_hash),
  FOREIGN KEY (paypal_txn_id)
    REFERENCES paid_alert_payments(paypal_txn_id),
  CHECK (
    (revoked_at IS NULL AND revocation_reason IS NULL)
    OR
    (revoked_at IS NOT NULL AND revocation_reason IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_paid_alert_entitlements_active
  ON paid_alert_entitlements(revoked_at, created_at);
