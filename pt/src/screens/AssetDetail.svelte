<script lang="ts">
  import { app } from '../lib/store.svelte';
  import { t } from '../lib/i18n';
  import { fmtCompact, badgeText, fmtDate, fmtDateShort, fmtMoney, fmtPct, fmtPctPlain, fmtQty } from '../lib/format';
  import { CATEGORY_COLOR, pnlClass, taxRateFor, isFundAsset, netOf, taxOf } from '../lib/math';
  import type { Fundamentals } from '../lib/types';
  import Icon from '../components/Icon.svelte';
  import Money from '../components/Money.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import AddAssetModal from '../components/AddAssetModal.svelte';
  import ClosePositionModal from '../components/ClosePositionModal.svelte';
  import type { AssetView } from '../lib/math';

  interface Props {
    id: string;
  }

  let { id }: Props = $props();

  const lang = $derived(app.state.settings.lang);
  const asset = $derived(app.assetById(id));
  const positions = $derived(app.viewsForAsset(id));
  const totals = $derived.by(() => {
    let qty = 0;
    let cost = 0;
    let value = 0;
    for (const view of positions) {
      qty += view.qty;
      cost += view.cost;
      value += view.value;
    }
    return { qty, cost, value, pl: value - cost, plPct: cost > 0 ? ((value - cost) / cost) * 100 : 0 };
  });

  const trades = $derived(
    app.state.closedTrades
      .filter((trade) => trade.assetId === id)
      .sort((a, b) => (a.sellDate < b.sellDate ? 1 : -1)),
  );

  const f = $derived<Fundamentals | undefined>(asset?.fundamentals);
  const fund = $derived(isFundAsset(asset));

  const returns = $derived(
    f
      ? (
          [
            ['r1h', f.r1h],
            ['r1a', f.r1a],
            ['r3a', f.r3a],
            ['r6a', f.r6a],
            ['r1y', f.r1y],
            ['r3y', f.r3y],
            ['r5y', f.r5y],
            ['ybb', f.ybb],
          ] as [string, number | null | undefined][]
        ).filter(([, value]) => value != null && Number.isFinite(value))
      : [],
  );

  const ratios = $derived(
    f
      ? (
          [
            ['fund.fk', f.fk, 'x'],
            ['fund.pddd', f.pddd, 'x'],
            ['fund.evf', f.evf, 'x'],
            ['fund.roe', f.roe, '%'],
            ['fund.roa', f.roa, '%'],
            ['fund.roic', f.roic, '%'],
            ['fund.brut', f.brut, '%'],
            ['fund.net', f.net, '%'],
            ['fund.favm', f.favm, '%'],
            ['fund.cur', f.cur, 'x'],
            ['fund.quick', f.quick, 'x'],
            ['fund.de', f.de, 'x'],
            ['fund.ndebt', f.ndebt, 'x'],
            ['fund.altman', f.altman, ''],
            ['fund.piot', f.piot, ''],
            ['fund.beta', f.beta, ''],
            ['fund.vola', f.vola, '%'],
          ] as [string, number | null | undefined, string][]
        ).filter(([, value]) => value != null && Number.isFinite(value))
      : [],
  );

  const rangePos = $derived.by(() => {
    if (!asset || !f?.hi52 || !f?.lo52 || f.hi52 <= f.lo52) return null;
    const ratio = (asset.price - f.lo52) / (f.hi52 - f.lo52);
    return Math.min(Math.max(ratio, 0), 1);
  });

  let addOpen = $state(false);
  let closeTarget = $state<AssetView | null>(null);
</script>

<div class="row" style="gap:6px">
  <a class="btn btn-ghost btn-sm" href="#/assets">
    <Icon name="chevronLeft" size={15} />
    {t(lang, 'detail.back')}
  </a>
</div>

{#if !asset}
  <div class="card">
    <EmptyState icon="alert" title={t(lang, 'detail.notFound')} text={t(lang, 'assets.emptyText')}>
      <a class="btn btn-primary" href="#/assets">{t(lang, 'nav.assets')}</a>
    </EmptyState>
  </div>
{:else}
  <section class="card">
    <div class="detail-hero">
      <div class="row" style="gap:13px;align-items:flex-start">
        <span
          class="symbol-badge"
          style={`width:52px;height:52px;border-radius:15px;font-size:15px;background:linear-gradient(140deg, ${CATEGORY_COLOR[asset.category]}, color-mix(in srgb, ${CATEGORY_COLOR[asset.category]} 55%, #000))`}
        >
          {badgeText(asset.symbol)}
        </span>
        <div class="col" style="gap:3px">
          <div class="row wrap" style="gap:8px">
            <h1 class="page-title" style="font-size:24px">{asset.symbol}</h1>
            <span class="badge accent">{t(lang, `cat.${asset.category}`)}</span>
            {#if fund && asset.fundType}<span class="badge">{asset.fundType}</span>{/if}
          </div>
          <p class="page-sub" style="max-width:520px">{asset.name}</p>
          <div class="row wrap" style="gap:6px;margin-top:2px">
            {#if asset.sector}<span class="chip">{asset.sector}</span>{/if}
            {#if asset.sub}<span class="chip">{asset.sub}</span>{/if}
            {#if f?.rep}<span class="chip">{t(lang, 'detail.reportDate')}: {fmtDate(f.rep, lang)}</span>{/if}
          </div>
        </div>
      </div>

      <div class="col" style="align-items:flex-end;gap:6px">
        <span class="detail-price">{fmtMoney(asset.price, 'TL', lang, asset.price < 1 ? 4 : 2)}</span>
        <div class="row" style="gap:7px">
          {#if asset.change != null}
            <span class="delta {pnlClass(asset.change)}">
              <Icon name={asset.change >= 0 ? 'arrowUp' : 'arrowDown'} size={12} />
              {fmtPct(asset.change, lang)}
            </span>
          {/if}
          {#if asset.quote === 'USD' && asset.nativePrice}
            <span class="tiny dim">${fmtMoney(asset.nativePrice, 'USD', 'en', 2)}</span>
          {/if}
        </div>
        <button class="btn btn-primary" onclick={() => (addOpen = true)}>
          <Icon name="plus" size={16} />
          {t(lang, 'detail.addToPortfolio')}
        </button>
      </div>
    </div>

    {#if rangePos != null && f?.lo52 && f?.hi52}
      <div style="margin-top:20px;max-width:520px">
        <div class="row-between tiny dim">
          <span>{t(lang, 'detail.range52')}</span>
          <span class="num">{fmtMoney(f.lo52, 'TL', lang)} — {fmtMoney(f.hi52, 'TL', lang)}</span>
        </div>
        <div class="range-bar">
          <span class="range-marker" style="left:{rangePos * 100}%"></span>
        </div>
        <div class="row-between tiny dim">
          <span>{t(lang, 'detail.low')}</span>
          <span>{t(lang, 'detail.high')}</span>
        </div>
      </div>
    {/if}
  </section>

  <div class="grid grid-2">
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">{t(lang, 'detail.position')}</h2>
        <span class="card-sub">{positions.length} {t(lang, 'assets.holdingsCount')}</span>
      </div>
      {#if positions.length === 0}
        <p class="small muted" style="margin:0">{t(lang, 'detail.notHeld')}</p>
      {:else}
        <div class="stat-grid" style="margin-bottom:14px">
          <div class="stat">
            <span class="stat-label">{t(lang, 'detail.qty')}</span>
            <span class="stat-value">{fmtQty(totals.qty, lang)}</span>
          </div>
          <div class="stat">
            <span class="stat-label">{t(lang, 'detail.avgCost')}</span>
            <span class="stat-value">{fmtMoney(totals.qty > 0 ? totals.cost / totals.qty : 0, 'TL', lang)}</span>
          </div>
          <div class="stat">
            <span class="stat-label">{t(lang, 'detail.value')}</span>
            <span class="stat-value"><Money value={totals.value} /></span>
          </div>
          <div class="stat">
            <span class="stat-label">{t(lang, 'detail.pl')}</span>
            <span class="stat-value" class:pos={totals.pl > 0} class:neg={totals.pl < 0}>
              <Money value={totals.pl} sign />
            </span>
            <span class="tiny num" class:pos={totals.plPct > 0} class:neg={totals.plPct < 0}>
              {fmtPct(totals.plPct, lang)}
            </span>
          </div>
        </div>

        <div class="col" style="gap:2px">
          {#each positions as view (view.holding.id)}
            <div class="mover">
              <span class="symbol-badge soft" style="width:26px;height:26px;font-size:9px">
                {view.portfolioName.slice(0, 2).toUpperCase()}
              </span>
              <div class="col grow" style="gap:1px;min-width:0">
                <span class="small strong truncate">{view.portfolioName}</span>
                <span class="tiny dim">
                  {fmtQty(view.qty, lang)} × {fmtMoney(view.holding.cost, 'TL', lang)}
                  {#if view.holding.date}· {fmtDateShort(view.holding.date, lang)}{/if}
                </span>
              </div>
              <div class="col" style="align-items:flex-end;gap:2px">
                <span class="small strong num"><Money value={view.value} /></span>
                <span class="tiny num" class:pos={view.pl > 0} class:neg={view.pl < 0}>{fmtPct(view.plPct, lang)}</span>
              </div>
              <button class="btn btn-ghost btn-icon btn-sm" onclick={() => (closeTarget = view)} aria-label={t(lang, 'assets.closeTitle')}>
                <Icon name="check" size={15} />
              </button>
            </div>
          {/each}
        </div>
      {/if}
    </section>

    <section class="card">
      <div class="card-head">
        <h2 class="card-title">{t(lang, 'detail.returns')}</h2>
      </div>
      {#if returns.length === 0}
        <p class="small muted" style="margin:0">{t(lang, 'detail.noData')}</p>
      {:else}
        <div class="stat-grid">
          {#each returns as [key, value] (key)}
            <div class="stat">
              <span class="stat-label">{t(lang, `ret.${key}`)}</span>
              <span class="stat-value" class:pos={Number(value) > 0} class:neg={Number(value) < 0}>
                {fmtPct(Number(value), lang)}
              </span>
            </div>
          {/each}
        </div>
      {/if}
      {#if fund && asset.fundType}
        <div class="settings-row" style="margin-top:8px">
          <span class="small muted">{t(lang, 'detail.fundType')}</span>
          <span class="small strong">{asset.fundType}</span>
        </div>
      {/if}
      {#if fund}
        <div class="settings-row">
          <span class="small muted">{t(lang, 'assets.taxRate')}</span>
          <span class="small strong">{fmtPctPlain(taxRateFor(new Date().toISOString().slice(0, 10), asset.fundType ?? asset.name) * 100, lang, 1)}</span>
        </div>
      {/if}
    </section>
  </div>

  {#if ratios.length > 0}
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">{t(lang, 'detail.fundamentals')}</h2>
        {#if f?.sec}<span class="card-sub">{f.sec}{f.sub ? ` · ${f.sub}` : ''}</span>{/if}
      </div>
      <div class="stat-grid">
        {#each ratios as [key, value, unit] (key)}
          <div class="stat">
            <span class="stat-label">{t(lang, key)}</span>
            <span class="stat-value">
              {Number(value).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US', {
                maximumFractionDigits: 2,
              })}{unit}
            </span>
          </div>
        {/each}
        {#if f?.mcap}
          <div class="stat">
            <span class="stat-label">{t(lang, 'detail.marketCap')}</span>
            <span class="stat-value">{fmtCompact(f.mcap, lang)} ₺</span>
          </div>
        {/if}
        {#if f?.vol}
          <div class="stat">
            <span class="stat-label">{t(lang, 'detail.volume')}</span>
            <span class="stat-value">{fmtCompact(f.vol, lang)}</span>
          </div>
        {/if}
        {#if f?.avgvol}
          <div class="stat">
            <span class="stat-label">{t(lang, 'detail.avgVolume')}</span>
            <span class="stat-value">{fmtCompact(f.avgvol, lang)}</span>
          </div>
        {/if}
        {#if f?.free}
          <div class="stat">
            <span class="stat-label">{t(lang, 'detail.freeFloat')}</span>
            <span class="stat-value">{fmtPctPlain(f.free, lang, 1)}</span>
          </div>
        {/if}
        {#if f?.emp}
          <div class="stat">
            <span class="stat-label">{t(lang, 'detail.employees')}</span>
            <span class="stat-value">{f.emp.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US')}</span>
          </div>
        {/if}
      </div>
    </section>
  {/if}

  {#if trades.length > 0}
    <section class="card flush">
      <div class="card-head" style="padding:15px 16px 0">
        <h2 class="card-title">{t(lang, 'nav.trades')}</h2>
        <span class="card-sub">{trades.length}</span>
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr>
              <th>{t(lang, 'trades.sellDate')}</th>
              <th class="align-right">{t(lang, 'trades.qty')}</th>
              <th class="align-right">{t(lang, 'trades.buy')}</th>
              <th class="align-right">{t(lang, 'trades.sell')}</th>
              <th class="align-right">{t(lang, 'trades.tax')}</th>
              <th class="align-right">{t(lang, 'trades.net')}</th>
            </tr>
          </thead>
          <tbody>
            {#each trades as trade (trade.id)}
              <tr>
                <td class="small muted num">{fmtDate(trade.sellDate, lang)}</td>
                <td class="align-right num">{fmtQty(trade.qty, lang)}</td>
                <td class="align-right num">{fmtMoney(trade.buyPrice, 'TL', lang)}</td>
                <td class="align-right num">{fmtMoney(trade.sellPrice, 'TL', lang)}</td>
                <td class="align-right num dim">{fmtMoney(taxOf(trade), 'TL', lang)}</td>
                <td class="align-right num strong" class:pos={netOf(trade) > 0} class:neg={netOf(trade) < 0}>
                  <Money value={netOf(trade)} sign />
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </section>
  {/if}

  <AddAssetModal open={addOpen} onclose={() => (addOpen = false)} presetAssetId={asset.id} />
  <ClosePositionModal open={closeTarget != null} view={closeTarget} onclose={() => (closeTarget = null)} />
{/if}
