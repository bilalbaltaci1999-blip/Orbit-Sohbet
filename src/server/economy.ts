import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import { BADGE_CATALOG, calculateLevelFromXp, type AvatarFrameKey, type BadgeRarityKey } from '../shared/badges.ts';
import type {
  FounderEconomyOverview,
  LeaderboardCategoryKey,
  LeaderboardEntry,
  LeaderboardResponse,
  MarketCategoryKey,
  MarketProduct,
  OrbTransaction,
  UserInventoryItem,
  UserWallet,
} from '../shared/types.ts';
import { getProfileByUserId, getUserSettings } from './auth.ts';
import {
  getQuestPeriodKey,
  getQuestsForUser,
  getUserStreakInfo,
  recordQuestProgress,
  upsertAchievementProgress,
} from './gamification.ts';
import { createNotification } from './helpers.ts';
import type { OrbitRealtimeHub } from './ws.ts';

class EconomyTxError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function getOrCreateWallet(db: Database.Database, userId: string): UserWallet {
  db.prepare(`INSERT OR IGNORE INTO user_wallets (user_id, orb_balance, lifetime_earned, lifetime_spent) VALUES (?, 0, 0, 0)`).run(
    userId
  );
  const row = db
    .prepare(`SELECT user_id, orb_balance, lifetime_earned, lifetime_spent, updated_at FROM user_wallets WHERE user_id = ?`)
    .get(userId) as
    | {
        user_id: string;
        orb_balance: number;
        lifetime_earned: number;
        lifetime_spent: number;
        updated_at: string;
      }
    | undefined;

  return {
    userId,
    orbBalance: row?.orb_balance ?? 0,
    lifetimeEarned: row?.lifetime_earned ?? 0,
    lifetimeSpent: row?.lifetime_spent ?? 0,
    updatedAt: row?.updated_at ?? new Date().toISOString(),
  };
}

export function creditUserOrbs(
  db: Database.Database,
  hub: OrbitRealtimeHub | null,
  params: {
    userId: string;
    amount: number;
    txType: OrbTransaction['txType'];
    referenceId?: string | null;
    description: string;
    metadata?: Record<string, unknown>;
    notify?: boolean;
  }
): { wallet: UserWallet; transaction: OrbTransaction } {
  const safeAmount = Math.floor(params.amount);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    throw new EconomyTxError(400, 'ORBS miktarı pozitif bir tam sayı olmalıdır.');
  }

  const botCheck = db.prepare(`SELECT is_bot FROM profiles WHERE user_id = ?`).get(params.userId) as
    | { is_bot?: number }
    | undefined;
  if (botCheck?.is_bot === 1) {
    const wallet = getOrCreateWallet(db, params.userId);
    return {
      wallet,
      transaction: {
        id: 'bot-noop',
        userId: params.userId,
        amount: 0,
        balanceAfter: wallet.orbBalance,
        txType: params.txType,
        referenceId: params.referenceId || null,
        description: params.description,
        isFlagged: false,
        createdAt: new Date().toISOString(),
      },
    };
  }

  let isFlagged = 0;
  if (params.txType !== 'admin_grant') {
    const recentCount = (
      db
        .prepare(
          `SELECT COUNT(*) as cnt FROM orb_transactions
           WHERE user_id = ? AND amount > 0 AND tx_type != 'admin_grant' AND created_at >= datetime('now', '-60 seconds')`
        )
        .get(params.userId) as { cnt: number }
    ).cnt;
    if (safeAmount >= 2000 || recentCount >= 8) {
      isFlagged = 1;
    }
  }

  const txId = crypto.randomUUID();
  let walletAfter!: UserWallet;
  let createdAt = new Date().toISOString();

  const runTx = db.transaction(() => {
    db.prepare(
      `INSERT OR IGNORE INTO user_wallets (user_id, orb_balance, lifetime_earned, lifetime_spent)
       VALUES (?, 0, 0, 0)`
    ).run(params.userId);

    db.prepare(
      `UPDATE user_wallets
       SET orb_balance = orb_balance + ?,
           lifetime_earned = lifetime_earned + ?,
           updated_at = datetime('now')
       WHERE user_id = ?`
    ).run(safeAmount, safeAmount, params.userId);

    walletAfter = getOrCreateWallet(db, params.userId);

    db.prepare(
      `INSERT INTO orb_transactions
       (id, user_id, amount, balance_after, tx_type, reference_id, description, metadata_json, is_flagged)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      txId,
      params.userId,
      safeAmount,
      walletAfter.orbBalance,
      params.txType,
      params.referenceId || null,
      params.description,
      JSON.stringify(params.metadata || {}),
      isFlagged
    );

    const row = db.prepare(`SELECT created_at FROM orb_transactions WHERE id = ?`).get(txId) as
      | { created_at: string }
      | undefined;
    if (row?.created_at) createdAt = row.created_at;
  });
  runTx();

  // Unlock first_orbs milestone without recursing into ORBS credit loop
  try {
    const existingFirst = db
      .prepare(`SELECT unlocked_at FROM user_achievements WHERE user_id = ? AND achievement_key = 'first_orbs'`)
      .get(params.userId) as { unlocked_at: string | null } | undefined;
    if (!existingFirst?.unlocked_at) {
      upsertAchievementProgress(db, params.userId, 'first_orbs', 1, hub || undefined);
    }
  } catch {
    // Ignore transient achievement errors
  }

  if (hub) {
    hub.sendToUser(params.userId, {
      type: 'economy:updated',
      payload: {
        orbBalance: walletAfter.orbBalance,
        delta: safeAmount,
        reason: params.description,
      },
    });
    if (params.notify !== false) {
      createNotification(db, hub, {
        userId: params.userId,
        type: params.txType === 'admin_grant' ? 'special_reward' : 'orbs_earned',
        title: `+${safeAmount} ORBS Kazandın`,
        body: params.description,
        link: '/wallet',
      });
    }
  }

  return {
    wallet: walletAfter,
    transaction: {
      id: txId,
      userId: params.userId,
      amount: safeAmount,
      balanceAfter: walletAfter.orbBalance,
      txType: params.txType,
      referenceId: params.referenceId || null,
      description: params.description,
      isFlagged: isFlagged === 1,
      createdAt,
    },
  };
}

export function debitUserOrbsAtomicInTx(
  db: Database.Database,
  params: {
    userId: string;
    amount: number;
    txType: OrbTransaction['txType'];
    referenceId?: string | null;
    description: string;
    metadata?: Record<string, unknown>;
  }
): { wallet: UserWallet; transaction: OrbTransaction } {
  const safeAmount = Math.floor(params.amount);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    throw new EconomyTxError(400, 'Harcanacak ORBS miktarı geçersiz.');
  }

  db.prepare(
    `INSERT OR IGNORE INTO user_wallets (user_id, orb_balance, lifetime_earned, lifetime_spent)
     VALUES (?, 0, 0, 0)`
  ).run(params.userId);

  const upd = db
    .prepare(
      `UPDATE user_wallets
       SET orb_balance = orb_balance - ?,
           lifetime_spent = lifetime_spent + ?,
           updated_at = datetime('now')
       WHERE user_id = ? AND orb_balance >= ?`
    )
    .run(safeAmount, safeAmount, params.userId, safeAmount);

  if (upd.changes !== 1) {
    throw new EconomyTxError(400, 'Yetersiz ORBS bakiyesi.');
  }

  const walletAfter = getOrCreateWallet(db, params.userId);
  const txId = crypto.randomUUID();
  db.prepare(
    `INSERT INTO orb_transactions
     (id, user_id, amount, balance_after, tx_type, reference_id, description, metadata_json, is_flagged)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`
  ).run(
    txId,
    params.userId,
    -safeAmount,
    walletAfter.orbBalance,
    params.txType,
    params.referenceId || null,
    params.description,
    JSON.stringify(params.metadata || {})
  );

  const createdRow = db.prepare(`SELECT created_at FROM orb_transactions WHERE id = ?`).get(txId) as
    | { created_at: string }
    | undefined;

  return {
    wallet: walletAfter,
    transaction: {
      id: txId,
      userId: params.userId,
      amount: -safeAmount,
      balanceAfter: walletAfter.orbBalance,
      txType: params.txType,
      referenceId: params.referenceId || null,
      description: params.description,
      isFlagged: false,
      createdAt: createdRow?.created_at || new Date().toISOString(),
    },
  };
}

export function getWalletWithTransactions(
  db: Database.Database,
  userId: string,
  filter: 'all' | 'earned' | 'spent' = 'all'
): { wallet: UserWallet; transactions: OrbTransaction[] } {
  const wallet = getOrCreateWallet(db, userId);
  const whereExtra =
    filter === 'earned' ? 'AND amount > 0' : filter === 'spent' ? 'AND amount < 0' : '';

  const rows = db
    .prepare(
      `SELECT id, user_id, amount, balance_after, tx_type, reference_id, description, is_flagged, created_at
       FROM orb_transactions
       WHERE user_id = ? ${whereExtra}
       ORDER BY created_at DESC, rowid DESC
       LIMIT 100`
    )
    .all(userId) as Array<{
    id: string;
    user_id: string;
    amount: number;
    balance_after: number;
    tx_type: OrbTransaction['txType'];
    reference_id: string | null;
    description: string;
    is_flagged: number;
    created_at: string;
  }>;

  return {
    wallet,
    transactions: rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      amount: r.amount,
      balanceAfter: r.balance_after,
      txType: r.tx_type,
      referenceId: r.reference_id,
      description: r.description,
      isFlagged: r.is_flagged === 1,
      createdAt: r.created_at,
    })),
  };
}

export function adminAdjustUserOrbs(
  db: Database.Database,
  hub: OrbitRealtimeHub | null,
  params: {
    targetUserId: string;
    amountDelta: number;
    reason: string;
    actorUserId: string;
  }
): { ok: true; wallet: UserWallet; transaction: OrbTransaction } | { ok: false; status: number; error: string } {
  const delta = Math.floor(params.amountDelta);
  if (!Number.isFinite(delta) || delta === 0) {
    return { ok: false, status: 400, error: 'Geçerli ve sıfırdan farklı bir ORBS miktarı girin.' };
  }

  const targetExists = db.prepare(`SELECT 1 FROM users WHERE id = ?`).get(params.targetUserId);
  if (!targetExists) {
    return { ok: false, status: 404, error: 'Hedef kullanıcı bulunamadı.' };
  }

  if (delta > 0) {
    const res = creditUserOrbs(db, hub, {
      userId: params.targetUserId,
      amount: delta,
      txType: 'admin_grant',
      referenceId: params.actorUserId,
      description: params.reason.trim() || 'ORBIT Yönetici Özel Ödülü',
      metadata: { grantedBy: params.actorUserId },
      notify: true,
    });
    return { ok: true, ...res };
  }

  const deduct = Math.abs(delta);
  try {
    let result!: { wallet: UserWallet; transaction: OrbTransaction };
    const tx = db.transaction(() => {
      result = debitUserOrbsAtomicInTx(db, {
        userId: params.targetUserId,
        amount: deduct,
        txType: 'admin_revoke',
        referenceId: params.actorUserId,
        description: params.reason.trim() || 'Yönetici ORBS Düzenlemesi',
        metadata: { revokedBy: params.actorUserId },
      });
    });
    tx();
    if (hub) {
      hub.sendToUser(params.targetUserId, {
        type: 'economy:updated',
        payload: { orbBalance: result.wallet.orbBalance, delta: -deduct, reason: result.transaction.description },
      });
    }
    return { ok: true, ...result };
  } catch (err) {
    if (err instanceof EconomyTxError) {
      return { ok: false, status: err.status, error: err.message };
    }
    return { ok: false, status: 400, error: 'Kullanıcının bakiyesi bu kesinti için yeterli değil.' };
  }
}

export function startTaskForUser(
  db: Database.Database,
  userId: string,
  taskId: string
): { ok: true; quests: ReturnType<typeof getQuestsForUser> } | { ok: false; status: number; error: string } {
  const def = db
    .prepare(`SELECT id, quest_type, expires_at FROM quest_definitions WHERE id = ? AND is_active = 1`)
    .get(taskId) as { id: string; quest_type: string; expires_at: string | null } | undefined;

  if (!def) {
    return { ok: false, status: 404, error: 'Görev bulunamadı veya artık aktif değil.' };
  }
  if (def.expires_at && new Date(def.expires_at).getTime() <= Date.now()) {
    return { ok: false, status: 410, error: 'Bu görevin süresi sona ermiş.' };
  }

  const periodKey = getQuestPeriodKey(def.quest_type);
  const nowIso = new Date().toISOString();

  const existing = db
    .prepare(`SELECT id, started_at FROM user_quests WHERE user_id = ? AND quest_id = ? AND period_key = ?`)
    .get(userId, taskId, periodKey) as { id: string; started_at: string | null } | undefined;

  if (!existing) {
    db.prepare(
      `INSERT INTO user_quests (id, user_id, quest_id, period_key, progress, started_at)
       VALUES (?, ?, ?, ?, 0, ?)`
    ).run(crypto.randomUUID(), userId, taskId, periodKey, nowIso);
  } else if (!existing.started_at) {
    db.prepare(`UPDATE user_quests SET started_at = ? WHERE id = ?`).run(nowIso, existing.id);
  }

  return { ok: true, quests: getQuestsForUser(db, userId) };
}

interface RawProductRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: MarketCategoryKey;
  rarity: BadgeRarityKey;
  price_orbs: number;
  discount_percent: number;
  equip_slot: string;
  equip_value: string;
  preview_color: string;
  is_featured: number;
  is_new: number;
  is_limited: number;
  is_consumable: number;
  stock_total: number | null;
  stock_remaining: number | null;
  available_until: string | null;
  is_active: number;
  created_at: string;
}

function mapProductRow(
  r: RawProductRow,
  ownership?: { isEquipped: number }
): MarketProduct {
  const effectivePriceOrbs = Math.max(1, Math.round((r.price_orbs * (100 - (r.discount_percent || 0))) / 100));
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    description: r.description,
    category: r.category,
    rarity: r.rarity,
    priceOrbs: r.price_orbs,
    discountPercent: r.discount_percent || 0,
    effectivePriceOrbs,
    equipSlot: r.equip_slot,
    equipValue: r.equip_value,
    previewColor: r.preview_color || '#7C3AED',
    isFeatured: r.is_featured === 1,
    isNew: r.is_new === 1,
    isLimited: r.is_limited === 1,
    isConsumable: r.is_consumable === 1,
    stockTotal: r.stock_total,
    stockRemaining: r.stock_remaining,
    availableUntil: r.available_until,
    isActive: r.is_active === 1,
    owned: Boolean(ownership),
    equipped: ownership?.isEquipped === 1,
    createdAt: r.created_at,
  };
}

export function listMarketProductsForUser(
  db: Database.Database,
  userId: string,
  options?: { category?: string; q?: string; tag?: string; includeInactive?: boolean }
): MarketProduct[] {
  const rows = db
    .prepare(
      `SELECT * FROM market_products
       ${options?.includeInactive ? '' : 'WHERE is_active = 1'}
       ORDER BY is_featured DESC, is_new DESC, created_at ASC`
    )
    .all() as RawProductRow[];

  const invRows = db
    .prepare(`SELECT product_id, is_equipped FROM user_inventory WHERE user_id = ?`)
    .all(userId) as Array<{ product_id: string; is_equipped: number }>;
  const invMap = new Map(invRows.map((i) => [i.product_id, { isEquipped: i.is_equipped }]));

  const qLower = options?.q?.trim().toLowerCase() || '';
  const cat = options?.category?.trim() || '';
  const tag = options?.tag?.trim() || '';

  return rows
    .filter((r) => {
      if (cat && cat !== 'all' && r.category !== cat) return false;
      if (tag === 'featured' && r.is_featured !== 1) return false;
      if (tag === 'new' && r.is_new !== 1) return false;
      if (tag === 'discount' && (!r.discount_percent || r.discount_percent <= 0)) return false;
      if (tag === 'limited' && r.is_limited !== 1) return false;
      if (qLower) {
        const hay = `${r.title} ${r.description} ${r.category}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    })
    .map((r) => mapProductRow(r, invMap.get(r.id)));
}

export function listInventoryForUser(db: Database.Database, userId: string): UserInventoryItem[] {
  const rows = db
    .prepare(
      `SELECT ui.id as inv_id, ui.user_id, ui.product_id, ui.is_equipped, ui.acquired_via, ui.acquired_at,
              mp.*
       FROM user_inventory ui
       JOIN market_products mp ON mp.id = ui.product_id
       WHERE ui.user_id = ?
       ORDER BY ui.is_equipped DESC, ui.acquired_at DESC`
    )
    .all(userId) as Array<
    RawProductRow & {
      inv_id: string;
      user_id: string;
      product_id: string;
      is_equipped: number;
      acquired_via: UserInventoryItem['acquiredVia'];
      acquired_at: string;
    }
  >;

  return rows.map((r) => ({
    id: r.inv_id,
    userId: r.user_id,
    productId: r.product_id,
    isEquipped: r.is_equipped === 1,
    acquiredVia: r.acquired_via,
    acquiredAt: r.acquired_at,
    product: mapProductRow(r, { isEquipped: r.is_equipped }),
  }));
}

export function purchaseMarketProduct(
  db: Database.Database,
  hub: OrbitRealtimeHub | null,
  userId: string,
  productId: string
):
  | {
      ok: true;
      wallet: UserWallet;
      product: MarketProduct;
      inventory: UserInventoryItem[];
    }
  | { ok: false; status: number; error: string } {
  try {
    let walletAfter!: UserWallet;
    let boughtProduct!: MarketProduct;

    const tx = db.transaction(() => {
      const product = db
        .prepare(`SELECT * FROM market_products WHERE id = ? AND is_active = 1`)
        .get(productId) as RawProductRow | undefined;

      if (!product) {
        throw new EconomyTxError(404, 'Ürün bulunamadı veya satışta değil.');
      }

      if (product.available_until && new Date(product.available_until).getTime() <= Date.now()) {
        throw new EconomyTxError(410, 'Bu sınırlı süreli ürünün satış süresi sona erdi.');
      }

      const existingInv = db
        .prepare(`SELECT id FROM user_inventory WHERE user_id = ? AND product_id = ?`)
        .get(userId, productId);

      if (existingInv && product.is_consumable === 0) {
        throw new EconomyTxError(409, 'Bu ürüne zaten sahipsiniz.');
      }

      if (product.stock_remaining !== null) {
        const stockRes = db
          .prepare(`UPDATE market_products SET stock_remaining = stock_remaining - 1 WHERE id = ? AND stock_remaining > 0`)
          .run(productId);
        if (stockRes.changes !== 1) {
          throw new EconomyTxError(409, 'Bu ürünün stoğu tükendi.');
        }
      }

      const effectivePrice = Math.max(
        1,
        Math.round((product.price_orbs * (100 - (product.discount_percent || 0))) / 100)
      );

      const debitRes = debitUserOrbsAtomicInTx(db, {
        userId,
        amount: effectivePrice,
        txType: 'market_purchase',
        referenceId: product.id,
        description: `Market Satın Alımı: ${product.title}`,
        metadata: { slug: product.slug, category: product.category, equipSlot: product.equip_slot },
      });
      walletAfter = debitRes.wallet;

      db.prepare(
        `INSERT INTO market_purchases (id, user_id, product_id, price_paid_orbs)
         VALUES (?, ?, ?, ?)`
      ).run(crypto.randomUUID(), userId, product.id, effectivePrice);

      db.prepare(
        `INSERT OR IGNORE INTO user_inventory (id, user_id, product_id, is_equipped, acquired_via)
         VALUES (?, ?, ?, 0, 'market')`
      ).run(crypto.randomUUID(), userId, product.id);

      // Unlock key in profile & grant badge if applicable
      const unlockKey = `${product.equip_slot}:${product.equip_value}`;
      const profRow = db
        .prepare(`SELECT COALESCE(unlocked_cosmetics_json, '[]') as unlocked FROM profiles WHERE user_id = ?`)
        .get(userId) as { unlocked: string } | undefined;
      let unlockedList: string[] = [];
      try {
        const parsed = JSON.parse(profRow?.unlocked || '[]');
        if (Array.isArray(parsed)) unlockedList = parsed.filter((x): x is string => typeof x === 'string');
      } catch {
        unlockedList = [];
      }
      if (!unlockedList.includes(unlockKey)) {
        unlockedList.push(unlockKey);
        db.prepare(`UPDATE profiles SET unlocked_cosmetics_json = ? WHERE user_id = ?`).run(
          JSON.stringify(unlockedList),
          userId
        );
      }

      if (product.equip_slot === 'badge') {
        const badgeExists =
          Object.prototype.hasOwnProperty.call(BADGE_CATALOG, product.equip_value) ||
          Boolean(db.prepare(`SELECT 1 FROM custom_badges WHERE key = ?`).get(product.equip_value));
        if (badgeExists) {
          db.prepare(`INSERT OR IGNORE INTO user_badges (user_id, badge_key) VALUES (?, ?)`).run(
            userId,
            product.equip_value
          );
        }
      }

      const freshProd = db.prepare(`SELECT * FROM market_products WHERE id = ?`).get(productId) as RawProductRow;
      boughtProduct = mapProductRow(freshProd, { isEquipped: 0 });
    });
    tx();

    // Progression hooks outside purchase transaction
    upsertAchievementProgress(db, userId, 'first_purchase', 1, hub || undefined);
    const invCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM user_inventory WHERE user_id = ?`).get(userId) as { cnt: number }
    ).cnt;
    upsertAchievementProgress(db, userId, 'collector', invCount, hub || undefined);
    recordQuestProgress(db, userId, 'market_purchase', 1, hub || undefined);
    recordUserActivity(db, userId, 'market_purchase', 3, hub);

    if (hub) {
      hub.sendToUser(userId, {
        type: 'economy:updated',
        payload: {
          orbBalance: walletAfter.orbBalance,
          delta: -boughtProduct.effectivePriceOrbs,
          reason: `Satın alındı: ${boughtProduct.title}`,
        },
      });
      createNotification(db, hub, {
        userId,
        type: 'market_purchase',
        title: 'Market Alışverişi Tamamlandı',
        body: `${boughtProduct.title} envanterine eklendi. Hemen kullanabilirsin!`,
        link: '/market',
      });
      hub.broadcastPresence(userId);
    }

    return {
      ok: true,
      wallet: walletAfter,
      product: boughtProduct,
      inventory: listInventoryForUser(db, userId),
    };
  } catch (err) {
    if (err instanceof EconomyTxError) {
      return { ok: false, status: err.status, error: err.message };
    }
    return { ok: false, status: 500, error: 'Satın alma işlemi tamamlanamadı.' };
  }
}

export function equipInventoryItem(
  db: Database.Database,
  hub: OrbitRealtimeHub | null,
  userId: string,
  productId: string,
  equip: boolean
):
  | {
      ok: true;
      inventory: UserInventoryItem[];
      profile: ReturnType<typeof getProfileByUserId>;
      settings: ReturnType<typeof getUserSettings>;
    }
  | { ok: false; status: number; error: string } {
  const row = db
    .prepare(
      `SELECT ui.id as inv_id, mp.equip_slot, mp.equip_value, mp.title
       FROM user_inventory ui
       JOIN market_products mp ON mp.id = ui.product_id
       WHERE ui.user_id = ? AND ui.product_id = ?`
    )
    .get(userId, productId) as { inv_id: string; equip_slot: string; equip_value: string; title: string } | undefined;

  if (!row) {
    return { ok: false, status: 404, error: 'Bu ürün envanterinizde bulunamadı.' };
  }

  const slot = row.equip_slot;
  const val = row.equip_value;

  const tx = db.transaction(() => {
    const slotSiblings = db
      .prepare(
        `SELECT ui.id FROM user_inventory ui
         JOIN market_products mp ON mp.id = ui.product_id
         WHERE ui.user_id = ? AND mp.equip_slot = ?`
      )
      .all(userId, slot) as Array<{ id: string }>;

    const clearStmt = db.prepare(`UPDATE user_inventory SET is_equipped = 0 WHERE id = ?`);
    for (const s of slotSiblings) clearStmt.run(s.id);

    if (equip) {
      db.prepare(`UPDATE user_inventory SET is_equipped = 1 WHERE id = ?`).run(row.inv_id);
    }

    switch (slot) {
      case 'avatar_frame':
        db.prepare(`UPDATE profiles SET avatar_frame = ?, updated_at = datetime('now') WHERE user_id = ?`).run(
          equip ? val : 'none',
          userId
        );
        break;
      case 'profile_effect':
        db.prepare(`UPDATE profiles SET profile_effect = ?, updated_at = datetime('now') WHERE user_id = ?`).run(
          equip ? val : 'none',
          userId
        );
        break;
      case 'nameplate':
      case 'nameplate_style':
        db.prepare(`UPDATE profiles SET nameplate_style = ?, updated_at = datetime('now') WHERE user_id = ?`).run(
          equip ? val : 'none',
          userId
        );
        break;
      case 'display_name_style':
        db.prepare(`UPDATE profiles SET display_name_style = ?, updated_at = datetime('now') WHERE user_id = ?`).run(
          equip ? val : 'default',
          userId
        );
        break;
      case 'card_frame':
      case 'card_frame_style':
        db.prepare(`UPDATE profiles SET card_frame_style = ?, updated_at = datetime('now') WHERE user_id = ?`).run(
          equip ? val : 'none',
          userId
        );
        break;
      case 'banner_preset':
        db.prepare(`UPDATE profiles SET banner_preset = ?, updated_at = datetime('now') WHERE user_id = ?`).run(
          equip ? val : 'none',
          userId
        );
        break;
      case 'title':
        db.prepare(`UPDATE profiles SET equipped_title = ?, updated_at = datetime('now') WHERE user_id = ?`).run(
          equip ? val : 'none',
          userId
        );
        break;
      case 'chat_effect':
        db.prepare(`UPDATE profiles SET equipped_chat_effect = ?, updated_at = datetime('now') WHERE user_id = ?`).run(
          equip ? val : 'none',
          userId
        );
        break;
      case 'profile_bg':
        db.prepare(`UPDATE profiles SET equipped_profile_bg = ?, updated_at = datetime('now') WHERE user_id = ?`).run(
          equip ? val : 'none',
          userId
        );
        break;
      case 'animation':
        db.prepare(`UPDATE profiles SET equipped_animation = ?, updated_at = datetime('now') WHERE user_id = ?`).run(
          equip ? val : 'none',
          userId
        );
        break;
      case 'server_theme':
        db.prepare(`UPDATE profiles SET equipped_server_theme = ?, updated_at = datetime('now') WHERE user_id = ?`).run(
          equip ? val : 'cosmic',
          userId
        );
        break;
      case 'badge':
        db.prepare(`UPDATE profiles SET featured_badge = ?, updated_at = datetime('now') WHERE user_id = ?`).run(
          equip ? val : null,
          userId
        );
        break;
      case 'chat_theme':
        db.prepare(`UPDATE user_settings SET chat_theme = ? WHERE user_id = ?`).run(equip ? val : 'cosmic', userId);
        break;
      case 'bubble_style':
        db.prepare(`UPDATE user_settings SET bubble_style = ? WHERE user_id = ?`).run(equip ? val : 'modern', userId);
        break;
      default:
        break;
    }
  });
  tx();

  if (hub) {
    hub.broadcastPresence(userId);
  }

  return {
    ok: true,
    inventory: listInventoryForUser(db, userId),
    profile: getProfileByUserId(db, userId, hub ? hub.isUserOnline : () => false, true),
    settings: getUserSettings(db, userId),
  };
}

export function recordUserActivity(
  db: Database.Database,
  userId: string,
  eventKind: string,
  weight = 1,
  hub?: OrbitRealtimeHub | null
): void {
  try {
    const botCheck = db.prepare(`SELECT is_bot FROM profiles WHERE user_id = ?`).get(userId) as
      | { is_bot?: number }
      | undefined;
    if (botCheck?.is_bot === 1) return;

    db.prepare(
      `INSERT INTO user_activity_events (id, user_id, event_kind, weight)
       VALUES (?, ?, ?, ?)`
    ).run(crypto.randomUUID(), userId, eventKind, Math.max(1, Math.floor(weight)));

    const totalEvents = (
      db.prepare(`SELECT COUNT(*) as cnt FROM user_activity_events WHERE user_id = ?`).get(userId) as { cnt: number }
    ).cnt;
    upsertAchievementProgress(db, userId, 'active_user', totalEvents, hub || undefined);
    upsertAchievementProgress(db, userId, 'community_star', totalEvents, hub || undefined);
  } catch {
    // Do not interrupt user action if telemetry fails
  }
}

export function getLeaderboardData(
  db: Database.Database,
  viewerId: string,
  options: { category?: LeaderboardCategoryKey; serverId?: string | null; limit?: number }
): LeaderboardResponse {
  const category: LeaderboardCategoryKey = options.category || 'xp';
  const serverId = options.serverId || null;
  const limit = Math.min(100, Math.max(10, options.limit || 50));

  const serverJoin = serverId
    ? `JOIN server_members sm ON sm.user_id = p.user_id AND sm.server_id = ?`
    : '';
  const queryParams = serverId ? [serverId] : [];

  const rows = db
    .prepare(
      `SELECT p.user_id, p.display_name, p.username, p.discriminator, p.avatar_url,
              COALESCE(p.avatar_frame, 'none') as avatar_frame,
              COALESCE(p.equipped_title, 'none') as equipped_title,
              COALESCE(p.xp, 0) as xp,
              COALESCE(w.orb_balance, 0) as orb_balance,
              COALESCE(w.lifetime_earned, 0) as lifetime_orbs,
              (SELECT COUNT(*) FROM user_badges ub WHERE ub.user_id = p.user_id) as badge_count,
              (SELECT COUNT(*) FROM user_quests uq WHERE uq.user_id = p.user_id AND uq.claimed_at IS NOT NULL) as completed_tasks,
              (SELECT COALESCE(SUM(uae.weight), 0) FROM user_activity_events uae WHERE uae.user_id = p.user_id) as activity_all,
              (SELECT COALESCE(SUM(uae.weight), 0) FROM user_activity_events uae WHERE uae.user_id = p.user_id AND uae.created_at >= datetime('now', '-7 days')) as activity_weekly,
              (SELECT COALESCE(SUM(uae.weight), 0) FROM user_activity_events uae WHERE uae.user_id = p.user_id AND uae.created_at >= datetime('now', '-30 days')) as activity_monthly,
              (SELECT COUNT(*) FROM messages m WHERE m.author_id = p.user_id AND m.deleted_at IS NULL) as msg_count
       FROM profiles p
       ${serverJoin}
       LEFT JOIN user_wallets w ON w.user_id = p.user_id
       WHERE COALESCE(p.is_bot, 0) = 0`
    )
    .all(...queryParams) as Array<{
    user_id: string;
    display_name: string;
    username: string;
    discriminator: string;
    avatar_url: string | null;
    avatar_frame: string;
    equipped_title: string;
    xp: number;
    orb_balance: number;
    lifetime_orbs: number;
    badge_count: number;
    completed_tasks: number;
    activity_all: number;
    activity_weekly: number;
    activity_monthly: number;
    msg_count: number;
  }>;

  const enriched = rows.map((r) => {
    const lvl = calculateLevelFromXp(r.xp).level;
    const streak = getUserStreakInfo(db, r.user_id);
    const activeAll = r.activity_all + r.msg_count;
    const sortMetric =
      category === 'orbs'
        ? r.orb_balance * 1000000 + r.lifetime_orbs
        : category === 'tasks'
        ? r.completed_tasks * 100000 + r.xp
        : category === 'weekly'
        ? r.activity_weekly * 100000 + r.xp
        : category === 'monthly'
        ? r.activity_monthly * 100000 + r.xp
        : category === 'active'
        ? activeAll * 100000 + r.xp
        : category === 'level'
        ? lvl * 1000000 + r.xp
        : r.xp;

    const activityScore =
      category === 'weekly'
        ? r.activity_weekly
        : category === 'monthly'
        ? r.activity_monthly
        : activeAll;

    return {
      sortMetric,
      entry: {
        rank: 0,
        userId: r.user_id,
        displayName: r.display_name,
        username: r.username,
        discriminator: r.discriminator || '0000',
        avatarUrl: r.avatar_url,
        avatarFrame: (r.avatar_frame || 'none') as AvatarFrameKey,
        xp: r.xp,
        level: lvl,
        currentStreak: streak.currentStreak,
        badgeCount: r.badge_count,
        orbBalance: r.orb_balance,
        lifetimeOrbs: r.lifetime_orbs,
        completedTasks: r.completed_tasks,
        activityScore,
        equippedTitle: r.equipped_title && r.equipped_title !== 'none' ? r.equipped_title : null,
      } satisfies LeaderboardEntry,
    };
  });

  enriched.sort((a, b) => {
    if (b.sortMetric !== a.sortMetric) return b.sortMetric - a.sortMetric;
    if (b.entry.xp !== a.entry.xp) return b.entry.xp - a.entry.xp;
    return a.entry.username.localeCompare(b.entry.username);
  });

  const ranked = enriched.map((item, idx) => ({
    ...item.entry,
    rank: idx + 1,
  }));

  const myRank = ranked.find((e) => e.userId === viewerId) || null;
  return {
    category,
    serverId,
    entries: ranked.slice(0, limit),
    myRank,
  };
}

export function getFounderEconomyOverview(db: Database.Database): FounderEconomyOverview {
  const walletStats = db
    .prepare(
      `SELECT COALESCE(SUM(orb_balance), 0) as circulating,
              COALESCE(SUM(lifetime_earned), 0) as minted,
              COALESCE(SUM(lifetime_spent), 0) as spent
       FROM user_wallets`
    )
    .get() as { circulating: number; minted: number; spent: number };

  const totalPurchases = (
    db.prepare(`SELECT COUNT(*) as cnt FROM market_purchases`).get() as { cnt: number }
  ).cnt;

  const flaggedCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM orb_transactions WHERE is_flagged = 1`).get() as { cnt: number }
  ).cnt;

  const recentRows = db
    .prepare(
      `SELECT ot.*, p.display_name, p.username
       FROM orb_transactions ot
       LEFT JOIN profiles p ON p.user_id = ot.user_id
       ORDER BY ot.created_at DESC, ot.rowid DESC
       LIMIT 40`
    )
    .all() as Array<{
    id: string;
    user_id: string;
    amount: number;
    balance_after: number;
    tx_type: OrbTransaction['txType'];
    reference_id: string | null;
    description: string;
    is_flagged: number;
    created_at: string;
    display_name: string | null;
    username: string | null;
  }>;

  const flaggedRows = db
    .prepare(
      `SELECT ot.*, p.display_name, p.username
       FROM orb_transactions ot
       LEFT JOIN profiles p ON p.user_id = ot.user_id
       WHERE ot.is_flagged = 1
       ORDER BY ot.created_at DESC
       LIMIT 25`
    )
    .all() as typeof recentRows;

  const mapTx = (r: (typeof recentRows)[number]) => ({
    id: r.id,
    userId: r.user_id,
    amount: r.amount,
    balanceAfter: r.balance_after,
    txType: r.tx_type,
    referenceId: r.reference_id,
    description: r.description,
    isFlagged: r.is_flagged === 1,
    createdAt: r.created_at,
    displayName: r.display_name || undefined,
    username: r.username || undefined,
  });

  return {
    totalCirculatingOrbs: walletStats.circulating,
    totalLifetimeMinted: walletStats.minted,
    totalLifetimeSpent: walletStats.spent,
    totalPurchases,
    flaggedTransactionsCount: flaggedCount,
    recentTransactions: recentRows.map(mapTx),
    flaggedTransactions: flaggedRows.map(mapTx),
  };
}
