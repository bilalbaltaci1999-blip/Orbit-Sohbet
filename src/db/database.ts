import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

let dbInstance: Database.Database | null = null;
let activeDbPath: string | null = null;

function resolveProjectRoot(): string {
  const cwdPkg = path.resolve(process.cwd(), 'package.json');
  if (fs.existsSync(cwdPkg)) {
    return process.cwd();
  }
  if (typeof import.meta.dirname === 'string') {
    const candidate = path.resolve(import.meta.dirname, '../..');
    if (fs.existsSync(path.join(candidate, 'package.json'))) {
      return candidate;
    }
  }
  return process.cwd();
}

function hasReadableDbState(filePath: string): boolean {
  if (!fs.existsSync(filePath)) return false;
  try {
    const stat = fs.statSync(filePath);
    if (stat.size > 0) return true;
    const walPath = `${filePath}-wal`;
    return fs.existsSync(walPath) && fs.statSync(walPath).size > 0;
  } catch {
    return false;
  }
}

export function resolveDbPath(customPath?: string): string {
  if (customPath) return customPath;

  const projectRoot = resolveProjectRoot();
  const rootDataPath = path.resolve(projectRoot, 'data.db');
  const dataOrbitPath = path.resolve(projectRoot, 'data/orbit.db');
  const envPath = process.env.DB_PATH?.trim();

  if (envPath) {
    if (envPath === ':memory:') return ':memory:';
    const resolvedEnv = path.isAbsolute(envPath) ? envPath : path.resolve(projectRoot, envPath);
    // Prevent accidental split-brain when DB_PATH points to an uninitialized file while root data.db holds production data
    if (!hasReadableDbState(resolvedEnv) && hasReadableDbState(rootDataPath)) {
      console.warn(
        `[ORBIT DB] DB_PATH (${resolvedEnv}) boş veya bulunamadı; mevcut veri kaybını önlemek için root data.db kullanılıyor.`
      );
      return rootDataPath;
    }
    return resolvedEnv;
  }

  if (hasReadableDbState(dataOrbitPath)) {
    return dataOrbitPath;
  }
  if (hasReadableDbState(rootDataPath)) {
    return rootDataPath;
  }
  return dataOrbitPath;
}

export function getActiveDbPath(): string | null {
  return activeDbPath;
}

export function checkpointDb(
  db: Database.Database,
  mode: 'PASSIVE' | 'FULL' | 'RESTART' | 'TRUNCATE' = 'PASSIVE'
): void {
  try {
    if (!db.open || db.memory) return;
    db.pragma(`wal_checkpoint(${mode})`);
  } catch {
    // Ignore transient busy errors during passive checkpoints
  }
}

export interface BackupInfo {
  fileName: string;
  filePath: string;
  sizeBytes: number;
  createdAt: string;
}

export interface BackupVerificationResult {
  fileName: string;
  filePath: string;
  sizeBytes: number;
  integrityOk: boolean;
  counts: {
    users: number;
    servers: number;
    channels: number;
    roles: number;
  };
  createdAt: string;
}

export function getBackupDir(dbPathOverride?: string | null): string {
  const projectRoot = resolveProjectRoot();
  const basePath = dbPathOverride || activeDbPath;
  if (basePath && basePath !== ':memory:') {
    const dir = path.dirname(basePath);
    return path.basename(dir) === 'data'
      ? path.join(dir, 'backups')
      : path.resolve(projectRoot, 'data/backups');
  }
  return path.resolve(projectRoot, 'data/backups');
}

export function listBackups(backupDirOverride?: string): BackupInfo[] {
  const dir = backupDirOverride || getBackupDir();
  if (!fs.existsSync(dir)) return [];
  const entries = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith('orbit-backup-') && f.endsWith('.db'))
    .map((fileName) => {
      const filePath = path.join(dir, fileName);
      const stat = fs.statSync(filePath);
      return {
        fileName,
        filePath,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return entries;
}

export async function createSafeBackup(
  db: Database.Database,
  backupDirOverride?: string,
  maxBackups = 10
): Promise<BackupVerificationResult> {
  if (!db.open) {
    throw new Error('Veritabanı bağlantısı kapalı olduğu için yedek alınamıyor.');
  }
  const dir = backupDirOverride || getBackupDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // Flush committed WAL pages completely into the main DB file before hot backup
  checkpointDb(db, 'TRUNCATE');

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `orbit-backup-${stamp}.db`;
  const destPath = path.join(dir, fileName);

  await db.backup(destPath);

  // Verify the written backup file read-only without mutating production DB
  const verifyDb = new Database(destPath, { readonly: true });
  try {
    const quickCheck = verifyDb.pragma('quick_check', { simple: true }) as string;
    const integrityOk = quickCheck === 'ok';
    const users = (verifyDb.prepare(`SELECT COUNT(*) as cnt FROM users`).get() as { cnt: number }).cnt;
    const servers = (verifyDb.prepare(`SELECT COUNT(*) as cnt FROM servers`).get() as { cnt: number }).cnt;
    const channels = (verifyDb.prepare(`SELECT COUNT(*) as cnt FROM channels`).get() as { cnt: number }).cnt;
    const roles = (verifyDb.prepare(`SELECT COUNT(*) as cnt FROM roles`).get() as { cnt: number }).cnt;
    const stat = fs.statSync(destPath);

    // Prune older automatic snapshots cleanly
    if (maxBackups > 0) {
      const all = listBackups(dir);
      for (const old of all.slice(maxBackups)) {
        try {
          fs.unlinkSync(old.filePath);
        } catch {
          // Ignore prune failure
        }
      }
    }

    return {
      fileName,
      filePath: destPath,
      sizeBytes: stat.size,
      integrityOk,
      counts: { users, servers, channels, roles },
      createdAt: stat.mtime.toISOString(),
    };
  } finally {
    verifyDb.close();
  }
}

export function getDb(customPath?: string): Database.Database {
  if (dbInstance && !customPath) {
    return dbInstance;
  }

  const dbPath = resolveDbPath(customPath);
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  runMigrations(db);
  checkpointDb(db, 'TRUNCATE');

  if (!customPath) {
    dbInstance = db;
    activeDbPath = dbPath;
  }
  return db;
}

export function closeDb(): void {
  if (dbInstance) {
    checkpointDb(dbInstance, 'TRUNCATE');
    dbInstance.close();
    dbInstance = null;
    activeDbPath = null;
  }
}

const REQUIRED_SCHEMA_COLUMNS: Record<string, Array<{ name: string; definition: string }>> = {
  users: [
    { name: 'google_id', definition: 'TEXT' },
    { name: 'is_disabled', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'disabled_at', definition: 'TEXT' },
    { name: 'email_verify_gate_code', definition: 'TEXT' },
    { name: 'email_verify_gate_expires_at', definition: 'TEXT' },
    { name: 'email_verify_gate_verified_until', definition: 'TEXT' },
    { name: 'two_factor_backup_codes_encrypted', definition: 'TEXT' },
    { name: 'sync_email_hash', definition: 'TEXT' },
    { name: 'deleted', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'deleted_at', definition: 'TEXT' },
    { name: 'deleted_by', definition: 'TEXT' },
  ],
  profiles: [
    { name: 'banner_color', definition: "TEXT NOT NULL DEFAULT '#4F46E5'" },
    { name: 'avatar_frame', definition: "TEXT NOT NULL DEFAULT 'none'" },
    { name: 'pronouns', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'website_url', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'activity_type', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'activity_text', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'featured_badge', definition: 'TEXT' },
    { name: 'banner_url', definition: 'TEXT' },
    { name: 'banner_preset', definition: "TEXT NOT NULL DEFAULT 'none'" },
    { name: 'stripe_customer_id', definition: 'TEXT' },
    { name: 'stripe_subscription_id', definition: 'TEXT' },
    { name: 'showcase_badges_json', definition: "TEXT NOT NULL DEFAULT '[]'" },
    { name: 'showcase_achievements_json', definition: "TEXT NOT NULL DEFAULT '[]'" },
    { name: 'profile_theme_color', definition: "TEXT NOT NULL DEFAULT '#7C3AED'" },
    { name: 'unlocked_cosmetics_json', definition: "TEXT NOT NULL DEFAULT '[]'" },
    { name: 'listening_json', definition: 'TEXT' },
    { name: 'display_name_style', definition: "TEXT NOT NULL DEFAULT 'default'" },
    { name: 'nameplate_style', definition: "TEXT NOT NULL DEFAULT 'none'" },
    { name: 'card_frame_style', definition: "TEXT NOT NULL DEFAULT 'none'" },
    { name: 'featured_server_id', definition: 'TEXT' },
    { name: 'client_updated_at_ms', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'equipped_title', definition: "TEXT NOT NULL DEFAULT 'none'" },
    { name: 'equipped_chat_effect', definition: "TEXT NOT NULL DEFAULT 'none'" },
    { name: 'equipped_profile_bg', definition: "TEXT NOT NULL DEFAULT 'none'" },
    { name: 'equipped_animation', definition: "TEXT NOT NULL DEFAULT 'none'" },
    { name: 'equipped_server_theme', definition: "TEXT NOT NULL DEFAULT 'cosmic'" },
  ],
  user_settings: [
    { name: 'chat_theme', definition: "TEXT NOT NULL DEFAULT 'cosmic'" },
    { name: 'bubble_style', definition: "TEXT NOT NULL DEFAULT 'modern'" },
    { name: 'autoplay_animations', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'profile_visit_visibility', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'activity_visibility', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'pinned_friend_ids_json', definition: "TEXT NOT NULL DEFAULT '[]'" },
    { name: 'sensitive_media_filter', definition: "TEXT NOT NULL DEFAULT 'blur'" },
    { name: 'link_previews_enabled', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'message_requests_enabled', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'analytics_opt_in', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'personalize_experience', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'sync_appearance_across_sessions', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'dm_list_preview_mode', definition: "TEXT NOT NULL DEFAULT 'all'" },
    { name: 'show_games_in_autocomplete', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'show_favorites_server', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'dm_list_activity_cards', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'show_embed_images', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'show_uploaded_media', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'show_media_alt_text', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'save_camera_uploads_to_device', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'video_upload_quality', definition: "TEXT NOT NULL DEFAULT 'standard'" },
    { name: 'data_saver_mode', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'show_reactions', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'convert_emoticons', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'emoji_autocomplete', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'spoiler_display_mode', definition: "TEXT NOT NULL DEFAULT 'on_click'" },
    { name: 'stickers_in_autocomplete', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'swipe_right_to_reply', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'double_tap_to_react', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'double_tap_emoji', definition: "TEXT NOT NULL DEFAULT '❤️'" },
    { name: 'sync_chat_across_sessions', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'client_updated_at_ms', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  servers: [
    { name: 'banner_url', definition: 'TEXT' },
    { name: 'accent_color', definition: "TEXT NOT NULL DEFAULT '#7C3AED'" },
    { name: 'theme_preset', definition: "TEXT NOT NULL DEFAULT 'cosmic'" },
    { name: 'category', definition: "TEXT NOT NULL DEFAULT 'general'" },
    { name: 'custom_badge_label', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'custom_badge_color', definition: "TEXT NOT NULL DEFAULT '#A855F7'" },
    { name: 'custom_badge_icon', definition: "TEXT NOT NULL DEFAULT 'sparkles'" },
    { name: 'invites_paused', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'raid_protection', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'require_verified_email', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'rules_channel_id', definition: 'TEXT' },
    { name: 'updates_channel_id', definition: 'TEXT' },
    { name: 'official_badge_key', definition: "TEXT NOT NULL DEFAULT 'none'" },
    { name: 'is_suspended', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'suspended_reason', definition: 'TEXT' },
    { name: 'deleted', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'deleted_at', definition: 'TEXT' },
    { name: 'deleted_by', definition: 'TEXT' },
  ],
  server_members: [
    { name: 'server_pronouns', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'server_bio', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'server_avatar_frame', definition: "TEXT NOT NULL DEFAULT 'inherit'" },
    { name: 'server_profile_effect', definition: "TEXT NOT NULL DEFAULT 'inherit'" },
    { name: 'server_nameplate_style', definition: "TEXT NOT NULL DEFAULT 'inherit'" },
    { name: 'server_display_name_style', definition: "TEXT NOT NULL DEFAULT 'inherit'" },
    { name: 'server_card_frame_style', definition: "TEXT NOT NULL DEFAULT 'inherit'" },
  ],
  server_notification_prefs: [
    { name: 'show_all_channels', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'hide_muted_channels', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'allow_server_dms', definition: 'INTEGER NOT NULL DEFAULT 1' },
    { name: 'allow_message_requests', definition: 'INTEGER NOT NULL DEFAULT 1' },
  ],
  channels: [
    { name: 'is_stage', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'deleted', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'deleted_at', definition: 'TEXT' },
    { name: 'deleted_by', definition: 'TEXT' },
  ],
  roles: [
    { name: 'hoist', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'mentionable', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'icon', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'description', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'is_booster_role', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  voice_sessions: [
    { name: 'hand_raised', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'is_speaker', definition: 'INTEGER NOT NULL DEFAULT 1' },
  ],
  voice_music_queue: [
    { name: 'artist', definition: "TEXT NOT NULL DEFAULT ''" },
    { name: 'cover_url', definition: 'TEXT' },
    { name: 'request_status', definition: "TEXT NOT NULL DEFAULT 'approved'" },
    { name: 'duration_sec', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'provider', definition: "TEXT NOT NULL DEFAULT 'audio'" },
    { name: 'media_kind', definition: "TEXT NOT NULL DEFAULT 'audio'" },
    { name: 'external_id', definition: "TEXT NOT NULL DEFAULT ''" },
  ],
  messages: [
    { name: 'thread_id', definition: 'TEXT' },
    { name: 'forwarded_from_json', definition: 'TEXT' },
    { name: 'deleted', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'deleted_by', definition: 'TEXT' },
  ],
  direct_messages: [
    { name: 'forwarded_from_json', definition: 'TEXT' },
    { name: 'deleted', definition: 'INTEGER NOT NULL DEFAULT 0' },
    { name: 'deleted_by', definition: 'TEXT' },
  ],
  read_receipts: [{ name: 'last_read_message_id', definition: 'TEXT' }],
  quest_definitions: [
    { name: 'difficulty', definition: "TEXT NOT NULL DEFAULT 'easy'" },
    { name: 'reward_orbs', definition: 'INTEGER NOT NULL DEFAULT 25' },
    { name: 'expires_at', definition: 'TEXT' },
    { name: 'sort_order', definition: 'INTEGER NOT NULL DEFAULT 100' },
    { name: 'requires_start', definition: 'INTEGER NOT NULL DEFAULT 0' },
  ],
  user_quests: [{ name: 'started_at', definition: 'TEXT' }],
};

export function ensureRequiredSchemaColumns(db: Database.Database): void {
  const tableExistsStmt = db.prepare(
    `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`
  );

  const repairTx = db.transaction(() => {
    for (const [table, columns] of Object.entries(REQUIRED_SCHEMA_COLUMNS)) {
      if (!tableExistsStmt.get(table)) continue;
      const existingRows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
      const existingNames = new Set(existingRows.map((c) => c.name));
      for (const col of columns) {
        if (!existingNames.has(col.name)) {
          db.exec(`ALTER TABLE ${table} ADD COLUMN ${col.name} ${col.definition}`);
          existingNames.add(col.name);
        }
      }
    }
  });

  repairTx();
}

export function runMigrations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      name TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const projectRoot = resolveProjectRoot();
  const migrationsDir = path.resolve(projectRoot, 'src/db/migrations');
  if (fs.existsSync(migrationsDir)) {
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    const appliedStmt = db.prepare('SELECT 1 FROM _migrations WHERE name = ?');
    const insertStmt = db.prepare('INSERT INTO _migrations (name) VALUES (?)');

    for (const file of files) {
      const alreadyApplied = appliedStmt.get(file);
      if (!alreadyApplied) {
        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
        const migrateTx = db.transaction(() => {
          db.exec(sql);
          insertStmt.run(file);
        });
        migrateTx();
      }
    }
  }

  ensureRequiredSchemaColumns(db);
}
