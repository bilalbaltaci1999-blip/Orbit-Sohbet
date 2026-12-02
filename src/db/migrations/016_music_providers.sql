-- Migration 016: YouTube & Spotify Metadata Columns for Synchronized Voice Music Queue
ALTER TABLE voice_music_queue ADD COLUMN provider TEXT NOT NULL DEFAULT 'audio';
ALTER TABLE voice_music_queue ADD COLUMN media_kind TEXT NOT NULL DEFAULT 'audio';
ALTER TABLE voice_music_queue ADD COLUMN external_id TEXT NOT NULL DEFAULT '';
