<script lang="ts">
  import { app } from '../lib/store.svelte';
  import { ui } from '../lib/ui.svelte';
  import { t, unit } from '../lib/i18n';
  import {
    badgeText,
    currencySymbol,
    fmtCompact,
    fmtDate,
    fmtMoney,
    fmtPct,
    fmtPctPlain,
    fmtQty,
    parseLocaleNumber,
  } from '../lib/format';
  import {
    CATEGORY_COLOR,
    CATEGORY_ORDER,
    computeTotals,
    pnlClass,
    type AssetView,
    type Totals,
  } from '../lib/math';
  import type { Asset, Category, Holding } from '../lib/types';
  import Icon from '../components/Icon.svelte';
  import Money from '../components/Money.svelte';
  import Donut from '../components/Donut.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import Modal from '../components/Modal.svelte';
  import AddAssetModal from '../components/AddAssetModal.svelte';
  import ClosePositionModal from '../components/ClosePositionModal.svelte';
  import PortfolioFilter from '../components/PortfolioFilter.svelte';

  type SortKey = 'symbol' | 'qty' | 'cost' | 'price' | 'value' | 'pl' | 'day';
  type GroupMode = 'none' | 'portfolio' | 'category';
  type StatusFilter = 'all' | 'profit' | 'loss';

  interface AssetGroup {
    key: string;
    label: string;
    color: string | null;
    views: AssetView[];
    totals: Totals;
  }

  const lang = $derived(app.state.settings.lang);
  const settings = $derived(app.state.settings);
  const views = $derived(app.views);
  const totals = $derived(app.totals);
  const watched = $derived(new Set(app.state.watchlist ?? []));
  const loading = $derived(
    !app.ready || (app.marketStatus === 'loading' && app.assets.length === 0),
  );

  let query = $state('');
  let category = $state<Category | 'all'>('all');
  let status = $state<StatusFilter>('all');
  let sortKey = $state<SortKey>('value');
  let sortDir = $state<'asc' | 'desc'>('desc');
  let groupMode = $state<GroupMode>('none');
  let expanded = $state<string | null>(null);

  let addOpen = $state(false);
  let addSeed = $state<string | null>(null);
  let portfolioOpen = $state(false);
  let portfolioName = $state('');
  let portfolioError = $state('');
  let editTarget = $state<AssetView | null>(null);
  let closeTarget = $state<AssetView | null>(null);
  let deleteTarget = $state<AssetView | null>(null);

  let editQty = $state('');
  let editCost = $state('');
  let editDate = $state('');
  let editNote = $state('');
  let editError = $state('');

  function fold(value: string): string {
    return value
      .toLocaleLowerCase('tr')
      .replace(/ı/g, 'i')
      .replace(/ş/g, 's')
      .replace(/ğ/g, 'g')
      .replace(/ü/g, 'u')
      .replace(/ö/g, 'o')
      .replace(/ç/g, 'c')
      .replace(/â/g, 'a')
      .replace(/î/g, 'i')
      .replace(/û/g, 'u');
  }

  function compactMoney(value: number): string {
    if (settings.privacy) return '••••';
    const converted = value / app.rateFor(settings.currency);
    return `${fmtCompact(converted, lang)} ${currencySymbol(settings.currency)}`;
  }

  const categoryStats = $derived.by(() => {
    const counts = new Map<Category, number>();
    for (const view of views) {
      counts.set(view.asset.category, (counts.get(view.asset.category) ?? 0) + 1);
    }
    return app.slices.map((slice) => ({
      ...slice,
      count: counts.get(slice.category) ?? 0,
    }));
  });

  const donutSlices = $derived(
    categoryStats.map((stat) => ({
      label: t(lang, `cat.${stat.category}`),
      value: stat.value,
      color: CATEGORY_COLOR[stat.category],
    })),
  );

  const allTotals = $derived.by(() => {
    let value = 0;
    let cost = 0;
    let count = 0;
    for (const item of app.portfolioViews) {
      // Toplam dışı bırakılan portföyler genel toplama katılmaz.
      if (item.portfolio.includeInTotal === false) continue;
      value += item.totals.value;
      cost += item.totals.cost;
      count += item.views.length;
    }
    const pl = value - cost;
    return {
      value,
      cost,
      pl,
      plPct: cost > 0 ? (pl / cost) * 100 : 0,
      count,
    };
  });

  const largest = $derived([...views].sort((a, b) => b.value - a.value)[0] ?? null);
  const topPositions = $derived(
    [...views].sort((a, b) => b.value - a.value).slice(0, 3),
  );

  const filtered = $derived.by(() => {
    const q = fold(query.trim());
    const list = views.filter((view) => {
      if (category !== 'all' && view.asset.category !== category) return false;
      if (status === 'profit' && view.pl <= 0) return false;
      if (status === 'loss' && view.pl >= 0) return false;
      if (!q) return true;
      return (
        fold(view.asset.symbol).includes(q) ||
        fold(view.asset.name).includes(q) ||
        fold(view.portfolioName).includes(q) ||
        fold(view.asset.sector ?? '').includes(q)
      );
    });
    const dir = sortDir === 'asc' ? 1 : -1;
    return list.sort((a, b) => {
      switch (sortKey) {
        case 'symbol':
          return a.asset.symbol.localeCompare(b.asset.symbol, 'tr') * dir;
        case 'qty':
          return (a.qty - b.qty) * dir;
        case 'cost':
          return (a.holding.cost - b.holding.cost) * dir;
        case 'price':
          return (a.asset.price - b.asset.price) * dir;
        case 'pl':
          return (a.pl - b.pl) * dir;
        case 'day':
          return (a.daily - b.daily) * dir;
        default:
          return (a.value - b.value) * dir;
      }
    });
  });

  const filteredTotals = $derived(computeTotals(filtered));
  const excludedCount = $derived(
    app.state.portfolios.filter((portfolio) => portfolio.includeInTotal === false).length,
  );

  /**
   * Portföyde olmayan varlıklar listenin devamında gelir; sıra
   * TL → Mevduat → Döviz → Altın → Kripto → Hisse → Fon.
   */
  const heldIds = $derived(new Set(views.map((view) => view.asset.id)));
  const MARKET_PAGE = 12;
  const MARKET_STEP = 30;
  let marketLimits = $state<Record<string, number>>({});

  const marketRows = $derived.by(() => {
    if (groupMode !== 'none') return [];
    const q = fold(query.trim());
    return app.assets
      .filter((asset) => !heldIds.has(asset.id))
      .filter((asset) => category === 'all' || asset.category === category)
      .filter(
        (asset) =>
          !q ||
          fold(asset.symbol).includes(q) ||
          fold(asset.name).includes(q) ||
          fold(asset.sector ?? '').includes(q),
      )
      .sort((a, b) => {
        const order =
          CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category);
        return order !== 0 ? order : a.symbol.localeCompare(b.symbol, 'tr');
      });
  });
  /** Piyasa satırları, kategori başlıkları altında sıralı; her kategori kendi sayfasında. */
  const visibleMarketGroups = $derived.by(() => {
    const map = new Map<Category, Asset[]>();
    for (const asset of marketRows) {
      const list = map.get(asset.category);
      if (list) list.push(asset);
      else map.set(asset.category, [asset]);
    }
    return CATEGORY_ORDER.filter((cat) => map.has(cat)).map((cat) => {
      const all = map.get(cat) ?? [];
      const limit = marketLimits[cat] ?? MARKET_PAGE;
      return {
        category: cat,
        assets: all.slice(0, limit),
        total: all.length,
        limit,
      };
    });
  });

  /** Kategori çipleri piyasadaki tüm varlıkları saysın. */
  const filterCategories = $derived.by(() => {
    const counts = new Map<Category, number>();
    for (const asset of app.assets) {
      counts.set(asset.category, (counts.get(asset.category) ?? 0) + 1);
    }
    return CATEGORY_ORDER.filter((cat) => (counts.get(cat) ?? 0) > 0).map((cat) => ({
      category: cat,
      count: counts.get(cat) ?? 0,
    }));
  });

  const groups = $derived.by((): AssetGroup[] => {
    if (groupMode === 'none') {
      return [
        {
          key: 'all',
          label: '',
          color: null,
          views: filtered,
          totals: filteredTotals,
        },
      ];
    }
    const map = new Map<string, AssetGroup>();
    for (const view of filtered) {
      const key = groupMode === 'portfolio' ? view.portfolioId : view.asset.category;
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          label:
            groupMode === 'portfolio'
              ? view.portfolioName
              : t(lang, `cat.${view.asset.category}`),
          color:
            groupMode === 'category' ? CATEGORY_COLOR[view.asset.category] : null,
          views: [],
          totals: computeTotals([]),
        };
        map.set(key, group);
      }
      group.views.push(view);
    }
    const list = [...map.values()];
    for (const group of list) group.totals = computeTotals(group.views);
    if (groupMode === 'portfolio') {
      const order = new Map(app.state.portfolios.map((portfolio, index) => [portfolio.id, index]));
      list.sort((a, b) => (order.get(a.key) ?? 0) - (order.get(b.key) ?? 0));
    } else {
      list.sort(
        (a, b) =>
          CATEGORY_ORDER.indexOf(a.key as Category) -
          CATEGORY_ORDER.indexOf(b.key as Category),
      );
    }
    return list;
  });

  const hasFilters = $derived(
    query.trim() !== '' || category !== 'all' || status !== 'all',
  );

  $effect(() => {
    if (!ui.addAssetOpen) return;
    addOpen = true;
    ui.closeAddAsset();
  });

  function toggleSort(key: SortKey): void {
    if (sortKey === key) {
      sortDir = sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      sortKey = key;
      sortDir = key === 'symbol' ? 'asc' : 'desc';
    }
  }

  function arrow(key: SortKey): string {
    if (sortKey !== key) return '';
    return sortDir === 'asc' ? '▲' : '▼';
  }

  function pickCategory(next: Category | 'all'): void {
    category = category === next ? 'all' : next;
    expanded = null;
    marketLimits = {};
  }

  function setStatus(next: StatusFilter): void {
    status = next;
    expanded = null;
    marketLimits = {};
  }

  function resetFilters(): void {
    query = '';
    category = 'all';
    status = 'all';
    expanded = null;
    marketLimits = {};
  }

  function showMoreMarket(cat: Category): void {
    marketLimits = {
      ...marketLimits,
      [cat]: (marketLimits[cat] ?? MARKET_PAGE) + MARKET_STEP,
    };
  }

  function selectPortfolio(id: string): void {
    app.selectPortfolio(id);
    expanded = null;
  }

  function togglePortfolio(id: string): void {
    app.togglePortfolio(id);
    expanded = null;
  }

  function toggleExpand(id: string): void {
    expanded = expanded === id ? null : id;
  }

  function openEdit(view: AssetView): void {
    editTarget = view;
    editQty = String(view.qty);
    editCost = String(view.holding.cost);
    editDate = view.holding.date ?? '';
    editNote = view.holding.note ?? '';
    editError = '';
  }

  function saveEdit(): void {
    if (!editTarget) return;
    const qty = parseLocaleNumber(editQty);
    const cost = parseLocaleNumber(editCost);
    if (qty == null || qty <= 0) {
      editError = t(lang, 'assets.errorQty');
      return;
    }
    if (cost == null || cost < 0) {
      editError = t(lang, 'assets.errorCost');
      return;
    }
    const patch: Partial<Holding> = { qty, cost, date: editDate, note: editNote };
    app.updateHolding(editTarget.portfolioId, editTarget.holding.id, patch);
    app.showToast(t(lang, 'assets.updated'));
    editTarget = null;
  }

  function confirmDelete(): void {
    if (!deleteTarget) return;
    app.removeHolding(deleteTarget.portfolioId, deleteTarget.holding.id);
    app.showToast(t(lang, 'assets.removed'));
    deleteTarget = null;
  }

  function openAdd(seed?: string): void {
    if (app.state.portfolios.length === 0) app.createPortfolio('Ana Portföy');
    addSeed = seed ?? null;
    addOpen = true;
  }

  function openPortfolio(): void {
    portfolioName = '';
    portfolioError = '';
    portfolioOpen = true;
  }

  function addPortfolio(): void {
    const name = portfolioName.trim();
    if (!name) {
      portfolioError = t(lang, 'portfolio.nameRequired');
      return;
    }
    const exists = app.state.portfolios.some(
      (portfolio) =>
        portfolio.name.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'),
    );
    if (exists) {
      portfolioError = t(lang, 'portfolio.duplicate');
      return;
    }
    app.createPortfolio(name);
    app.showToast(t(lang, 'portfolio.added'));
    portfolioOpen = false;
  }
</script>

<div class="page-head">
  <div class="col">
    <h1 class="page-title">{t(lang, 'assets.title')}</h1>
    <p class="page-sub">{t(lang, 'assets.subtitle')}</p>
  </div>
  <div class="row wrap">
    <button class="btn btn-sm" onclick={openPortfolio}>
      <Icon name="layers" size={15} />
      {t(lang, 'portfolio.add')}
    </button>
    <a class="btn btn-sm" href="#/market">
      <Icon name="chart" size={15} />
      {t(lang, 'nav.market')}
    </a>
  </div>
</div>

{#if loading}
  <div class="grid grid-kpi assets-kpis">
    {#each Array(5) as _}
      <div class="sk sk-card"></div>
    {/each}
  </div>
  <div class="sk" style="height:300px;border-radius:18px"></div>
{:else if views.length === 0}
  <div class="card">
    <EmptyState
      icon="assets"
      title={t(lang, 'dash.noHoldings')}
      text={t(lang, 'assets.emptyText')}
    >
      <div class="row wrap" style="justify-content:center">
        {#if app.portfolioViews.some((item) => item.views.length > 0)}
          <button class="btn" onclick={() => selectPortfolio('_all')}>
            {t(lang, 'assets.allPortfolios')}
          </button>
        {/if}
        <button class="btn btn-primary" onclick={() => openAdd()}>
          <Icon name="plus" size={16} />
          {t(lang, 'assets.add')}
        </button>
      </div>
    </EmptyState>
  </div>
{:else}
  <div class="grid grid-kpi assets-kpis">
    <div class="kpi">
      <span class="kpi-label"><Icon name="wallet" size={14} />{t(lang, 'dash.totalValue')}</span>
      <span class="kpi-value"><Money value={totals.value} /></span>
      <span class="kpi-meta">
        <span class="delta {pnlClass(totals.dailyPct)}">{fmtPct(totals.dailyPct, lang)}</span>
        <span>{t(lang, 'dash.today')}</span>
      </span>
    </div>
    <div class="kpi">
      <span class="kpi-label"><Icon name="chart" size={14} />{t(lang, 'assets.dailyPl')}</span>
      <span class="kpi-value" class:pos={totals.daily > 0} class:neg={totals.daily < 0}>
        <Money value={totals.daily} sign />
      </span>
      <span class="kpi-meta">
        <span class="delta {pnlClass(totals.daily)}">{fmtPct(totals.dailyPct, lang)}</span>
        <span>{t(lang, 'dash.vsYesterday')}</span>
      </span>
    </div>
    <div class="kpi">
      <span class="kpi-label"><Icon name="percent" size={14} />{t(lang, 'dash.totalPl')}</span>
      <span class="kpi-value" class:pos={totals.pl > 0} class:neg={totals.pl < 0}>
        <Money value={totals.pl} sign />
      </span>
      <span class="kpi-meta">
        <span class="delta {pnlClass(totals.plPct)}">{fmtPct(totals.plPct, lang)}</span>
        <span>{t(lang, 'dash.cost')} <Money value={totals.cost} /></span>
      </span>
    </div>
    <div class="kpi">
      <span class="kpi-label"><Icon name="tag" size={14} />{t(lang, 'assets.costBasis')}</span>
      <span class="kpi-value"><Money value={totals.cost} /></span>
      <span class="kpi-meta">
        <span>{t(lang, 'assets.avgPerPosition')}</span>
        <span class="strong"><Money value={totals.count > 0 ? totals.cost / totals.count : 0} /></span>
      </span>
    </div>
    <div class="kpi">
      <span class="kpi-label"><Icon name="layers" size={14} />{t(lang, 'assets.positions')}</span>
      <span class="kpi-value num">{totals.count}</span>
      <span class="kpi-meta">
        <span class="small dim">
          {categoryStats.length} {unit(lang, 'unit.category', categoryStats.length)} ·
          {app.state.portfolios.length} {unit(lang, 'unit.portfolio', app.state.portfolios.length)}
        </span>
      </span>
    </div>
  </div>

  <div class="grid grid-2">
    <section class="card alloc-card">
      <div class="card-head">
        <div class="col" style="gap:1px">
          <h2 class="card-title">{t(lang, 'assets.allocation')}</h2>
          <span class="card-sub">
            {categoryStats.length} {unit(lang, 'unit.category', categoryStats.length)}
          </span>
        </div>
        {#if largest}
          <span class="badge">{t(lang, 'assets.largest')}: {largest.asset.symbol}</span>
        {/if}
      </div>
      <div class="donut-wrap">
        <Donut
          slices={donutSlices}
          size={164}
          thickness={19}
          centerValue={compactMoney(totals.value)}
          centerLabel={t(lang, 'common.total')}
        />
        <div class="col grow" style="gap:1px;min-width:168px">
          {#each categoryStats as stat (stat.category)}
            <button
              type="button"
              class="legend-btn"
              class:active={category === stat.category}
              onclick={() => pickCategory(stat.category)}
              aria-pressed={category === stat.category}
            >
              <span class="legend-item">
                <span class="legend-swatch" style={`background:${CATEGORY_COLOR[stat.category]}`}></span>
                {t(lang, `cat.${stat.category}`)}
                <span class="tiny dim">· {stat.count}</span>
              </span>
              <span class="col" style="align-items:flex-end;gap:0">
                <span class="small strong num">{fmtPctPlain(stat.pct, lang, 1)}</span>
                <span class="tiny dim num">{compactMoney(stat.value)}</span>
              </span>
            </button>
          {/each}
        </div>
      </div>
      {#if topPositions.length > 0}
        <div class="top-list">
          <span class="label" style="margin:0">{t(lang, 'assets.topPositions')}</span>
          {#each topPositions as view (view.holding.id)}
            <a class="top-row" href={`#/asset/${encodeURIComponent(view.asset.id)}`}>
              <span class="symbol-badge soft">{badgeText(view.asset.symbol)}</span>
              <span class="col grow" style="gap:0;min-width:0">
                <span class="small strong truncate">{view.asset.symbol}</span>
                <span class="tiny dim truncate">{view.portfolioName}</span>
              </span>
              <span class="col" style="align-items:flex-end;gap:0">
                <span class="small strong num"><Money value={view.value} /></span>
                <span class="tiny num dim">{fmtPctPlain(view.weight * 100, lang, 1)}</span>
              </span>
            </a>
          {/each}
        </div>
      {/if}
    </section>

    <section class="card">
      <div class="card-head">
        <div class="col" style="gap:1px">
          <h2 class="card-title">{t(lang, 'assets.byPortfolio')}</h2>
          <span class="card-sub">
            {app.state.portfolios.length} {unit(lang, 'unit.portfolio', app.state.portfolios.length)}
          </span>
        </div>
        <button
          type="button"
          class="btn btn-ghost btn-sm"
          class:active={app.isAllPortfolios()}
          onclick={() => selectPortfolio('_all')}
        >
          {t(lang, 'assets.allPortfolios')}
        </button>
      </div>
      <div class="alloc-list">
        <button
          type="button"
          class="alloc-row"
          class:active={app.isAllPortfolios()}
          onclick={() => selectPortfolio('_all')}
          aria-pressed={app.isAllPortfolios()}
        >
          <span class="alloc-top">
            <span class="strong truncate">{t(lang, 'assets.allPortfolios')}</span>
            <span class="small strong num"><Money value={allTotals.value} /></span>
          </span>
          <span class="alloc-bar">
            <span class="alloc-fill" style="width:100%"></span>
          </span>
          <span class="alloc-meta">
            <span class="tiny dim">
              {allTotals.count} {t(lang, 'assets.holdingsCount')}
            </span>
            <span class="tiny num" class:pos={allTotals.pl > 0} class:neg={allTotals.pl < 0}>
              {fmtPct(allTotals.plPct, lang)}
            </span>
          </span>
        </button>
        {#each app.portfolioViews as item (item.portfolio.id)}
          {@const share =
            item.portfolio.includeInTotal === false || allTotals.value <= 0
              ? 0
              : (item.totals.value / allTotals.value) * 100}
          <button
            type="button"
            class="alloc-row"
            class:active={!app.isAllPortfolios() && app.isPortfolioSelected(item.portfolio.id)}
            onclick={() => togglePortfolio(item.portfolio.id)}
            aria-pressed={!app.isAllPortfolios() && app.isPortfolioSelected(item.portfolio.id)}
          >
            <span class="alloc-top">
              <span class="row" style="gap:6px;min-width:0">
                <span class="strong truncate">{item.portfolio.name}</span>
                {#if item.portfolio.includeInTotal === false}
                  <span class="badge">{t(lang, 'portfolio.excluded')}</span>
                {/if}
              </span>
              <span class="small strong num"><Money value={item.totals.value} /></span>
            </span>
            <span class="alloc-bar">
              <span class="alloc-fill" style={`width:${Math.min(share, 100)}%`}></span>
            </span>
            <span class="alloc-meta">
              <span class="tiny dim">
                {item.views.length} {t(lang, 'assets.holdingsCount')} ·
                {fmtPctPlain(share, lang, 1)}
              </span>
              <span class="tiny num" class:pos={item.totals.pl > 0} class:neg={item.totals.pl < 0}>
                {fmtPct(item.totals.plPct, lang)}
              </span>
            </span>
          </button>
        {/each}
      </div>
    </section>
  </div>

  <div class="card flush">
    <div class="row wrap filter-bar">
      <div class="search grow" style="max-width:340px;min-width:190px">
        <Icon name="search" size={16} />
        <input
          class="input"
          type="search"
          bind:value={query}
          oninput={() => (marketLimits = {})}
          placeholder={t(lang, 'assets.searchPlaceholder')}
          aria-label={t(lang, 'common.search')}
        />
      </div>
      <div class="row wrap" style="gap:6px;margin-left:auto">
        {#if excludedCount > 0 && app.isAllPortfolios()}
          <span class="chip" title={t(lang, 'settings.includeInTotalOff')}>
            <Icon name="alert" size={13} />
            {t(lang, 'assets.excludedNote', { n: excludedCount })}
          </span>
        {/if}
        <PortfolioFilter compact />
        <select
          class="select"
          style="width:auto"
          value={sortKey}
          onchange={(event) => (sortKey = event.currentTarget.value as SortKey)}
          aria-label={t(lang, 'assets.sort')}
        >
          <option value="value">{t(lang, 'assets.sortValue')}</option>
          <option value="pl">{t(lang, 'assets.sortPl')}</option>
          <option value="day">{t(lang, 'assets.sortDay')}</option>
          <option value="qty">{t(lang, 'assets.sortQty')}</option>
          <option value="cost">{t(lang, 'assets.sortCost')}</option>
          <option value="price">{t(lang, 'assets.sortPrice')}</option>
          <option value="symbol">{t(lang, 'assets.sortSymbol')}</option>
        </select>
        <button
          class="btn btn-icon"
          onclick={() => (sortDir = sortDir === 'asc' ? 'desc' : 'asc')}
          aria-label={sortDir === 'asc' ? t(lang, 'market.asc') : t(lang, 'market.desc')}
          title={sortDir === 'asc' ? t(lang, 'market.asc') : t(lang, 'market.desc')}
        >
          {sortDir === 'asc' ? '▲' : '▼'}
        </button>
        <select
          class="select"
          style="width:auto"
          value={groupMode}
          onchange={(event) => {
            groupMode = event.currentTarget.value as GroupMode;
            expanded = null;
          }}
          aria-label={t(lang, 'assets.group')}
        >
          <option value="none">{t(lang, 'assets.groupNone')}</option>
          <option value="portfolio">{t(lang, 'assets.groupPortfolio')}</option>
          <option value="category">{t(lang, 'assets.groupCategory')}</option>
        </select>
        <button class="btn btn-primary btn-sm" onclick={() => openAdd()}>
          <Icon name="plus" size={15} />
          <span class="hide-sm">{t(lang, 'assets.add')}</span>
        </button>
      </div>
    </div>

    <div class="row wrap filter-bar">
      <div class="row wrap" style="gap:6px">
        <button class="chip" class:active={category === 'all'} onclick={() => pickCategory('all')}>
          {t(lang, 'common.all')}
        </button>
        {#each filterCategories as stat (stat.category)}
          <button
            class="chip"
            class:active={category === stat.category}
            onclick={() => pickCategory(stat.category)}
            aria-pressed={category === stat.category}
          >
            <span class="legend-swatch" style={`background:${CATEGORY_COLOR[stat.category]}`}></span>
            {t(lang, `cat.${stat.category}`)}
            <span class="tiny dim">{stat.count}</span>
          </button>
        {/each}
      </div>
      <div class="row wrap" style="gap:6px;margin-left:auto">
        <button class="chip" class:active={status === 'all'} onclick={() => setStatus('all')}>
          {t(lang, 'common.all')}
        </button>
        <button class="chip" class:active={status === 'profit'} onclick={() => setStatus('profit')}>
          <span class="pos">▲</span>
          {t(lang, 'assets.statusProfit')}
        </button>
        <button class="chip" class:active={status === 'loss'} onclick={() => setStatus('loss')}>
          <span class="neg">▼</span>
          {t(lang, 'assets.statusLoss')}
        </button>
        {#if hasFilters}
          <button class="btn btn-ghost btn-sm" onclick={resetFilters}>
            <Icon name="x" size={13} />
            {t(lang, 'assets.resetFilters')}
          </button>
        {/if}
      </div>
      <span class="small dim filter-count">
        {t(lang, 'assets.resultCount', { n: filtered.length })} ·
        <Money value={filteredTotals.value} />
      </span>
    </div>

    {#if filtered.length === 0}
      <EmptyState icon="search" title={t(lang, 'assets.noMatch')} text={t(lang, 'assets.noMatchText')}>
        <button class="btn" onclick={resetFilters}>{t(lang, 'assets.resetFilters')}</button>
      </EmptyState>
    {:else}
      <div class="table-wrap desktop-only">
        <table class="data">
          <thead>
            <tr>
              <th class="sortable" onclick={() => toggleSort('symbol')}>
                {t(lang, 'assets.name')}<span class="arrow">{arrow('symbol')}</span>
              </th>
              <th class="hide-sm">{t(lang, 'assets.category')}</th>
              <th class="sortable align-right" onclick={() => toggleSort('qty')}>
                {t(lang, 'assets.qty')}<span class="arrow">{arrow('qty')}</span>
              </th>
              <th class="sortable align-right" onclick={() => toggleSort('cost')}>
                {t(lang, 'assets.avgCost')}<span class="arrow">{arrow('cost')}</span>
              </th>
              <th class="sortable align-right" onclick={() => toggleSort('price')}>
                {t(lang, 'assets.price')}<span class="arrow">{arrow('price')}</span>
              </th>
              <th class="sortable align-right" onclick={() => toggleSort('value')}>
                {t(lang, 'assets.value')}<span class="arrow">{arrow('value')}</span>
              </th>
              <th class="sortable align-right" onclick={() => toggleSort('pl')}>
                {t(lang, 'assets.pl')}<span class="arrow">{arrow('pl')}</span>
              </th>
              <th class="align-right">{t(lang, 'common.actions')}</th>
            </tr>
          </thead>
          {#each groups as group (group.key)}
            <tbody>
              {#if groupMode !== 'none'}
                <tr class="group-row">
                  <td colspan="8">
                    <div class="group-head">
                      {#if group.color}
                        <span class="legend-swatch" style={`background:${group.color}`}></span>
                      {/if}
                      <span class="strong">{group.label}</span>
                      <span class="badge">{group.views.length}</span>
                      <span class="grow"></span>
                      <span class="tiny dim">{t(lang, 'assets.groupSubtotal')}</span>
                      <span class="strong num"><Money value={group.totals.value} /></span>
                      <span
                        class="small num"
                        class:pos={group.totals.pl > 0}
                        class:neg={group.totals.pl < 0}
                      >
                        {fmtPct(group.totals.plPct, lang)}
                      </span>
                    </div>
                  </td>
                </tr>
              {/if}
              {#each group.views as view (view.holding.id)}
                <tr class:expanded-row={expanded === view.holding.id}>
                  <td>
                    <div class="row" style="gap:4px;min-width:0">
                      <button
                        class="btn btn-ghost btn-icon btn-sm expand-btn"
                        class:open={expanded === view.holding.id}
                        onclick={() => toggleExpand(view.holding.id)}
                        aria-expanded={expanded === view.holding.id}
                        aria-label={t(lang, expanded === view.holding.id ? 'assets.collapse' : 'assets.expand')}
                        title={t(lang, expanded === view.holding.id ? 'assets.collapse' : 'assets.expand')}
                      >
                        <Icon name="chevronDown" size={14} />
                      </button>
                      <button
                        class="btn btn-ghost btn-icon btn-sm star-btn"
                        class:on={watched.has(view.asset.id)}
                        onclick={() => app.toggleWatch(view.asset.id)}
                        aria-pressed={watched.has(view.asset.id)}
                        aria-label={t(lang, watched.has(view.asset.id) ? 'assets.unwatch' : 'assets.watch')}
                        title={t(lang, watched.has(view.asset.id) ? 'assets.unwatch' : 'assets.watch')}
                      >
                        <Icon name="star" size={14} />
                      </button>
                      <a class="cell-symbol" href={`#/asset/${encodeURIComponent(view.asset.id)}`}>
                        <span
                          class="symbol-badge"
                          style={`background:linear-gradient(140deg, ${CATEGORY_COLOR[view.asset.category]}, color-mix(in srgb, ${CATEGORY_COLOR[view.asset.category]} 55%, #000))`}
                        >
                          {badgeText(view.asset.symbol)}
                        </span>
                        <div class="col" style="gap:1px;min-width:0">
                          <span class="strong truncate">{view.asset.symbol}</span>
                          <span class="tiny dim truncate" style="max-width:220px">{view.asset.name}</span>
                        </div>
                      </a>
                    </div>
                  </td>
                  <td class="hide-sm">
                    <span class="badge">{t(lang, `cat.${view.asset.category}`)}</span>
                  </td>
                  <td class="align-right num">{fmtQty(view.qty, lang)}</td>
                  <td class="align-right num">
                    <Money value={view.holding.cost} digits={view.holding.cost < 1 ? 4 : 2} />
                  </td>
                  <td class="align-right num">
                    <Money value={view.asset.price} digits={view.asset.price < 1 ? 4 : 2} />
                    {#if view.asset.change != null}
                      <div
                        class="tiny num"
                        class:pos={view.asset.change > 0}
                        class:neg={view.asset.change < 0}
                      >
                        {fmtPct(view.asset.change, lang)}
                      </div>
                    {/if}
                  </td>
                  <td class="align-right">
                    <div class="num strong"><Money value={view.value} /></div>
                    <div class="weight-track" title={fmtPctPlain(view.weight * 100, lang, 1)}>
                      <span class="weight-fill" style={`width:${Math.min(view.weight * 100, 100)}%`}></span>
                    </div>
                    <div class="tiny num dim">{fmtPctPlain(view.weight * 100, lang, 1)}</div>
                  </td>
                  <td class="align-right">
                    <div class="num" class:pos={view.pl > 0} class:neg={view.pl < 0}>
                      <Money value={view.pl} sign />
                    </div>
                    <div class="tiny num" class:pos={view.plPct > 0} class:neg={view.plPct < 0}>
                      {fmtPct(view.plPct, lang)}
                    </div>
                  </td>
                  <td class="align-right">
                    <div class="row" style="justify-content:flex-end;gap:2px">
                      <a
                        class="btn btn-ghost btn-icon btn-sm"
                        href={`#/asset/${encodeURIComponent(view.asset.id)}`}
                        aria-label={t(lang, 'assets.detailPage')}
                        title={t(lang, 'assets.detailPage')}
                      >
                        <Icon name="chevronRight" size={15} />
                      </a>
                      <button
                        class="btn btn-ghost btn-icon btn-sm"
                        onclick={() => openEdit(view)}
                        aria-label={t(lang, 'common.edit')}
                        title={t(lang, 'common.edit')}
                      >
                        <Icon name="edit" size={15} />
                      </button>
                      <button
                        class="btn btn-ghost btn-icon btn-sm"
                        onclick={() => (closeTarget = view)}
                        aria-label={t(lang, 'assets.closeTitle')}
                        title={t(lang, 'assets.closeTitle')}
                      >
                        <Icon name="check" size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
                {#if expanded === view.holding.id}
                  <tr class="detail-row">
                    <td colspan="8">
                      <div class="holding-detail">
                        <div class="detail-cell">
                          <span>{t(lang, 'assets.portfolio')}</span>
                          <strong>{view.portfolioName}</strong>
                        </div>
                        <div class="detail-cell">
                          <span>{t(lang, 'assets.buyDate')}</span>
                          <strong>{view.holding.date ? fmtDate(view.holding.date, lang) : '—'}</strong>
                        </div>
                        <div class="detail-cell">
                          <span>{t(lang, 'assets.dailyPl')}</span>
                          <strong class:pos={view.daily > 0} class:neg={view.daily < 0}>
                            <Money value={view.daily} sign />
                          </strong>
                          <span class="tiny num" class:pos={view.dailyPct > 0} class:neg={view.dailyPct < 0}>
                            {fmtPct(view.dailyPct, lang)}
                          </span>
                        </div>
                        <div class="detail-cell">
                          <span>{t(lang, 'assets.costBasis')}</span>
                          <strong><Money value={view.cost} /></strong>
                        </div>
                        <div class="detail-cell">
                          <span>{t(lang, 'assets.weight')}</span>
                          <strong class="num">{fmtPctPlain(view.weight * 100, lang, 1)}</strong>
                        </div>
                        <div class="detail-cell" style="min-width:180px">
                          <span>{t(lang, 'detail.notes')}</span>
                          <strong class="note">{view.holding.note || t(lang, 'assets.noNote')}</strong>
                        </div>
                        <div class="detail-actions">
                          <a class="btn btn-sm" href={`#/asset/${encodeURIComponent(view.asset.id)}`}>
                            {t(lang, 'assets.detailPage')}
                          </a>
                          <button class="btn btn-sm" onclick={() => openEdit(view)}>
                            {t(lang, 'common.edit')}
                          </button>
                          <button class="btn btn-sm" onclick={() => (closeTarget = view)}>
                            {t(lang, 'assets.closeTitle')}
                          </button>
                          <button class="btn btn-sm btn-danger" onclick={() => (deleteTarget = view)}>
                            {t(lang, 'common.delete')}
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                {/if}
              {/each}
            </tbody>
          {/each}
          <tfoot>
            <tr>
              <td>
                {t(lang, 'common.total')}
                <span class="tiny dim">({filtered.length})</span>
              </td>
              <td class="hide-sm"></td>
              <td></td>
              <td></td>
              <td></td>
              <td class="align-right num"><Money value={filteredTotals.value} /></td>
              <td class="align-right num" class:pos={filteredTotals.pl > 0} class:neg={filteredTotals.pl < 0}>
                <Money value={filteredTotals.pl} sign />
                <div class="tiny num">{fmtPct(filteredTotals.plPct, lang)}</div>
              </td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div class="asset-cards mobile-only">
        {#each groups as group (group.key)}
          {#if groupMode !== 'none'}
            <div class="asset-group-head">
              {#if group.color}
                <span class="legend-swatch" style={`background:${group.color}`}></span>
              {/if}
              <span class="strong">{group.label}</span>
              <span class="badge">{group.views.length}</span>
              <span class="grow"></span>
              <span class="strong num"><Money value={group.totals.value} /></span>
            </div>
          {/if}
          {#each group.views as view (view.holding.id)}
            <div class="asset-card">
              <div class="asset-card-top">
                <span
                  class="symbol-badge"
                  style={`background:linear-gradient(140deg, ${CATEGORY_COLOR[view.asset.category]}, color-mix(in srgb, ${CATEGORY_COLOR[view.asset.category]} 55%, #000))`}
                >
                  {badgeText(view.asset.symbol)}
                </span>
                <div class="col grow" style="gap:1px;min-width:0">
                  <a class="strong truncate" href={`#/asset/${encodeURIComponent(view.asset.id)}`}>
                    {view.asset.symbol}
                  </a>
                  <span class="tiny dim truncate">{view.asset.name}</span>
                </div>
                <div class="col" style="align-items:flex-end;gap:1px">
                  <span class="strong num"><Money value={view.value} /></span>
                  <span class="tiny num" class:pos={view.pl > 0} class:neg={view.pl < 0}>
                    {fmtPct(view.plPct, lang)}
                  </span>
                </div>
              </div>
              <div class="asset-card-metrics cols-4">
                <div><span>{t(lang, 'assets.qty')}</span><span>{fmtQty(view.qty, lang)}</span></div>
                <div>
                  <span>{t(lang, 'assets.avgCost')}</span>
                  <span><Money value={view.holding.cost} digits={view.holding.cost < 1 ? 4 : 2} /></span>
                </div>
                <div>
                  <span>{t(lang, 'assets.dailyPl')}</span>
                  <span class:pos={view.daily > 0} class:neg={view.daily < 0}><Money value={view.daily} sign /></span>
                </div>
                <div><span>{t(lang, 'assets.weight')}</span><span>{fmtPctPlain(view.weight * 100, lang, 1)}</span></div>
              </div>
              <div class="weight-track">
                <span class="weight-fill" style={`width:${Math.min(view.weight * 100, 100)}%`}></span>
              </div>
              <div class="row wrap" style="gap:6px">
                <span class="chip">{t(lang, `cat.${view.asset.category}`)}</span>
                <span class="chip">{view.portfolioName}</span>
                {#if view.holding.date}
                  <span class="chip">{fmtDate(view.holding.date, lang)}</span>
                {/if}
              </div>
              {#if view.holding.note}
                <p class="tiny dim" style="margin:0">{view.holding.note}</p>
              {/if}
              <div class="row" style="justify-content:flex-end;gap:6px">
                <button
                  class="btn btn-sm star-btn"
                  class:on={watched.has(view.asset.id)}
                  onclick={() => app.toggleWatch(view.asset.id)}
                  aria-pressed={watched.has(view.asset.id)}
                  aria-label={t(lang, watched.has(view.asset.id) ? 'assets.unwatch' : 'assets.watch')}
                >
                  <Icon name="star" size={14} />
                </button>
                <button class="btn btn-sm" onclick={() => openEdit(view)}>{t(lang, 'common.edit')}</button>
                <button class="btn btn-sm" onclick={() => (closeTarget = view)}>{t(lang, 'assets.closeTitle')}</button>
                <button class="btn btn-sm btn-danger" onclick={() => (deleteTarget = view)}>
                  {t(lang, 'common.delete')}
                </button>
              </div>
            </div>
          {/each}
        {/each}
      </div>
    {/if}
  </div>
{/if}

{#if visibleMarketGroups.length > 0}
  <section class="card flush">
    <div class="card-head market-card-head">
      <div class="col" style="gap:1px">
        <h2 class="card-title">{t(lang, 'assets.marketTitle')}</h2>
        <span class="card-sub">{t(lang, 'assets.marketSubtitle')}</span>
      </div>
      <span class="small dim">{t(lang, 'market.results', { n: marketRows.length })}</span>
    </div>
    <div class="market-list">
      {#each visibleMarketGroups as group (group.category)}
        <div class="market-group">
          <div class="market-group-head">
            <span class="legend-swatch" style={`background:${CATEGORY_COLOR[group.category]}`}></span>
            <span class="strong">{t(lang, `cat.${group.category}`)}</span>
            <span class="badge">{group.total}</span>
          </div>
          {#each group.assets as asset (asset.id)}
          <div class="market-row">
            <a class="market-main" href={`#/asset/${encodeURIComponent(asset.id)}`}>
              <span
                class="symbol-badge"
                style={`background:linear-gradient(140deg, ${CATEGORY_COLOR[asset.category]}, color-mix(in srgb, ${CATEGORY_COLOR[asset.category]} 55%, #000))`}
              >
                {badgeText(asset.symbol)}
              </span>
              <span class="col grow" style="gap:1px;min-width:0">
                <span class="strong truncate">{asset.symbol}</span>
                <span class="tiny dim truncate">{asset.name}</span>
              </span>
            </a>
            <div class="market-quote">
              <span class="strong num">
                {fmtMoney(asset.price, 'TL', lang, asset.price < 1 ? 4 : 2)}
              </span>
              {#if asset.change != null}
                <span class="tiny num" class:pos={asset.change > 0} class:neg={asset.change < 0}>
                  {fmtPct(asset.change, lang)}
                </span>
              {:else}
                <span class="tiny dim">{t(lang, `cat.${asset.category}`)}</span>
              {/if}
            </div>
            <div class="market-meta hide-sm">
              <span class="tiny dim truncate">
                {asset.sector ?? t(lang, `cat.${asset.category}`)}
              </span>
            </div>
            <div class="row market-actions">
              <button
                class="btn btn-ghost btn-icon btn-sm star-btn"
                class:on={watched.has(asset.id)}
                onclick={() => app.toggleWatch(asset.id)}
                aria-pressed={watched.has(asset.id)}
                aria-label={t(lang, watched.has(asset.id) ? 'market.unwatch' : 'market.watch')}
                title={t(lang, watched.has(asset.id) ? 'market.unwatch' : 'market.watch')}
              >
                <Icon name="star" size={15} />
              </button>
              <button
                class="btn btn-ghost btn-icon btn-sm"
                onclick={() => openAdd(asset.id)}
                aria-label={t(lang, 'market.add')}
                title={t(lang, 'market.add')}
              >
                <Icon name="plus" size={15} />
              </button>
              <a
                class="btn btn-ghost btn-icon btn-sm hide-sm"
                href={`#/asset/${encodeURIComponent(asset.id)}`}
                aria-label={t(lang, 'market.detail')}
                title={t(lang, 'market.detail')}
              >
                <Icon name="chevronRight" size={15} />
              </a>
            </div>
          </div>
        {/each}
        {#if group.total > group.assets.length}
          <div class="row" style="justify-content:center;padding:2px 0 4px">
            <button
              class="btn btn-ghost btn-sm"
              onclick={() => showMoreMarket(group.category)}
            >
              <Icon name="chevronDown" size={14} />
              {t(lang, 'market.showMore', {
                n: Math.min(MARKET_STEP, group.total - group.assets.length),
              })}
            </button>
          </div>
        {/if}
        </div>
      {/each}
    </div>
  </section>
{/if}

<AddAssetModal
  open={addOpen}
  onclose={() => {
    addOpen = false;
    addSeed = null;
  }}
  presetAssetId={addSeed ?? undefined}
/>

<Modal
  open={editTarget != null}
  title={t(lang, 'assets.editTitle')}
  subtitle={editTarget?.asset.symbol}
  onclose={() => (editTarget = null)}
>
  <div class="form-grid">
    <label class="field">
      <span class="label">{t(lang, 'assets.qtyLabel')}</span>
      <input class="input" inputmode="decimal" bind:value={editQty} />
    </label>
    <label class="field">
      <span class="label">{t(lang, 'assets.costLabel')}</span>
      <input class="input" inputmode="decimal" bind:value={editCost} />
    </label>
    <label class="field">
      <span class="label">{t(lang, 'assets.dateLabel')}</span>
      <input class="input" type="date" bind:value={editDate} />
    </label>
  </div>
  <label class="field">
    <span class="label">{t(lang, 'detail.notes')}</span>
    <input class="input" bind:value={editNote} maxlength="200" />
  </label>
  {#if editError}
    <div class="banner" role="alert"><Icon name="alert" size={16} /><span>{editError}</span></div>
  {/if}
  {#snippet footer()}
    <button class="btn" onclick={() => (editTarget = null)}>{t(lang, 'common.cancel')}</button>
    <button class="btn btn-primary" onclick={saveEdit}>{t(lang, 'common.save')}</button>
  {/snippet}
</Modal>

<ClosePositionModal open={closeTarget != null} view={closeTarget} onclose={() => (closeTarget = null)} />

<Modal open={deleteTarget != null} title={t(lang, 'common.delete')} onclose={() => (deleteTarget = null)}>
  <p class="small muted" style="margin:0">
    {t(lang, 'assets.deleteConfirm')}
    {#if deleteTarget}<strong> {deleteTarget.asset.symbol}</strong>{/if}
  </p>
  {#snippet footer()}
    <button class="btn" onclick={() => (deleteTarget = null)}>{t(lang, 'common.cancel')}</button>
    <button class="btn btn-danger" onclick={confirmDelete}>{t(lang, 'common.delete')}</button>
  {/snippet}
</Modal>

<Modal open={portfolioOpen} title={t(lang, 'portfolio.add')} onclose={() => (portfolioOpen = false)}>
  <label class="field">
    <span class="label">{t(lang, 'assets.portfolioName')}</span>
    <input
      class="input"
      bind:value={portfolioName}
      maxlength="40"
      placeholder={t(lang, 'portfolio.newPlaceholder')}
      onkeydown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          addPortfolio();
        }
      }}
    />
  </label>
  {#if portfolioError}
    <div class="banner" role="alert"><Icon name="alert" size={16} /><span>{portfolioError}</span></div>
  {/if}
  {#snippet footer()}
    <button class="btn" onclick={() => (portfolioOpen = false)}>{t(lang, 'common.cancel')}</button>
    <button class="btn btn-primary" onclick={addPortfolio} disabled={!portfolioName.trim()}>
      {t(lang, 'common.add')}
    </button>
  {/snippet}
</Modal>
