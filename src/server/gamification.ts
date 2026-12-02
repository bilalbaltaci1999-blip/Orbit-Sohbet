import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import { ACHIEVEMENT_CATALOG, BADGE_CATALOG, calculateLevelFromXp, type BadgeRarityKey } from '../shared/badges.ts';
import type { AchievementItem, QuestItem, StreakInfo, TaskActionKey, TaskCategoryKey, TaskDifficultyKey } from '../shared/types.ts';
import { creditUserOrbs } from './economy.ts';
import { createNotification } from './helpers.ts';
import type { OrbitRealtimeHub } from './ws.ts';

const xpCooldownMap = new Map<string, number>();

function getUtcDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function getPreviousDateKey(dateKey: string): string {
  const dt = new Date(`${dateKey}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

function getUtcWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function getUtcMonthKey(date = new Date()): string {
  return date.toISOString().slice(0, 7);
}

export function getQuestPeriodKey(questType: string): string {
  if (questType === 'daily') return `daily:${getUtcDateKey()}`;
  if (questType === 'weekly') return `weekly:${getUtcWeekKey()}`;
  if (questType === 'monthly') return `monthly:${getUtcMonthKey()}`;
  return 'lifetime';
}

function addXpAndCheckLevel(
  db: Database.Database,
  userId: string,
  xpAmount: number,
  hub?: OrbitRealtimeHub
): { prevLevel: number; newLevel: number; leveledUp: boolean } {
  const safeXp = Math.max(0, Math.floor(xpAmount));
  const beforeRow = db.prepare(`SELECT COALESCE(xp, 0) as xp FROM profiles WHERE user_id = ?`).get(userId) as
    | { xp: number }
    | undefined;
  const prevXp = beforeRow?.xp || 0;
  const prevLevel = calculateLevelFromXp(prevXp).level;

  if (safeXp > 0) {
    db.prepare(`UPDATE profiles SET xp = COALESCE(xp, 0) + ? WHERE user_id = ?`).run(safeXp, userId);
  }

  const newLevel = calculateLevelFromXp(prevXp + safeXp).level;
  const leveledUp = newLevel > prevLevel;

  if (leveledUp) {
    if (newLevel >= 5) {
      recordQuestProgress(db, userId, 'level_milestone', 1, hub);
    }
    if (hub) {
      createNotification(db, hub, {
        userId,
        type: 'level_up',
        title: `Seviye ${newLevel}'e Ulaştın!`,
        body: `Tebrikler! Aktif katkınla yeni seviye kilidini açtın.`,
        link: '/leaderboard',
      });
    }
  }

  return { prevLevel, newLevel, leveledUp };
}

export function isUserNitroActive(db: Database.Database, userId: string): {
  isNitro: boolean;
  nitroTier: 'none' | 'nitro';
  nitroExpiresAt: string | null;
} {
  const founderRow = db
    .prepare(
      `SELECT u.email,
              EXISTS(SELECT 1 FROM user_badges ub WHERE ub.user_id = u.id AND ub.badge_key = 'platform_founder') as has_founder_badge
       FROM users u
       WHERE u.id = ?`
    )
    .get(userId) as { email?: string; has_founder_badge?: number } | undefined;

  const isFounder =
    Boolean(founderRow) &&
    (founderRow?.email?.toLowerCase() === 'bilalbaltaci1999@gmail.com' || founderRow?.has_founder_badge === 1);

  if (isFounder) {
    const founderExpires = '2099-12-31T23:59:59.000Z';
    const cur = db
      .prepare(`SELECT nitro_tier, nitro_expires_at FROM profiles WHERE user_id = ?`)
      .get(userId) as { nitro_tier: string; nitro_expires_at: string | null } | undefined;
    if (cur && (cur.nitro_tier !== 'nitro' || !cur.nitro_expires_at)) {
      db.prepare(`UPDATE profiles SET nitro_tier = 'nitro', nitro_expires_at = ? WHERE user_id = ?`).run(
        founderExpires,
        userId
      );
    }
    db.prepare(`INSERT OR IGNORE INTO user_badges (user_id, badge_key) VALUES (?, 'orbit_nitro')`).run(userId);
    return { isNitro: true, nitroTier: 'nitro', nitroExpiresAt: cur?.nitro_expires_at || founderExpires };
  }

  const row = db
    .prepare(`SELECT nitro_tier, nitro_expires_at FROM profiles WHERE user_id = ?`)
    .get(userId) as { nitro_tier: string; nitro_expires_at: string | null } | undefined;

  if (!row || row.nitro_tier !== 'nitro') {
    return { isNitro: false, nitroTier: 'none', nitroExpiresAt: null };
  }

  if (row.nitro_expires_at) {
    const expMs = new Date(row.nitro_expires_at).getTime();
    if (Number.isFinite(expMs) && expMs <= Date.now()) {
      db.prepare(`UPDATE profiles SET nitro_tier = 'none', nitro_expires_at = NULL WHERE user_id = ?`).run(userId);
      db.prepare(`DELETE FROM user_badges WHERE user_id = ? AND badge_key = 'orbit_nitro'`).run(userId);
      db.prepare(`UPDATE profiles SET featured_badge = NULL WHERE user_id = ? AND featured_badge = 'orbit_nitro'`).run(userId);
      return { isNitro: false, nitroTier: 'none', nitroExpiresAt: null };
    }
  }

  return { isNitro: true, nitroTier: 'nitro', nitroExpiresAt: row.nitro_expires_at };
}

interface CustomAchievementRow {
  key: string;
  title: string;
  description: string;
  category: 'streak' | 'social' | 'community' | 'nitro';
  rarity: BadgeRarityKey;
  target: number;
  xp_reward: number;
  reward_orbs: number;
  color: string;
}

function getAllAchievementDefs(db: Database.Database) {
  const base = ACHIEVEMENT_CATALOG.map((a) => ({ ...a }));
  try {
    const customRows = db.prepare(`SELECT * FROM custom_achievements ORDER BY created_at ASC`).all() as CustomAchievementRow[];
    for (const c of customRows) {
      if (!base.some((b) => b.key === c.key)) {
        base.push({
          key: c.key,
          title: c.title,
          description: c.description,
          category: c.category,
          rarity: c.rarity,
          target: c.target,
          xpReward: c.xp_reward,
          rewardOrbs: c.reward_orbs,
          color: c.color,
        });
      }
    }
  } catch {
    // Table may not exist before migration 028
  }
  return base;
}

export function upsertAchievementProgress(
  db: Database.Database,
  userId: string,
  achievementKey: string,
  progressValue: number,
  hub?: OrbitRealtimeHub
): boolean {
  const def = getAllAchievementDefs(db).find((a) => a.key === achievementKey);
  if (!def) return false;

  const existing = db
    .prepare(`SELECT progress, unlocked_at FROM user_achievements WHERE user_id = ? AND achievement_key = ?`)
    .get(userId, achievementKey) as { progress: number; unlocked_at: string | null } | undefined;

  const nextProgress = Math.min(def.target, Math.max(existing?.progress || 0, progressValue));
  const newlyUnlocked = !existing?.unlocked_at && nextProgress >= def.target;

  if (!existing) {
    db.prepare(
      `INSERT INTO user_achievements (user_id, achievement_key, progress, unlocked_at)
       VALUES (?, ?, ?, ?)`
    ).run(userId, achievementKey, nextProgress, newlyUnlocked ? new Date().toISOString() : null);
  } else {
    db.prepare(
      `UPDATE user_achievements
       SET progress = ?, unlocked_at = COALESCE(unlocked_at, ?)
       WHERE user_id = ? AND achievement_key = ?`
    ).run(nextProgress, newlyUnlocked ? new Date().toISOString() : null, userId, achievementKey);
  }

  if (newlyUnlocked) {
    if (def.xpReward > 0) {
      addXpAndCheckLevel(db, userId, def.xpReward, hub);
    }
    if (def.rewardOrbs > 0) {
      try {
        creditUserOrbs(db, hub || null, {
          userId,
          amount: def.rewardOrbs,
          txType: 'achievement_reward',
          referenceId: def.key,
          description: `Başarı Kilidi: ${def.title}`,
          notify: false,
        });
      } catch {
        // Ignore if user_wallets table unavailable during early bootstrap
      }
    }
    if (hub) {
      createNotification(db, hub, {
        userId,
        type: 'achievement_unlocked',
        title: `Başarı Açıldı: ${def.title}`,
        body: `+${def.xpReward} XP ve +${def.rewardOrbs} ORBS hesabına tanımlandı.`,
        link: '/tasks',
      });
    }
    const unlockedCount = (
      db
        .prepare(`SELECT COUNT(*) as cnt FROM user_achievements WHERE user_id = ? AND unlocked_at IS NOT NULL`)
        .get(userId) as { cnt: number }
    ).cnt;
    if (unlockedCount >= 5) {
      recordQuestProgress(db, userId, 'achievement_milestone', 1, hub);
    }
  }
  return newlyUnlocked;
}

export function recordDailyStreak(db: Database.Database, userId: string, hub?: OrbitRealtimeHub): StreakInfo {
  const botCheck = db.prepare(`SELECT is_bot FROM profiles WHERE user_id = ?`).get(userId) as
    | { is_bot?: number }
    | undefined;
  if (botCheck?.is_bot === 1) {
    return { currentStreak: 7, longestStreak: 7, lastActiveDate: getUtcDateKey(), hasFlameBadge: true };
  }

  const today = getUtcDateKey();
  const yesterday = getPreviousDateKey(today);

  const row = db
    .prepare(`SELECT current_streak, longest_streak, last_active_date FROM user_streaks WHERE user_id = ?`)
    .get(userId) as
    | { current_streak: number; longest_streak: number; last_active_date: string | null }
    | undefined;

  let currentStreak = 1;
  let longestStreak = 1;
  let awardedToday = false;

  if (row) {
    if (row.last_active_date === today) {
      currentStreak = Math.max(1, row.current_streak);
      longestStreak = Math.max(currentStreak, row.longest_streak);
    } else if (row.last_active_date === yesterday) {
      currentStreak = row.current_streak + 1;
      longestStreak = Math.max(currentStreak, row.longest_streak);
      db.prepare(
        `UPDATE user_streaks
         SET current_streak = ?, longest_streak = ?, last_active_date = ?, updated_at = datetime('now')
         WHERE user_id = ?`
      ).run(currentStreak, longestStreak, today, userId);
      addXpAndCheckLevel(db, userId, 25, hub);
      awardedToday = true;
    } else {
      currentStreak = 1;
      longestStreak = Math.max(1, row.longest_streak);
      db.prepare(
        `UPDATE user_streaks
         SET current_streak = 1, longest_streak = ?, last_active_date = ?, updated_at = datetime('now')
         WHERE user_id = ?`
      ).run(longestStreak, today, userId);
      addXpAndCheckLevel(db, userId, 15, hub);
      awardedToday = true;
    }
  } else {
    db.prepare(
      `INSERT INTO user_streaks (user_id, current_streak, longest_streak, last_active_date)
       VALUES (?, 1, 1, ?)`
    ).run(userId, today);
    addXpAndCheckLevel(db, userId, 15, hub);
    awardedToday = true;
  }

  if (awardedToday) {
    recordQuestProgress(db, userId, 'login', 1, hub);
  }

  upsertAchievementProgress(db, userId, 'streak_3', Math.min(3, longestStreak), hub);
  upsertAchievementProgress(db, userId, 'streak_7', Math.min(7, longestStreak), hub);
  upsertAchievementProgress(db, userId, 'streak_30', Math.min(30, longestStreak), hub);

  return {
    currentStreak,
    longestStreak,
    lastActiveDate: today,
    hasFlameBadge: currentStreak >= 7 || longestStreak >= 7,
  };
}

export function awardActivityXp(
  db: Database.Database,
  userId: string,
  action: 'message' | 'voice' | 'server' | 'boost',
  hub?: OrbitRealtimeHub
): void {
  const botCheck = db.prepare(`SELECT is_bot FROM profiles WHERE user_id = ?`).get(userId) as
    | { is_bot?: number }
    | undefined;
  if (botCheck?.is_bot === 1) return;

  recordDailyStreak(db, userId, hub);

  if (action === 'message') {
    const now = Date.now();
    const lastTs = xpCooldownMap.get(userId) || 0;
    if (now - lastTs >= 12_000) {
      xpCooldownMap.set(userId, now);
      addXpAndCheckLevel(db, userId, 10, hub);
    }
    const chCount = (db.prepare(`SELECT COUNT(*) as cnt FROM messages WHERE author_id = ?`).get(userId) as { cnt: number })
      .cnt;
    const dmCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM direct_messages WHERE author_id = ?`).get(userId) as { cnt: number }
    ).cnt;
    upsertAchievementProgress(db, userId, 'first_messages', Math.min(10, chCount + dmCount), hub);
  } else if (action === 'voice') {
    addXpAndCheckLevel(db, userId, 15, hub);
    upsertAchievementProgress(db, userId, 'voice_explorer', 1, hub);
  } else if (action === 'server') {
    addXpAndCheckLevel(db, userId, 25, hub);
    upsertAchievementProgress(db, userId, 'community_builder', 1, hub);
  } else if (action === 'boost') {
    addXpAndCheckLevel(db, userId, 40, hub);
    upsertAchievementProgress(db, userId, 'server_booster', 1, hub);
  }
}

export function getUserStreakInfo(db: Database.Database, userId: string): StreakInfo {
  const row = db
    .prepare(`SELECT current_streak, longest_streak, last_active_date FROM user_streaks WHERE user_id = ?`)
    .get(userId) as
    | { current_streak: number; longest_streak: number; last_active_date: string | null }
    | undefined;

  if (!row) {
    return { currentStreak: 0, longestStreak: 0, lastActiveDate: null, hasFlameBadge: false };
  }

  const today = getUtcDateKey();
  const yesterday = getPreviousDateKey(today);
  const activeCurrent =
    row.last_active_date === today || row.last_active_date === yesterday ? row.current_streak : 0;

  return {
    currentStreak: activeCurrent,
    longestStreak: row.longest_streak,
    lastActiveDate: row.last_active_date,
    hasFlameBadge: activeCurrent >= 7 || row.longest_streak >= 7,
  };
}

export function getUserAchievementsPayload(db: Database.Database, userId: string): {
  xp: number;
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
  streak: StreakInfo;
  achievements: AchievementItem[];
} {
  const prof = db.prepare(`SELECT COALESCE(xp, 0) as xp FROM profiles WHERE user_id = ?`).get(userId) as
    | { xp: number }
    | undefined;
  const xp = prof?.xp || 0;
  const levelInfo = calculateLevelFromXp(xp);
  const streak = getUserStreakInfo(db, userId);

  const rows = db
    .prepare(`SELECT achievement_key, progress, unlocked_at FROM user_achievements WHERE user_id = ?`)
    .all(userId) as Array<{ achievement_key: string; progress: number; unlocked_at: string | null }>;
  const map = new Map(rows.map((r) => [r.achievement_key, r]));

  const achievements: AchievementItem[] = getAllAchievementDefs(db).map((def) => {
    const saved = map.get(def.key);
    return {
      key: def.key,
      title: def.title,
      description: def.description,
      category: def.category,
      rarity: def.rarity,
      target: def.target,
      progress: saved ? Math.min(def.target, saved.progress) : 0,
      xpReward: def.xpReward,
      rewardOrbs: def.rewardOrbs,
      color: def.color,
      unlockedAt: saved?.unlocked_at || null,
    };
  });

  return {
    xp,
    ...levelInfo,
    streak,
    achievements,
  };
}

const questActionCooldowns = new Map<string, number>();

export function recordQuestProgress(
  db: Database.Database,
  userId: string,
  actionType: TaskActionKey,
  amount = 1,
  hub?: OrbitRealtimeHub
): void {
  const botCheck = db.prepare(`SELECT is_bot FROM profiles WHERE user_id = ?`).get(userId) as
    | { is_bot?: number }
    | undefined;
  if (botCheck?.is_bot === 1) return;

  // Anti-spam throttle for chat/reaction bursts while still allowing test calls or spaced actions
  if (actionType === 'message' || actionType === 'reaction') {
    const cooldownKey = `${userId}:${actionType}`;
    const minInterval = actionType === 'message' ? 500 : 250;
    const now = Date.now();
    const last = questActionCooldowns.get(cooldownKey) || 0;
    if (now - last < minInterval) return;
    questActionCooldowns.set(cooldownKey, now);
  }

  let activeQuests: Array<{
    id: string;
    title: string;
    quest_type: string;
    target_count: number;
    requires_start?: number;
    expires_at?: string | null;
  }> = [];
  try {
    activeQuests = db
      .prepare(
        `SELECT id, title, quest_type, target_count,
                COALESCE(requires_start, 0) as requires_start,
                expires_at
         FROM quest_definitions
         WHERE is_active = 1 AND target_action = ?`
      )
      .all(actionType) as typeof activeQuests;
  } catch {
    return;
  }

  const nowIso = new Date().toISOString();
  for (const q of activeQuests) {
    if (q.expires_at && new Date(q.expires_at).getTime() <= Date.now()) continue;

    const periodKey = getQuestPeriodKey(q.quest_type);
    const existing = db
      .prepare(
        `SELECT id, progress, completed_at, started_at FROM user_quests
         WHERE user_id = ? AND quest_id = ? AND period_key = ?`
      )
      .get(userId, q.id, periodKey) as
      | { id: string; progress: number; completed_at: string | null; started_at: string | null }
      | undefined;

    if (q.requires_start === 1 && !existing?.started_at) {
      continue;
    }

    const currentProgress = existing?.progress || 0;
    const nextProgress = Math.min(q.target_count, currentProgress + Math.max(1, amount));
    const justCompleted = !existing?.completed_at && nextProgress >= q.target_count;
    const completedAt = existing?.completed_at || (nextProgress >= q.target_count ? nowIso : null);

    if (!existing) {
      db.prepare(
        `INSERT INTO user_quests (id, user_id, quest_id, period_key, progress, completed_at, started_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(crypto.randomUUID(), userId, q.id, periodKey, nextProgress, completedAt, nowIso);
    } else if (nextProgress !== existing.progress || (!existing.completed_at && completedAt)) {
      db.prepare(
        `UPDATE user_quests SET progress = ?, completed_at = COALESCE(completed_at, ?) WHERE id = ?`
      ).run(nextProgress, completedAt, existing.id);
    }

    if (justCompleted && hub) {
      createNotification(db, hub, {
        userId,
        type: 'task_completed',
        title: `Görev Tamamlandı: ${q.title}`,
        body: 'Ödülünü almak için Görevler ekranını ziyaret et!',
        link: '/tasks',
      });
    }
  }
}

export function getQuestsForUser(db: Database.Database, userId: string): QuestItem[] {
  let defs: Array<{
    id: string;
    title: string;
    description: string;
    quest_type: TaskCategoryKey;
    target_action: TaskActionKey;
    target_count: number;
    difficulty?: TaskDifficultyKey;
    reward_xp: number;
    reward_orbs?: number;
    reward_badge_key: string | null;
    reward_cosmetic_key: string | null;
    is_secret: number;
    is_active: number;
    requires_start?: number;
    expires_at?: string | null;
  }> = [];

  try {
    defs = db
      .prepare(
        `SELECT * FROM quest_definitions
         WHERE is_active = 1
           AND (expires_at IS NULL OR expires_at > datetime('now'))
         ORDER BY COALESCE(sort_order, 100) ASC, created_at ASC`
      )
      .all() as typeof defs;
  } catch {
    return [];
  }

  return defs.map((def) => {
    const periodKey = getQuestPeriodKey(def.quest_type);
    const row = db
      .prepare(
        `SELECT progress, started_at, completed_at, claimed_at FROM user_quests
         WHERE user_id = ? AND quest_id = ? AND period_key = ?`
      )
      .get(userId, def.id, periodKey) as
      | { progress: number; started_at: string | null; completed_at: string | null; claimed_at: string | null }
      | undefined;

    const isRevealed = def.is_secret === 0 || Boolean(row && (row.progress > 0 || row.started_at));
    return {
      id: def.id,
      title: isRevealed ? def.title : 'Gizli Kozmik Görev',
      description: isRevealed ? def.description : 'Bu gizli görev, platformdaki keşiflerinle açığa çıkar.',
      questType: def.quest_type,
      targetAction: def.target_action,
      targetCount: def.target_count,
      progress: row ? Math.min(def.target_count, row.progress) : 0,
      difficulty: def.difficulty || 'easy',
      rewardXp: def.reward_xp,
      rewardOrbs: def.reward_orbs ?? 25,
      rewardBadgeKey: def.reward_badge_key,
      rewardCosmeticKey: def.reward_cosmetic_key,
      isSecret: def.is_secret === 1,
      isActive: def.is_active === 1,
      requiresStart: def.requires_start === 1,
      expiresAt: def.expires_at ?? null,
      periodKey,
      startedAt: row?.started_at || null,
      completedAt: row?.completed_at || null,
      claimedAt: row?.claimed_at || null,
    };
  });
}

export function claimQuestReward(
  db: Database.Database,
  userId: string,
  questId: string,
  hub?: OrbitRealtimeHub
):
  | {
      ok: true;
      xpAwarded: number;
      orbsAwarded: number;
      badgeKey: string | null;
      cosmeticKey: string | null;
    }
  | {
      ok: false;
      status: number;
      error: string;
    } {
  const def = db
    .prepare(`SELECT * FROM quest_definitions WHERE id = ? AND is_active = 1`)
    .get(questId) as
    | {
        id: string;
        title: string;
        quest_type: string;
        target_count: number;
        reward_xp: number;
        reward_orbs?: number;
        reward_badge_key: string | null;
        reward_cosmetic_key: string | null;
        expires_at?: string | null;
      }
    | undefined;

  if (!def) {
    return { ok: false, status: 404, error: 'Görev bulunamadı veya artık aktif değil.' };
  }
  if (def.expires_at && new Date(def.expires_at).getTime() <= Date.now()) {
    return { ok: false, status: 410, error: 'Bu görevin süresi dolmuş.' };
  }

  const periodKey = getQuestPeriodKey(def.quest_type);
  const progressRow = db
    .prepare(
      `SELECT id, progress, completed_at, claimed_at FROM user_quests
       WHERE user_id = ? AND quest_id = ? AND period_key = ?`
    )
    .get(userId, questId, periodKey) as
    | { id: string; progress: number; completed_at: string | null; claimed_at: string | null }
    | undefined;

  if (!progressRow || progressRow.progress < def.target_count) {
    return { ok: false, status: 400, error: 'Ödülü almak için görevi henüz tamamlamadınız.' };
  }
  if (progressRow.claimed_at) {
    return { ok: false, status: 409, error: 'Bu döneme ait görev ödülü zaten alınmış.' };
  }

  let alreadyClaimed = false;
  const tx = db.transaction(() => {
    const nowIso = new Date().toISOString();
    const claimRes = db
      .prepare(
        `UPDATE user_quests
         SET claimed_at = ?, completed_at = COALESCE(completed_at, ?)
         WHERE id = ? AND claimed_at IS NULL AND progress >= ?`
      )
      .run(nowIso, nowIso, progressRow.id, def.target_count);

    if (claimRes.changes !== 1) {
      alreadyClaimed = true;
      return;
    }

    if (def.reward_xp > 0) {
      addXpAndCheckLevel(db, userId, def.reward_xp, hub);
    }

    if (def.reward_badge_key) {
      const badgeExists =
        Object.prototype.hasOwnProperty.call(BADGE_CATALOG, def.reward_badge_key) ||
        Boolean(db.prepare(`SELECT 1 FROM custom_badges WHERE key = ?`).get(def.reward_badge_key));
      if (badgeExists) {
        db.prepare(`INSERT OR IGNORE INTO user_badges (user_id, badge_key) VALUES (?, ?)`).run(
          userId,
          def.reward_badge_key
        );
      }
    }

    if (def.reward_cosmetic_key) {
      const prof = db
        .prepare(`SELECT COALESCE(unlocked_cosmetics_json, '[]') as unlocked FROM profiles WHERE user_id = ?`)
        .get(userId) as { unlocked: string } | undefined;
      let list: string[] = [];
      try {
        const parsed = JSON.parse(prof?.unlocked || '[]');
        if (Array.isArray(parsed)) list = parsed.filter((x): x is string => typeof x === 'string');
      } catch {
        list = [];
      }
      if (!list.includes(def.reward_cosmetic_key)) {
        list.push(def.reward_cosmetic_key);
        db.prepare(`UPDATE profiles SET unlocked_cosmetics_json = ? WHERE user_id = ?`).run(
          JSON.stringify(list),
          userId
        );
      }
    }
  });
  tx();

  if (alreadyClaimed) {
    return { ok: false, status: 409, error: 'Bu döneme ait görev ödülü zaten alınmış.' };
  }

  const rewardOrbs = Math.max(0, def.reward_orbs ?? 25);
  if (rewardOrbs > 0) {
    creditUserOrbs(db, hub || null, {
      userId,
      amount: rewardOrbs,
      txType: 'task_reward',
      referenceId: def.id,
      description: `Görev Ödülü: ${def.title}`,
      notify: true,
    });
  }

  // Unlock task achievements
  upsertAchievementProgress(db, userId, 'first_task', 1, hub);
  const completedTotal = (
    db.prepare(`SELECT COUNT(*) as cnt FROM user_quests WHERE user_id = ? AND claimed_at IS NOT NULL`).get(userId) as {
      cnt: number;
    }
  ).cnt;
  upsertAchievementProgress(db, userId, 'task_master', completedTotal, hub);

  return {
    ok: true,
    xpAwarded: def.reward_xp,
    orbsAwarded: rewardOrbs,
    badgeKey: def.reward_badge_key,
    cosmeticKey: def.reward_cosmetic_key,
  };
}
