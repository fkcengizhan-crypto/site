<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from '../state/app_state.svelte';
  import { loadSectors } from '../data/market_repository';
  import { t, unit } from '../util/l10n';
  import { badgeText, fmtPct, fmtPctPlain } from '../util/fmt';
  import { CATEGORY_COLOR } from '../util/math';
  import type { Asset, SectorSummary } from '../models';
  import Icon from '../widgets/Icon.svelte';
  import EmptyState from '../widgets/EmptyState.svelte';

  type RetKey = 'r1h' | 'r1a' | 'r3a' | 'r6a' | 'r1y' | 'r3y' | 'r5y' | 'ybb';

  const RETURNS: RetKey[] = ['r1h', 'r1a', 'r3a', 'r6a', 'r1y', 'r3y', 'r5y', 'ybb'];

  const lang = $derived(app.state.settings.lang);

  let period = $state<RetKey>('r1a');
  let mode = $state<'stocks' | 'sectors'>('stocks');
  let sectors = $state<SectorSummary[]>([]);

  onMount(() => {
    let alive = true;
    loadSectors()
      .then((list) => {
        if (alive) sectors = list;
      })
      .catch(() => {
        if (alive) sectors = [];
      });
    return () => {
      alive = false;
    };
  });

  function retOf(asset: Asset, key: RetKey): number | null {
    const value = asset.fundamentals?.[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }

  /** Seçili dönem getirisine göre azalan sıralı hisseler. */
  const stocks = $derived.by(() => {
    const rows: { asset: Asset; value: number }[] = [];
    for (const asset of app.assets) {
      if (asset.category !== 'stock') continue;
      const value = retOf(asset, period);
      if (value == null) continue;
      rows.push({ asset, value });
    }
    return rows.sort((a, b) => b.value - a.value);
  });

  interface SectorRow extends SectorSummary {
    avg: number | null;
    members: number;
  }

  /**
   * Sektör ortalaması, sektördeki hisselerin seçili dönem getirilerinin
   * aritmetik ortalamasıdır; veri yoksa sektör hisse sayısına göre sıralanır.
   */
  const sectorRows = $derived.by(() => {
    const groups = new Map<string, number[]>();
    for (const asset of app.assets) {
      if (asset.category !== 'stock' || !asset.sector) continue;
      const value = retOf(asset, period);
      if (value == null) continue;
      const list = groups.get(asset.sector) ?? [];
      list.push(value);
      groups.set(asset.sector, list);
    }
    const rows: SectorRow[] = sectors.map((sector) => {
      const list = groups.get(sector.n) ?? [];
      const avg = list.length > 0 ? list.reduce((sum, value) => sum + value, 0) / list.length : null;
      return {
        ...sector,
        avg,
        members: sector.count ?? list.length,
      };
    });
    for (const [name, list] of groups) {
      if (rows.some((row) => row.n === name)) continue;
      rows.push({
        n: name,
        avg: list.reduce((sum, value) => sum + value, 0) / list.length,
        members: list.length,
      });
    }
    return rows.sort((a, b) => {
      if (a.avg != null && b.avg != null) return b.avg - a.avg;
      if (a.avg != null) return -1;
      if (b.avg != null) return 1;
      return b.members - a.members;
    });
  });

  function streak(index: number): string {
    return String(index + 1).padStart(2, '0');
  }

  /** F/K ve PD/DD kat sayıdır; yüzde değil, düz ondalık yazılır. */
  function fmtNum(value: number | null | undefined, digits = 1): string {
    if (value == null || !Number.isFinite(value)) return '-';
    return new Intl.NumberFormat(lang === 'tr' ? 'tr-TR' : 'en-US', {
      maximumFractionDigits: digits,
    }).format(value);
  }
</script>

<div class="page-head">
  <div class="col">
    <a class="back-link" href="#/assets">
      <Icon name="chevronLeft" size={15} />
      {t(lang, 'nav.assets')}
    </a>
    <h1 class="page-title">{t(lang, 'top.title')}</h1>
    <p class="page-sub">{t(lang, 'top.subtitle')}</p>
  </div>
</div>

<section class="card flush">
  <div class="top-controls">
    <div class="segmented" role="tablist" aria-label={t(lang, 'top.title')}>
      <button
        type="button"
        role="tab"
        aria-selected={mode === 'stocks'}
        class:active={mode === 'stocks'}
        onclick={() => (mode = 'stocks')}
      >
        {t(lang, 'top.stocks')}
        <span class="count">{stocks.length}</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={mode === 'sectors'}
        class:active={mode === 'sectors'}
        onclick={() => (mode = 'sectors')}
      >
        {t(lang, 'top.sectors')}
        <span class="count">{sectorRows.length}</span>
      </button>
    </div>

    {#if mode === 'stocks'}
      <div class="segmented periods" role="tablist" aria-label={t(lang, 'trades.period')}>
        {#each RETURNS as key (key)}
          <button
            type="button"
            role="tab"
            aria-selected={period === key}
            class:active={period === key}
            onclick={() => (period = key)}
          >
            {t(lang, `ret.${key}`)}
          </button>
        {/each}
      </div>
    {/if}
  </div>

  {#if mode === 'stocks'}
    {#if stocks.length === 0}
      <EmptyState icon="chart" title={t(lang, 'top.noData')} text={t(lang, 'top.noDataText')} />
    {:else}
      <div class="rank-list">
        {#each stocks as row, index (row.asset.id)}
          <a class="rank-row" href={`#/asset/${encodeURIComponent(row.asset.id)}`}>
            <span class="rank-index num">{streak(index)}</span>
            <span
              class="symbol-badge"
              style={`background:linear-gradient(140deg, ${CATEGORY_COLOR[row.asset.category]}, color-mix(in srgb, ${CATEGORY_COLOR[row.asset.category]} 55%, #000))`}
            >
              {badgeText(row.asset.symbol)}
            </span>
            <span class="col grow" style="gap:2px;min-width:0">
              <span class="strong truncate">{row.asset.symbol}</span>
              <span class="tiny dim truncate">{row.asset.name}</span>
            </span>
            {#if row.asset.sector}
              <span class="chip hide-sm">{row.asset.sector}</span>
            {/if}
            <span class="rank-return num" class:pos={row.value > 0} class:neg={row.value < 0}>
              {fmtPct(row.value, lang)}
            </span>
          </a>
        {/each}
      </div>
    {/if}
  {:else if sectorRows.length === 0}
    <EmptyState icon="chart" title={t(lang, 'top.noData')} text={t(lang, 'top.noDataText')} />
  {:else}
    <div class="rank-list">
      {#each sectorRows as row, index (row.n)}
        <div class="rank-row sector-row">
          <span class="rank-index num">{streak(index)}</span>
          <span class="symbol-badge sector-badge"><Icon name="layers" size={16} /></span>
          <span class="col grow" style="gap:2px;min-width:0">
            <span class="strong truncate">{row.n}</span>
            <span class="tiny dim">
              {row.members} {unit(lang, 'unit.asset', row.members)}
            </span>
          </span>
          <span class="sector-metrics hide-md">
            {#if row.fk != null}
              <span class="tiny"><em>{t(lang, 'fund.fk')}</em> {fmtNum(row.fk)}</span>
            {/if}
            {#if row.pddd != null}
              <span class="tiny"><em>{t(lang, 'fund.pddd')}</em> {fmtNum(row.pddd)}</span>
            {/if}
            {#if row.roe != null}
              <span class="tiny"><em>{t(lang, 'fund.roe')}</em> {fmtPctPlain(row.roe, lang, 1)}</span>
            {/if}
          </span>
          <span class="rank-return num" class:pos={row.avg != null && row.avg > 0} class:neg={row.avg != null && row.avg < 0}>
            {row.avg == null ? '—' : fmtPct(row.avg, lang)}
          </span>
        </div>
      {/each}
    </div>
  {/if}
</section>

<style>
  .back-link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--text-dim);
    margin-bottom: 2px;
  }
  .back-link:hover {
    color: var(--text);
  }
  .top-controls {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    padding: 12px 14px;
    border-bottom: 1px solid var(--divider);
  }
  .top-controls .count {
    font-size: 10.5px;
    font-weight: 700;
    opacity: 0.7;
    margin-left: 5px;
  }
  .periods {
    flex-wrap: wrap;
  }
  .rank-list {
    display: flex;
    flex-direction: column;
  }
  .rank-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--divider);
    color: inherit;
  }
  .rank-row:last-child {
    border-bottom: none;
  }
  .rank-row:hover {
    background: var(--surface-2);
  }
  .rank-index {
    width: 22px;
    font-size: 11px;
    font-weight: 700;
    color: var(--text-dim);
    text-align: right;
    flex-shrink: 0;
  }
  .rank-return {
    font-size: 13px;
    font-weight: 700;
    min-width: 72px;
    text-align: right;
  }
  .sector-badge {
    background: var(--surface-2);
    color: var(--text-dim);
  }
  .sector-metrics {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--text-dim);
  }
  .sector-metrics em {
    font-style: normal;
    opacity: 0.7;
    margin-right: 3px;
  }
  @media (max-width: 720px) {
    .top-controls {
      flex-direction: column;
      align-items: stretch;
    }
    .periods {
      overflow-x: auto;
      flex-wrap: nowrap;
    }
    .rank-row {
      padding: 9px 11px;
      gap: 8px;
    }
    .rank-return {
      min-width: 60px;
      font-size: 12px;
    }
  }
</style>
