<script lang="ts">
  import { app } from '../lib/store.svelte';
  import { t, unit } from '../lib/i18n';
  import { badgeText, fmtMoney, fmtPct, fmtPctPlain, fmtQty } from '../lib/format';
  import { CATEGORY_COLOR, type AssetView } from '../lib/math';
  import type { Category } from '../lib/types';
  import Icon from '../components/Icon.svelte';
  import Money from '../components/Money.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import AddAssetModal from '../components/AddAssetModal.svelte';

  const lang = $derived(app.state.settings.lang);
  const assets = $derived(app.assets);
  const held = $derived(new Map<string, AssetView>(app.views.map((view) => [view.asset.id, view])));
  const watched = $derived(new Set(app.state.watchlist ?? []));

  const CATEGORIES: Category[] = [
    'cash',
    'deposit',
    'fx',
    'gold',
    'crypto',
    'stock',
    'fund',
    'bond',
    'other',
  ];
  const PAGE_SIZE = 100;

  let query = $state('');
  let category = $state<Category | 'all'>('all');
  let sortKey = $state<'symbol' | 'price' | 'change' | 'name'>('symbol');
  let sortDir = $state<'asc' | 'desc'>('asc');
  let heldOnly = $state(false);
  let onlyWatched = $state(false);
  let limit = $state(PAGE_SIZE);

  let addOpen = $state(false);
  let addSeed = $state<string | null>(null);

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

  const stats = $derived.by(() => {
    let up = 0;
    let down = 0;
    let sum = 0;
    let counted = 0;
    for (const asset of assets) {
      if (asset.change == null) continue;
      counted += 1;
      sum += asset.change;
      if (asset.change > 0) up += 1;
      else if (asset.change < 0) down += 1;
    }
    return { total: assets.length, up, down, avg: counted > 0 ? sum / counted : 0 };
  });

  const filtered = $derived.by(() => {
    const q = fold(query.trim());
    const list = assets.filter((asset) => {
      if (category !== 'all' && asset.category !== category) return false;
      if (heldOnly && !held.has(asset.id)) return false;
      if (onlyWatched && !watched.has(asset.id)) return false;
      if (!q) return true;
      return (
        fold(asset.symbol).includes(q) ||
        fold(asset.name).includes(q) ||
        fold(asset.sector ?? '').includes(q)
      );
    });
    const dir = sortDir === 'asc' ? 1 : -1;
    // Portföydeki varlıklar listenin başında kalır (masaüstü uygulamasıyla aynı).
    return list.sort((a, b) => {
      const ha = held.has(a.id) ? 0 : 1;
      const hb = held.has(b.id) ? 0 : 1;
      if (ha !== hb) return ha - hb;
      switch (sortKey) {
        case 'price':
          return (a.price - b.price) * dir;
        case 'change':
          return ((a.change ?? 0) - (b.change ?? 0)) * dir;
        case 'name':
          return a.name.localeCompare(b.name, 'tr') * dir;
        default:
          return a.symbol.localeCompare(b.symbol, 'tr') * dir;
      }
    });
  });

  const visible = $derived(filtered.slice(0, limit));

  function setQuery(value: string): void {
    query = value;
    limit = PAGE_SIZE;
  }

  function setCategory(next: Category | 'all'): void {
    category = next;
    limit = PAGE_SIZE;
  }

  function toggleDir(): void {
    sortDir = sortDir === 'asc' ? 'desc' : 'asc';
    limit = PAGE_SIZE;
  }

  function toggleHeld(): void {
    heldOnly = !heldOnly;
    limit = PAGE_SIZE;
  }

  function toggleWatchOnly(): void {
    onlyWatched = !onlyWatched;
    limit = PAGE_SIZE;
  }

  function clearFilters(): void {
    query = '';
    category = 'all';
    heldOnly = false;
    onlyWatched = false;
    limit = PAGE_SIZE;
  }

  function openAdd(assetId: string): void {
    addSeed = assetId;
    addOpen = true;
  }
</script>

<div class="page-head">
  <div class="col">
    <h1 class="page-title">{t(lang, 'market.title')}</h1>
    <p class="page-sub">{t(lang, 'market.subtitle')}</p>
  </div>
  <a class="btn btn-sm mobile-only" href="#/assets">
    <Icon name="assets" size={15} />
    {t(lang, 'nav.assets')}
  </a>
</div>

<div class="grid grid-kpi">
  <div class="kpi">
    <span class="kpi-label"><Icon name="layers" size={14} />{t(lang, 'market.total')}</span>
    <span class="kpi-value num">{stats.total}</span>
    <span class="kpi-meta"><span class="small dim">{unit(lang, 'unit.asset', stats.total)}</span></span>
  </div>
  <div class="kpi">
    <span class="kpi-label"><Icon name="arrowUp" size={14} />{t(lang, 'market.up')}</span>
    <span class="kpi-value num pos">{stats.up}</span>
    <span class="kpi-meta">
      <span class="delta pos">{fmtPctPlain(stats.total > 0 ? (stats.up / stats.total) * 100 : 0, lang, 0)}</span>
    </span>
  </div>
  <div class="kpi">
    <span class="kpi-label"><Icon name="arrowDown" size={14} />{t(lang, 'market.down')}</span>
    <span class="kpi-value num neg">{stats.down}</span>
    <span class="kpi-meta">
      <span class="delta neg">{fmtPctPlain(stats.total > 0 ? (stats.down / stats.total) * 100 : 0, lang, 0)}</span>
    </span>
  </div>
  <div class="kpi">
    <span class="kpi-label"><Icon name="percent" size={14} />{t(lang, 'market.avgChange')}</span>
    <span class="kpi-value num" class:pos={stats.avg > 0} class:neg={stats.avg < 0}>{fmtPct(stats.avg, lang)}</span>
    <span class="kpi-meta"><span class="small dim">{t(lang, 'market.day')}</span></span>
  </div>
</div>

<section class="card flush">
  <div class="row wrap filter-bar">
    <div class="search grow" style="max-width:340px;min-width:200px">
      <Icon name="search" size={16} />
      <input
        class="input"
        type="search"
        value={query}
        oninput={(event) => setQuery(event.currentTarget.value)}
        placeholder={t(lang, 'market.search')}
        aria-label={t(lang, 'common.search')}
      />
    </div>
    <div class="row" style="gap:6px;margin-left:auto">
      <select
        class="select"
        style="width:auto"
        bind:value={sortKey}
        onchange={() => (limit = PAGE_SIZE)}
        aria-label={t(lang, 'market.sort')}
      >
        <option value="symbol">{t(lang, 'market.sortSymbol')}</option>
        <option value="price">{t(lang, 'market.sortPrice')}</option>
        <option value="change">{t(lang, 'market.sortChange')}</option>
        <option value="name">{t(lang, 'market.sortName')}</option>
      </select>
      <button
        class="btn btn-icon"
        onclick={toggleDir}
        aria-label={sortDir === 'asc' ? t(lang, 'market.asc') : t(lang, 'market.desc')}
        title={sortDir === 'asc' ? t(lang, 'market.asc') : t(lang, 'market.desc')}
      >
        {sortDir === 'asc' ? '▲' : '▼'}
      </button>
    </div>
  </div>

  <div class="row wrap filter-bar">
    <div class="row wrap" style="gap:6px">
      <button class="chip" class:active={category === 'all'} onclick={() => setCategory('all')}>
        {t(lang, 'common.all')}
      </button>
      {#each CATEGORIES as cat (cat)}
        <button class="chip" class:active={category === cat} onclick={() => setCategory(cat)}>
          <span class="legend-swatch" style={`background:${CATEGORY_COLOR[cat]}`}></span>
          {t(lang, `cat.${cat}`)}
        </button>
      {/each}
    </div>
    <div class="row wrap" style="gap:6px;margin-left:auto">
      <button class="chip" class:active={heldOnly} aria-pressed={heldOnly} onclick={toggleHeld}>
        <Icon name="wallet" size={13} />
        {t(lang, 'market.heldOnly')} ({held.size})
      </button>
      <button class="chip" class:active={onlyWatched} aria-pressed={onlyWatched} onclick={toggleWatchOnly}>
        <Icon name="star" size={13} />
        {t(lang, 'market.watchOnly')} ({(app.state.watchlist ?? []).length})
      </button>
    </div>
  </div>

  {#if filtered.length === 0}
    <EmptyState icon="search" title={t(lang, 'market.empty')} text={t(lang, 'market.emptyText')}>
      <button class="btn" onclick={clearFilters}>{t(lang, 'market.clear')}</button>
    </EmptyState>
  {:else}
    <div class="market-head">
      <span>{t(lang, 'market.results', { n: filtered.length })}</span>
      <span class="truncate">{app.marketUpdated || t(lang, 'common.estimated')}</span>
    </div>

    <div class="market-list">
      {#each visible as asset (asset.id)}
        {@const view = held.get(asset.id)}
        <div class="market-row" class:is-held={view != null}>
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
            <span class="strong num">{fmtMoney(asset.price, 'TL', lang, asset.price < 1 ? 4 : 2)}</span>
            {#if asset.change != null}
              <span class="tiny num" class:pos={asset.change > 0} class:neg={asset.change < 0}>
                {fmtPct(asset.change, lang)}
              </span>
            {:else}
              <span class="tiny dim">{t(lang, `cat.${asset.category}`)}</span>
            {/if}
          </div>

          <div class="market-meta hide-sm">
            {#if view}
              <span class="tiny strong">{fmtQty(view.qty, lang)}</span>
              <span class="tiny dim"><Money value={view.value} /></span>
            {:else}
              <span class="tiny dim truncate">{asset.sector ?? t(lang, `cat.${asset.category}`)}</span>
            {/if}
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
    </div>

    {#if filtered.length > limit}
      <div class="row" style="justify-content:center;padding:14px 16px 18px">
        <button class="btn" onclick={() => (limit += PAGE_SIZE)}>
          <Icon name="chevronDown" size={15} />
          {t(lang, 'market.showMore', { n: Math.min(PAGE_SIZE, filtered.length - limit) })}
        </button>
      </div>
    {/if}
  {/if}
</section>

<AddAssetModal open={addOpen} onclose={() => (addOpen = false)} presetAssetId={addSeed ?? undefined} />
