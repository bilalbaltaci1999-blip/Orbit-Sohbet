-- Migration 030: Soft-delete protection columns for users, servers, channels, messages, and DMs
-- Gercek veri silmeyi onlemek icin yumusak silme (soft delete) alanlari

ALTER TABLE users ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN deleted_at TEXT;
ALTER TABLE users ADD COLUMN deleted_by TEXT;

ALTER TABLE servers ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;
ALTER TABLE servers ADD COLUMN deleted_at TEXT;
ALTER TABLE servers ADD COLUMN deleted_by TEXT;

ALTER TABLE channels ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;
ALTER TABLE channels ADD COLUMN deleted_at TEXT;
ALTER TABLE channels ADD COLUMN deleted_by TEXT;

ALTER TABLE messages ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;
ALTER TABLE messages ADD COLUMN deleted_by TEXT;

ALTER TABLE direct_messages ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;
ALTER TABLE direct_messages ADD COLUMN deleted_by TEXT;

UPDATE messages SET deleted = 1 WHERE deleted_at IS NOT NULL AND deleted = 0;
UPDATE direct_messages SET deleted = 1 WHERE deleted_at IS NOT NULL AND deleted = 0;
