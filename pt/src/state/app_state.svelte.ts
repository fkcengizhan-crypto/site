import { buildAssets, loadFundamentals, loadMarket, loadSectors } from '../data/market_repository';
import {
  allocation,
  computeTotals,
  isFundAsset,
  netOf,
  taxRateFor,
  viewsFor,
  type AllocationSlice,
  type AssetView,
  type Totals,
} from '../util/math';
import {
  clearState,
  defaultState,
  loadState,
  newPortfolio,
  normalizeState,
  recordSnapshot,
  saveState,
  STORAGE_KEY,
  uid,
} from '../data/data_store';
import { assetPrefix, type ResolvedAsset } from '../data/portfolio_import';
import { todayIso } from '../util/fmt';
import type {
  AppState,
  Asset,
  Category,
  ClosedTrade,
  Currency,
  Holding,
  MarketSnapshot,
  Portfolio,
  Settings,
} from '../models';

export type MarketStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ToastMessage {
  id: number;
  kind: 'ok' | 'err' | 'info';
  text: string;
}

function storageOrNull(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

class AppStore {
  state = $state<AppState>(defaultState());
  assets = $state<Asset[]>([]);
  marketStatus = $state<MarketStatus>('idle');
  marketSource = $state<MarketSnapshot['source']>('bundled');
  marketUpdated = $state('');
  marketError = $state('');
  toast = $state<ToastMessage | null>(null);
  ready = $state(false);

  private fundamentals: Record<string, import('../models').Fundamentals> = {};
  private toastSeq = 0;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  assetIndex = $derived(new Map(this.assets.map((asset) => [asset.id, asset])));
  views = $derived(viewsFor(this.state, this.assets, this.state.selectedPortfolios));
  /**
   * Toplamların kaynağı: açık seçim varsa o portföyler, yoksa yalnızca
   * "toplama dahil" işaretli portföyler.
   */
  totalViews = $derived.by(() => {
    const selected = this.state.selectedPortfolios.filter((id) => id !== '_all');
    if (selected.length > 0) return this.views;
    const included = new Set(
      this.state.portfolios.filter((p) => p.includeInTotal !== false).map((p) => p.id),
    );
    return this.views.filter((view) => included.has(view.portfolioId));
  });
  totals = $derived(computeTotals(this.totalViews));
  slices = $derived(allocation(this.totalViews));
  portfolioViews = $derived(
    this.state.portfolios.map((portfolio) => {
      const list = viewsFor(this.state, this.assets, [portfolio.id]);
      return { portfolio, views: list, totals: computeTotals(list) };
    }),
  );

  async init(): Promise<void> {
    this.state = loadState(storageOrNull());
    this.applySettings();
    this.ready = true;
    await this.loadMarketData(false);
    this.syncSnapshot();
  }

  applySettings(): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const { theme, accent, lang } = this.state.settings;
    const dark =
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    root.dataset.theme = dark ? 'dark' : 'light';
    root.dataset.accent = accent;
    root.lang = lang;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0b1220' : '#f4f6fb');
  }

  persist(): void {
    saveState(storageOrNull(), this.state);
  }

  updateSettings(patch: Partial<Settings>): void {
    this.state.settings = { ...this.state.settings, ...patch };
    this.applySettings();
    this.persist();
  }

  togglePrivacy(): void {
    this.updateSettings({ privacy: !this.state.settings.privacy });
  }

  /** İzleme listesine ekler/çıkarır; yeni durumu döndürür. */
  toggleWatch(assetId: string): boolean {
    const set = new Set(this.state.watchlist ?? []);
    if (set.has(assetId)) set.delete(assetId);
    else set.add(assetId);
    this.state.watchlist = [...set];
    this.persist();
    return set.has(assetId);
  }

  isWatched(assetId: string): boolean {
    return (this.state.watchlist ?? []).includes(assetId);
  }

  showToast(text: string, kind: ToastMessage['kind'] = 'ok'): void {
    this.toastSeq += 1;
    this.toast = { id: this.toastSeq, kind, text };
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast = null;
    }, 3200);
  }

  async loadMarketData(force: boolean): Promise<boolean> {
    this.marketStatus = 'loading';
    this.marketError = '';
    try {
      const [snapshot, fundamentals] = await Promise.all([
        loadMarket(force),
        loadFundamentals(),
      ]);
      this.fundamentals = fundamentals;
      this.assets = buildAssets(snapshot, fundamentals);
      this.marketSource = snapshot.source;
      this.marketUpdated = snapshot.updated;
      this.marketStatus = 'ready';
      this.persist();
      return true;
    } catch (error) {
      this.marketStatus = 'error';
      this.marketError = error instanceof Error ? error.message : 'Bilinmeyen hata';
      if (this.assets.length === 0) {
        const sectors = await loadSectors();
        this.assets = buildAssets(
          {
            updated: '',
            fetchedAt: Date.now(),
            source: 'bundled',
            stocks: [],
            funds: [],
            market: [],
            sectors,
          },
          this.fundamentals,
        );
      }
      return false;
    }
  }

  async refresh(): Promise<boolean> {
    const ok = await this.loadMarketData(true);
    if (ok) {
      this.syncSnapshot();
      this.showToast('Veriler güncellendi.', 'ok');
    } else {
      this.showToast('Güncelleme başarısız; mevcut veriler korundu.', 'err');
    }
    return ok;
  }

  syncSnapshot(): void {
    if (this.assets.length === 0) return;
    const all = viewsFor(this.state, this.assets);
    const total = computeTotals(all).value;
    if (total <= 0) return;
    this.state.snapshots = recordSnapshot(this.state.snapshots, total, todayIso());
    this.persist();
  }

  selectPortfolio(id: string): void {
    this.state.selectedPortfolios = id === '_all' ? [] : [id];
    this.persist();
  }

  /** Çoklu portföy filtresi: seçiliyse çıkarır, değilse ekler. */
  togglePortfolio(id: string): void {
    const current = this.state.selectedPortfolios.filter((x) => x !== '_all');
    this.state.selectedPortfolios = current.includes(id)
      ? current.filter((x) => x !== id)
      : [...current, id];
    this.persist();
  }

  selectAllPortfolios(): void {
    this.state.selectedPortfolios = [];
    this.persist();
  }

  isPortfolioSelected(id: string): boolean {
    const selected = this.state.selectedPortfolios;
    return selected.length === 0 || selected.includes('_all') || selected.includes(id);
  }

  isAllPortfolios(): boolean {
    const selected = this.state.selectedPortfolios;
    return selected.length === 0 || selected.includes('_all');
  }

  setPortfolioIncluded(id: string, included: boolean): void {
    const portfolio = this.state.portfolios.find((p) => p.id === id);
    if (!portfolio) return;
    portfolio.includeInTotal = included;
    this.persist();
  }

  createPortfolio(name: string): Portfolio {
    const portfolio = newPortfolio(name);
    this.state.portfolios.push(portfolio);
    this.persist();
    return portfolio;
  }

  renamePortfolio(id: string, name: string): void {
    const portfolio = this.state.portfolios.find((p) => p.id === id);
    if (!portfolio) return;
    portfolio.name = name.trim() || portfolio.name;
    this.persist();
  }

  deletePortfolio(id: string): void {
    this.state.portfolios = this.state.portfolios.filter((p) => p.id !== id);
    this.state.selectedPortfolios = this.state.selectedPortfolios.filter((p) => p !== id);
    this.persist();
  }

  addHolding(
    portfolioId: string,
    input: { assetId: string; qty: number; cost: number; date?: string; note?: string },
  ): boolean {
    const portfolio = this.state.portfolios.find((p) => p.id === portfolioId);
    if (!portfolio) return false;
    if (!this.assetIndex.has(input.assetId)) return false;
    if (!Number.isFinite(input.qty) || input.qty <= 0) return false;
    if (!Number.isFinite(input.cost) || input.cost < 0) return false;
    const existing = portfolio.holdings.find(
      (h) => h.assetId === input.assetId && !input.note && h.note === undefined,
    );
    if (existing) {
      const totalQty = existing.qty + input.qty;
      existing.cost = (existing.cost * existing.qty + input.cost * input.qty) / totalQty;
      existing.qty = totalQty;
    } else {
      portfolio.holdings.push({
        id: uid('h'),
        assetId: input.assetId,
        qty: input.qty,
        cost: input.cost,
        date: input.date,
        note: input.note,
      });
    }
    this.persist();
    this.syncSnapshot();
    return true;
  }

  updateHolding(portfolioId: string, holdingId: string, patch: Partial<Holding>): void {
    const portfolio = this.state.portfolios.find((p) => p.id === portfolioId);
    const holding = portfolio?.holdings.find((h) => h.id === holdingId);
    if (!holding) return;
    if (typeof patch.qty === 'number' && Number.isFinite(patch.qty) && patch.qty > 0) {
      holding.qty = patch.qty;
    }
    if (typeof patch.cost === 'number' && Number.isFinite(patch.cost) && patch.cost >= 0) {
      holding.cost = patch.cost;
    }
    if (patch.date !== undefined) holding.date = patch.date || undefined;
    if (patch.note !== undefined) holding.note = patch.note || undefined;
    this.persist();
    this.syncSnapshot();
  }

  removeHolding(portfolioId: string, holdingId: string): void {
    const portfolio = this.state.portfolios.find((p) => p.id === portfolioId);
    if (!portfolio) return;
    portfolio.holdings = portfolio.holdings.filter((h) => h.id !== holdingId);
    this.persist();
    this.syncSnapshot();
  }

  closeHolding(
    portfolioId: string,
    holdingId: string,
    input: { qty: number; sellPrice: number; sellDate: string; taxRate?: number },
  ): ClosedTrade | null {
    const portfolio = this.state.portfolios.find((p) => p.id === portfolioId);
    const holding = portfolio?.holdings.find((h) => h.id === holdingId);
    if (!portfolio || !holding) return null;
    const asset = this.assetIndex.get(holding.assetId);
    if (!asset) return null;
    const qty = Math.min(input.qty, holding.qty);
    if (!Number.isFinite(qty) || qty <= 0) return null;
    if (!Number.isFinite(input.sellPrice) || input.sellPrice < 0) return null;
    const rate =
      input.taxRate != null && Number.isFinite(input.taxRate)
        ? input.taxRate
        : isFundAsset(asset)
          ? taxRateFor(holding.date, asset.fundType ?? asset.name)
          : 0;
    const trade: ClosedTrade = {
      id: uid('t'),
      assetId: asset.id,
      symbol: asset.symbol,
      name: asset.name,
      category: asset.category,
      portfolioId: portfolio.id,
      portfolioName: portfolio.name,
      qty,
      buyPrice: holding.cost,
      sellPrice: input.sellPrice,
      buyDate: holding.date ?? '',
      sellDate: input.sellDate,
      taxRate: rate,
      fundType: asset.fundType ?? null,
    };
    this.state.closedTrades.push(trade);
    if (qty >= holding.qty - 1e-9) {
      portfolio.holdings = portfolio.holdings.filter((h) => h.id !== holding.id);
    } else {
      holding.qty -= qty;
    }
    this.persist();
    this.syncSnapshot();
    return trade;
  }

  updateTrade(id: string, patch: Partial<ClosedTrade>): void {
    const trade = this.state.closedTrades.find((t) => t.id === id);
    if (!trade) return;
    if (typeof patch.qty === 'number' && patch.qty > 0) trade.qty = patch.qty;
    if (typeof patch.buyPrice === 'number' && patch.buyPrice >= 0) trade.buyPrice = patch.buyPrice;
    if (typeof patch.sellPrice === 'number' && patch.sellPrice >= 0) trade.sellPrice = patch.sellPrice;
    if (typeof patch.buyDate === 'string') trade.buyDate = patch.buyDate;
    if (typeof patch.sellDate === 'string') trade.sellDate = patch.sellDate;
    if (typeof patch.taxRate === 'number' && patch.taxRate >= 0) trade.taxRate = patch.taxRate;
    this.persist();
  }

  removeTrade(id: string): void {
    this.state.closedTrades = this.state.closedTrades.filter((t) => t.id !== id);
    this.persist();
  }

  totalNet(): number {
    return this.state.closedTrades.reduce((sum, trade) => sum + netOf(trade), 0);
  }

  exportState(): AppState {
    return normalizeState(this.state);
  }

  importState(next: AppState): void {
    this.state = normalizeState(next);
    this.applySettings();
    this.persist();
    this.syncSnapshot();
  }

  reset(): void {
    clearState(storageOrNull());
    this.state = defaultState();
    this.applySettings();
    this.persist();
  }

  assetById(id: string): Asset | undefined {
    return this.assetIndex.get(id);
  }

  /** 1 birim seçili para biriminin TL karşılığı. */
  rateFor(currency: Currency): number {
    if (currency === 'TL') return 1;
    const key = currency === 'USD' ? 'market:Dolar' : 'market:Euro';
    const price = this.assetIndex.get(key)?.price;
    return price && price > 0 ? price : 1;
  }

  /**
   * Flutter yedeğindeki `kod` + `tip` çiftini mevcut varlıklarla eşler.
   * Önce birebir kimlik, sonra sembol/ad karşılaştırması.
   */
  resolveAsset(category: Category, code: string): ResolvedAsset | null {
    const trimmed = code.trim();
    if (!trimmed) return null;
    const direct = this.assetIndex.get(`${assetPrefix(category)}:${trimmed}`);
    if (direct) return { id: direct.id, name: direct.name };

    const normalize = (value: string) =>
      value.toLocaleLowerCase('tr').replace(/[^a-z0-9çğıöşü]/g, '');
    const target = normalize(trimmed);
    if (!target) return null;
    for (const asset of this.assets) {
      if (asset.category !== category) continue;
      if (normalize(asset.symbol) === target || normalize(asset.name) === target) {
        return { id: asset.id, name: asset.name };
      }
    }
    return null;
  }

  categoryCounts(): Map<Category, number> {
    const map = new Map<Category, number>();
    for (const view of this.views) {
      map.set(view.asset.category, (map.get(view.asset.category) ?? 0) + 1);
    }
    return map;
  }

  viewsForPortfolio(portfolioId: string): AssetView[] {
    return viewsFor(this.state, this.assets, [portfolioId]);
  }

  viewsForAsset(assetId: string): AssetView[] {
    return viewsFor(this.state, this.assets).filter((view) => view.asset.id === assetId);
  }

  get storageKey(): string {
    return STORAGE_KEY;
  }
}

export const app = new AppStore();
export type { AssetView, Totals, AllocationSlice };
