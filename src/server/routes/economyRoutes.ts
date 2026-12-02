import { Router } from 'express';
import type Database from 'better-sqlite3';
import type { LeaderboardCategoryKey } from '../../shared/types.ts';
import { createAuthMiddleware, getProfileByUserId, type AuthenticatedRequest } from '../auth.ts';
import {
  equipInventoryItem,
  getLeaderboardData,
  getWalletWithTransactions,
  listInventoryForUser,
  listMarketProductsForUser,
  purchaseMarketProduct,
  startTaskForUser,
} from '../economy.ts';
import { claimQuestReward, getQuestsForUser, getUserAchievementsPayload } from '../gamification.ts';
import { isServerMember } from '../permissions.ts';
import type { OrbitRealtimeHub } from '../ws.ts';

const VALID_LB_CATEGORIES = new Set<LeaderboardCategoryKey>([
  'xp',
  'level',
  'orbs',
  'tasks',
  'active',
  'weekly',
  'monthly',
]);

export function createEconomyRoutes(db: Database.Database, hub: OrbitRealtimeHub): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  // --- WALLET & ORBS LEDGER ---
  router.get('/wallet/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const rawFilter = String(req.query.filter || 'all');
    const filter = rawFilter === 'earned' || rawFilter === 'spent' ? rawFilter : 'all';
    const data = getWalletWithTransactions(db, req.userId!, filter);
    res.json(data);
  });

  // --- TASKS & ACHIEVEMENTS ---
  router.get('/tasks/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const tasks = getQuestsForUser(db, userId);
    const { achievements, xp, level, currentLevelXp, nextLevelXp, progressPct, streak } =
      getUserAchievementsPayload(db, userId);
    const { wallet } = getWalletWithTransactions(db, userId, 'all');
    res.json({
      tasks,
      achievements,
      wallet,
      xp,
      level,
      currentLevelXp,
      nextLevelXp,
      progressPct,
      streak,
    });
  });

  router.post('/tasks/:taskId/start', requireAuth, (req: AuthenticatedRequest, res) => {
    const taskId = String(req.params.taskId);
    const result = startTaskForUser(db, req.userId!, taskId);
    if (result.ok === false) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, tasks: result.quests });
  });

  router.post('/tasks/:taskId/claim', requireAuth, (req: AuthenticatedRequest, res) => {
    const taskId = String(req.params.taskId);
    const userId = req.userId!;
    const result = claimQuestReward(db, userId, taskId, hub);
    if (result.ok === false) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    hub.broadcastPresence(userId);
    const profile = getProfileByUserId(db, userId, hub.isUserOnline, true);
    const tasks = getQuestsForUser(db, userId);
    const { wallet } = getWalletWithTransactions(db, userId, 'all');
    const { achievements } = getUserAchievementsPayload(db, userId);
    res.json({
      ok: true,
      xpAwarded: result.xpAwarded,
      orbsAwarded: result.orbsAwarded,
      badgeKey: result.badgeKey,
      cosmeticKey: result.cosmeticKey,
      profile,
      wallet,
      tasks,
      achievements,
    });
  });

  // --- ORBIT MARKET & INVENTORY ---
  router.get('/market/products', requireAuth, (req: AuthenticatedRequest, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const tag = typeof req.query.tag === 'string' ? req.query.tag : undefined;
    const products = listMarketProductsForUser(db, req.userId!, { category, q, tag });
    const { wallet } = getWalletWithTransactions(db, req.userId!, 'all');
    res.json({ products, wallet });
  });

  router.post('/market/products/:productId/buy', requireAuth, (req: AuthenticatedRequest, res) => {
    const productId = String(req.params.productId);
    const userId = req.userId!;
    const result = purchaseMarketProduct(db, hub, userId, productId);
    if (result.ok === false) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    const profile = getProfileByUserId(db, userId, hub.isUserOnline, true);
    const products = listMarketProductsForUser(db, userId);
    res.json({
      ok: true,
      wallet: result.wallet,
      product: result.product,
      inventory: result.inventory,
      products,
      profile,
    });
  });

  router.get('/inventory/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const inventory = listInventoryForUser(db, req.userId!);
    const { wallet } = getWalletWithTransactions(db, req.userId!, 'all');
    res.json({ inventory, wallet });
  });

  router.post('/inventory/:productId/equip', requireAuth, (req: AuthenticatedRequest, res) => {
    const productId = String(req.params.productId);
    const result = equipInventoryItem(db, hub, req.userId!, productId, true);
    if (result.ok === false) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, inventory: result.inventory, profile: result.profile, settings: result.settings });
  });

  router.post('/inventory/:productId/unequip', requireAuth, (req: AuthenticatedRequest, res) => {
    const productId = String(req.params.productId);
    const result = equipInventoryItem(db, hub, req.userId!, productId, false);
    if (result.ok === false) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, inventory: result.inventory, profile: result.profile, settings: result.settings });
  });

  // --- GLOBAL & SERVER MULTI-CATEGORY LEADERBOARD ---
  router.get('/leaderboard', requireAuth, (req: AuthenticatedRequest, res) => {
    const rawCat = String(req.query.category || 'xp') as LeaderboardCategoryKey;
    const category: LeaderboardCategoryKey = VALID_LB_CATEGORIES.has(rawCat) ? rawCat : 'xp';
    const serverId = typeof req.query.serverId === 'string' && req.query.serverId.trim() ? req.query.serverId.trim() : null;
    const limit = Number(req.query.limit) || 50;

    if (serverId && !isServerMember(db, serverId, req.userId!)) {
      res.status(403).json({ error: 'Bu sunucunun sıralamasını görüntülemek için üye olmalısınız.' });
      return;
    }

    const data = getLeaderboardData(db, req.userId!, { category, serverId, limit });
    res.json(data);
  });

  return router;
}
