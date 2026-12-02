import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Coins,
  Eye,
  Package,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiFetch, ApiError } from '../client/api.ts';
import { useAuth } from '../client/AuthContext.tsx';
import { useToast } from '../client/ToastContext.tsx';
import {
  BADGE_RARITIES,
  CHAT_EFFECT_CATALOG,
  MARKET_CATEGORY_META,
  PROFILE_BG_CATALOG,
  TITLE_CATALOG,
  type AvatarFrameKey,
  type DisplayNameStyleKey,
  type NameplateStyleKey,
  type ProfileEffectKey,
} from '../shared/badges.ts';
import type {
  MarketCategoryKey,
  MarketProduct,
  UserInventoryItem,
  UserProfile,
  UserSettings,
  UserWallet,
} from '../shared/types.ts';
import {
  DisplayNameText,
  ProfileBannerSurface,
  ProfileNameplateSurface,
  UserAvatar,
} from './UserAvatar.tsx';

export function MarketInventoryView() {
  const { profile, updateProfileState, updateSettingsState } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'market' | 'inventory'>('market');
  const [products, setProducts] = useState<MarketProduct[]>([]);
  const [inventory, setInventory] = useState<UserInventoryItem[]>([]);
  const [wallet, setWallet] = useState<UserWallet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<'all' | 'featured' | 'new' | 'discount' | 'limited'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | MarketCategoryKey>('all');
  const [previewProduct, setPreviewProduct] = useState<MarketProduct | null>(null);
  const [confirmProduct, setConfirmProduct] = useState<MarketProduct | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [marketRes, invRes] = await Promise.all([
        apiFetch<{ products: MarketProduct[]; wallet: UserWallet }>('/market/products'),
        apiFetch<{ inventory: UserInventoryItem[]; wallet: UserWallet }>('/inventory/me'),
      ]);
      setProducts(marketRes.products || []);
      setWallet(marketRes.wallet || invRes.wallet || null);
      setInventory(invRes.inventory || []);
      if (!previewProduct && marketRes.products?.length) {
        setPreviewProduct(marketRes.products.find((p) => p.isFeatured) || marketRes.products[0]);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Market verileri yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [previewProduct]);

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleBuy = async (product: MarketProduct) => {
    setBusyId(product.id);
    try {
      const res = await apiFetch<{
        ok: boolean;
        wallet: UserWallet;
        product: MarketProduct;
        inventory: UserInventoryItem[];
        products: MarketProduct[];
        profile?: UserProfile;
      }>(`/market/products/${product.id}/buy`, { method: 'POST' });
      setWallet(res.wallet);
      setInventory(res.inventory);
      setProducts(res.products);
      if (res.profile) updateProfileState(res.profile);
      setConfirmProduct(null);
      showToast(`${product.title} envanterine eklendi!`, 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Satın alma tamamlanamadı.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleEquipToggle = async (product: MarketProduct, shouldEquip: boolean) => {
    setBusyId(product.id);
    try {
      const endpoint = shouldEquip ? `/inventory/${product.id}/equip` : `/inventory/${product.id}/unequip`;
      const res = await apiFetch<{
        ok: boolean;
        inventory: UserInventoryItem[];
        profile?: UserProfile;
        settings?: UserSettings;
      }>(endpoint, { method: 'POST' });

      setInventory(res.inventory);
      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id
            ? { ...p, owned: true, equipped: shouldEquip }
            : shouldEquip && p.equipSlot === product.equipSlot && p.equipSlot !== 'none'
            ? { ...p, equipped: false }
            : p
        )
      );
      if (res.profile) updateProfileState(res.profile);
      if (res.settings) updateSettingsState(res.settings);
      showToast(
        shouldEquip ? `${product.title} aktif edildi.` : `${product.title} çıkarıldı.`,
        shouldEquip ? 'success' : 'info'
      );
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Görünüm güncellenemedi.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const availableCategories = useMemo(() => {
    const keys = Array.from(new Set(products.map((p) => p.category)));
    return keys;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (tagFilter === 'featured' && !p.isFeatured) return false;
      if (tagFilter === 'new' && !p.isNew) return false;
      if (tagFilter === 'discount' && p.discountPercent <= 0) return false;
      if (tagFilter === 'limited' && !p.isLimited) return false;
      if (q && !p.title.toLowerCase().includes(q) && !p.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, categoryFilter, tagFilter, searchQuery]);

  const previewAvatarFrame: AvatarFrameKey =
    previewProduct?.equipSlot === 'avatarFrame'
      ? (previewProduct.equipValue as AvatarFrameKey)
      : (profile?.avatarFrame || 'none');
  const previewEffect: ProfileEffectKey =
    previewProduct?.equipSlot === 'profileEffect'
      ? (previewProduct.equipValue as ProfileEffectKey)
      : (profile?.profileEffect || 'none');
  const previewNameplate: NameplateStyleKey =
    previewProduct?.equipSlot === 'nameplateStyle'
      ? (previewProduct.equipValue as NameplateStyleKey)
      : (profile?.nameplateStyle || 'none');
  const previewNameStyle: DisplayNameStyleKey =
    previewProduct?.equipSlot === 'displayNameStyle'
      ? (previewProduct.equipValue as DisplayNameStyleKey)
      : (profile?.displayNameStyle || 'default');
  const previewTitleKey =
    previewProduct?.equipSlot === 'equippedTitle'
      ? previewProduct.equipValue
      : profile?.equippedTitle || 'none';
  const previewTitleMeta = TITLE_CATALOG.find((t) => t.key === previewTitleKey && t.key !== 'none');
  const previewChatEffectKey =
    previewProduct?.equipSlot === 'equippedChatEffect'
      ? previewProduct.equipValue
      : profile?.equippedChatEffect || 'none';
  const previewChatEffectClass =
    CHAT_EFFECT_CATALOG.find((e) => e.key === previewChatEffectKey)?.effectClass || '';
  const previewProfileBgKey =
    previewProduct?.equipSlot === 'equippedProfileBg'
      ? previewProduct.equipValue
      : profile?.equippedProfileBg || 'none';
  const previewProfileBgClass =
    PROFILE_BG_CATALOG.find((bg) => bg.key === previewProfileBgKey)?.bgClass || '';

  if (loading) {
    return (
      <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
        <div className="h-32 rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] orbit-skeleton" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-52 rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] orbit-skeleton"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <div className="rounded-2xl border border-rose-500/30 bg-white dark:bg-[#151522] p-6 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
          <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">{error}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadData();
            }}
            className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5 orbit-press"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Tekrar Dene
          </button>
        </div>
      </div>
    );
  }

  const orbBalance = wallet?.orbBalance ?? profile?.orbBalance ?? 0;

  return (
    <div className="p-3 sm:p-5 max-w-7xl mx-auto space-y-4 animate-orbit-enter">
      {/* Header Bar */}
      <section className="rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#A1A1B5]">
            <ShoppingBag className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#C084FC]" />
            <span>ORBIT Kozmetik &amp; Koleksiyon Mağazası</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{inventory.length} sahip olunan ürün</span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold font-display text-slate-900 dark:text-[#F8FAFC]">
            ORBIT Market &amp; Envanter
          </h1>
          <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
            Kazandığın ORBS ile avatar çerçeveleri, unvanlar ve profil görünümleri edin; anında profilinde dene.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D]">
            <button
              type="button"
              onClick={() => setTab('market')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                tab === 'market'
                  ? 'bg-white dark:bg-[#7C3AED] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Market ({products.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('inventory')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                tab === 'inventory'
                  ? 'bg-white dark:bg-[#7C3AED] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              Envanterim ({inventory.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => navigate('/wallet')}
            className="h-9 px-3.5 rounded-lg border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/15 text-amber-600 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Wallet className="w-3.5 h-3.5" />
            <span className="font-mono tabular-nums">{orbBalance.toLocaleString('tr-TR')} ORBS</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Main Market / Inventory Grid */}
        <div className="xl:col-span-8 space-y-4">
          {tab === 'market' ? (
            <>
              {/* Search & Quick Tag Filter */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Çerçeve, unvan, efekt veya ürün ara..."
                    className="w-full h-10 pl-10 pr-3 rounded-xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#7C3AED]"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] overflow-x-auto">
                  {(
                    [
                      { key: 'all', label: 'Tümü' },
                      { key: 'featured', label: 'Öne Çıkan' },
                      { key: 'new', label: 'Yeni' },
                      { key: 'discount', label: 'İndirimli' },
                      { key: 'limited', label: 'Sınırlı' },
                    ] as const
                  ).map((tag) => (
                    <button
                      key={tag.key}
                      type="button"
                      onClick={() => setTagFilter(tag.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        tagFilter === tag.key
                          ? 'bg-white dark:bg-[#7C3AED] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {tag.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Category Strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                    categoryFilter === 'all'
                      ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                      : 'bg-white dark:bg-[#151522] border-slate-200 dark:border-[#29293D] text-slate-600 dark:text-[#A1A1B5] hover:border-[#7C3AED]/50'
                  }`}
                >
                  Tüm Kategoriler
                </button>
                {availableCategories.map((catKey) => {
                  const meta = MARKET_CATEGORY_META[catKey];
                  const active = categoryFilter === catKey;
                  return (
                    <button
                      key={catKey}
                      type="button"
                      onClick={() => setCategoryFilter(catKey)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                        active
                          ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
                          : 'bg-white dark:bg-[#151522] border-slate-200 dark:border-[#29293D] text-slate-600 dark:text-[#A1A1B5] hover:border-[#7C3AED]/50'
                      }`}
                    >
                      {meta?.label || catKey}
                    </button>
                  );
                })}
              </div>

              {/* Products Grid */}
              {filteredProducts.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] p-10 text-center space-y-2.5">
                  <ShoppingBag className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">
                    Aradığın kritere uygun ürün bulunamadı
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setTagFilter('all');
                      setCategoryFilter('all');
                    }}
                    className="h-8 px-3.5 rounded-lg border border-slate-200 dark:border-[#29293D] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#19192A]"
                  >
                    Filtreleri Temizle
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {filteredProducts.map((product) => {
                    const rarityMeta = BADGE_RARITIES[product.rarity] || BADGE_RARITIES.standard;
                    const catMeta = MARKET_CATEGORY_META[product.category];
                    const isPreviewed = previewProduct?.id === product.id;
                    const soldOut =
                      product.stockRemaining !== null && product.stockRemaining <= 0 && !product.owned;
                    const isBusy = busyId === product.id;

                    return (
                      <article
                        key={product.id}
                        className={`rounded-2xl border bg-white dark:bg-[#151522] p-4 flex flex-col justify-between gap-4 transition-colors ${
                          isPreviewed
                            ? 'border-[#A855F7]/70'
                            : 'border-slate-200 dark:border-[#29293D] hover:border-[#7C3AED]/45'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <div className="flex items-center gap-1.5 truncate">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: product.previewColor || rarityMeta.color }}
                              />
                              <span className="font-semibold" style={{ color: rarityMeta.color }}>
                                {rarityMeta.label}
                              </span>
                              <span aria-hidden="true" className="text-slate-400">
                                ·
                              </span>
                              <span className="text-slate-500 dark:text-[#A1A1B5] truncate">
                                {catMeta?.label || product.category}
                              </span>
                            </div>
                            <span className="text-slate-500 dark:text-[#A1A1B5] font-mono tabular-nums shrink-0">
                              {product.isLimited && product.stockRemaining !== null
                                ? `${product.stockRemaining} adet`
                                : product.isNew
                                ? 'Yeni'
                                : product.discountPercent > 0
                                ? `%${product.discountPercent} indirim`
                                : ''}
                            </span>
                          </div>

                          <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">{product.title}</h3>
                          <p className="text-xs text-slate-500 dark:text-[#A1A1B5] leading-relaxed">
                            {product.description}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-slate-200 dark:border-[#29293D] flex items-center justify-between gap-2">
                          <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                            <span className="text-sm font-bold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                              <Coins className="w-3.5 h-3.5" />
                              {product.effectivePriceOrbs.toLocaleString('tr-TR')}
                            </span>
                            {product.discountPercent > 0 && (
                              <span className="text-[11px] line-through text-slate-400">
                                {product.priceOrbs.toLocaleString('tr-TR')}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPreviewProduct(product)}
                              title="Önizlemede Gör"
                              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#29293D] hover:bg-slate-50 dark:hover:bg-[#19192A] text-xs font-medium inline-flex items-center gap-1 orbit-press"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Dene
                            </button>

                            {product.owned ? (
                              product.equipSlot !== 'none' ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleEquipToggle(product, !product.equipped)}
                                  className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap orbit-press ${
                                    product.equipped
                                      ? 'border border-slate-200 dark:border-[#29293D] text-slate-700 dark:text-[#F8FAFC] hover:bg-slate-100 dark:hover:bg-[#19192A]'
                                      : 'bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  {isBusy ? '...' : product.equipped ? 'Çıkar' : 'Kullan'}
                                </button>
                              ) : (
                                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                                  <Check className="w-3.5 h-3.5" />
                                  Sahipsin
                                </span>
                              )
                            ) : soldOut ? (
                              <span className="text-xs font-semibold text-rose-500">Tükendi</span>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmProduct(product)}
                                className="h-8 px-3 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap orbit-press"
                              >
                                Satın Al
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            /* Inventory View */
            <>
              {inventory.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] p-12 text-center space-y-3">
                  <Package className="w-9 h-9 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">Envanterin henüz boş</p>
                  <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                    Marketten çerçeveler, unvanlar veya sohbet efektleri satın aldığında burada tek tıkla
                    kullanabilirsin.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('market')}
                    className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5 orbit-press"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    Market’i Keşfet
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {inventory.map((item) => {
                    const p = item.product;
                    const rarityMeta = BADGE_RARITIES[p.rarity] || BADGE_RARITIES.standard;
                    const catMeta = MARKET_CATEGORY_META[p.category];
                    const isBusy = busyId === p.id;
                    return (
                      <article
                        key={item.id}
                        className={`rounded-2xl border p-4 flex flex-col justify-between gap-3.5 ${
                          item.isEquipped
                            ? 'bg-[#7C3AED]/[0.06] border-[#A855F7]/50'
                            : 'bg-white dark:bg-[#151522] border-slate-200 dark:border-[#29293D]'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-semibold" style={{ color: rarityMeta.color }}>
                              {rarityMeta.label} · {catMeta?.label || p.category}
                            </span>
                            {item.isEquipped && (
                              <span className="font-semibold text-emerald-600 dark:text-emerald-400">Aktif</span>
                            )}
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">{p.title}</h3>
                          <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">{p.description}</p>
                        </div>

                        <div className="pt-3 border-t border-slate-200 dark:border-[#29293D] flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewProduct(p)}
                            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#29293D] hover:bg-slate-50 dark:hover:bg-[#19192A] text-xs font-medium inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Önizle
                          </button>
                          {p.equipSlot !== 'none' ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleEquipToggle(p, !item.isEquipped)}
                              className={`h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 orbit-press ${
                                item.isEquipped
                                  ? 'border border-slate-200 dark:border-[#29293D] hover:bg-slate-100 dark:hover:bg-[#19192A]'
                                  : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                              }`}
                            >
                              {isBusy ? '...' : item.isEquipped ? 'Çıkar' : 'Kullan'}
                            </button>
                          ) : (
                            <span className="text-xs text-slate-500 dark:text-[#A1A1B5]">Koleksiyonluk</span>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Sticky Live Preview Panel */}
        <aside className="xl:col-span-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] overflow-hidden xl:sticky xl:top-4">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-[#29293D] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
              <Sparkles className="w-4 h-4 text-[#A855F7]" />
              <span>Canlı Görünüm Önizlemesi</span>
            </div>
            {previewProduct && (
              <span className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate max-w-[140px]">
                {previewProduct.title}
              </span>
            )}
          </div>

          <div className={previewProfileBgClass}>
            <ProfileBannerSurface
              bannerUrl={profile?.bannerUrl}
              bannerPreset={profile?.bannerPreset}
              bannerColor={profile?.bannerColor}
              profileEffect={previewEffect}
              className="h-24"
            />
            <div className="px-4 pb-4 -mt-8 relative z-[2] space-y-3">
              <div className="ring-4 ring-white dark:ring-[#151522] rounded-full w-fit">
                <UserAvatar
                  src={profile?.avatarUrl}
                  name={profile?.displayName || 'ORBIT Üyesi'}
                  status={profile?.status || 'online'}
                  frame={previewAvatarFrame}
                  size="xl"
                />
              </div>

              <ProfileNameplateSurface styleKey={previewNameplate} className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                    <DisplayNameText name={profile?.displayName || 'ORBIT Üyesi'} styleKey={previewNameStyle} />
                  </h3>
                  {previewTitleMeta && (
                    <span className="text-xs font-semibold" style={{ color: previewTitleMeta.color }}>
                      {previewTitleMeta.label}
                    </span>
                  )}
                </div>
                <p className="text-xs font-mono text-slate-500 dark:text-[#A1A1B5]">
                  @{profile?.username || 'orbit'}#{profile?.discriminator || '0000'}
                </p>
              </ProfileNameplateSurface>

              {/* Sample Chat Bubble Preview */}
              <div className="pt-2 border-t border-slate-200 dark:border-[#29293D] space-y-1.5">
                <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Sohbet Mesajı Önizlemesi</p>
                <div className={`text-xs text-slate-800 dark:text-[#F8FAFC] ${previewChatEffectClass}`}>
                  <span className="font-semibold mr-1.5">{profile?.displayName || 'Sen'}:</span>
                  <span>ORBIT kozmosundan herkese selam!</span>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Purchase Confirmation Dialog */}
      {confirmProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => setConfirmProduct(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] p-5 space-y-4 shadow-2xl animate-orbit-pop"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#7C3AED] dark:text-[#C084FC]">Satın Alma Onayı</p>
                <h3 className="text-lg font-bold font-display text-slate-900 dark:text-[#F8FAFC]">
                  {confirmProduct.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmProduct(null)}
                aria-label="Kapat"
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-[#A1A1B5] leading-relaxed">{confirmProduct.description}</p>

            <div className="rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-[#A1A1B5]">Ürün Fiyatı</span>
                <span className="font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                  {confirmProduct.effectivePriceOrbs.toLocaleString('tr-TR')} ORBS
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-[#A1A1B5]">Mevcut Bakiyen</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-[#F8FAFC]">
                  {orbBalance.toLocaleString('tr-TR')} ORBS
                </span>
              </div>
              <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 dark:border-[#29293D]">
                <span className="text-slate-500 dark:text-[#A1A1B5]">İşlem Sonrası</span>
                <span
                  className={`font-bold font-mono tabular-nums ${
                    orbBalance >= confirmProduct.effectivePriceOrbs
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-500'
                  }`}
                >
                  {(orbBalance - confirmProduct.effectivePriceOrbs).toLocaleString('tr-TR')} ORBS
                </span>
              </div>
            </div>

            {orbBalance < confirmProduct.effectivePriceOrbs ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-rose-500 font-medium">Yetersiz ORBS bakiyesi.</span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmProduct(null);
                    navigate('/tasks');
                  }}
                  className="h-9 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold whitespace-nowrap"
                >
                  Görevlerle ORBS Kazan
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmProduct(null)}
                  className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#19192A]"
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  disabled={busyId === confirmProduct.id}
                  onClick={() => void handleBuy(confirmProduct)}
                  className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5 orbit-press disabled:opacity-60"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  {busyId === confirmProduct.id ? 'İşleniyor...' : 'Satın Almayı Onayla'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
