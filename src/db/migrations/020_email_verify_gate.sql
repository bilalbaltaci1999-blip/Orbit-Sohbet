-- Migration 020: Current email verification gate before changing email
ALTER TABLE users ADD COLUMN email_verify_gate_code TEXT;
ALTER TABLE users ADD COLUMN email_verify_gate_expires_at TEXT;
ALTER TABLE users ADD COLUMN email_verify_gate_verified_until TEXT;
