<script lang="ts">
  import { app } from '../lib/store.svelte';
  import { ui } from '../lib/ui.svelte';
  import { t, unit } from '../lib/i18n';
  import { badgeText, fmtCompact, fmtDateShort, fmtMoney, fmtPct, fmtPctPlain, todayIso } from '../lib/format';
  import {
    CATEGORY_COLOR,
    computeTotals,
    dailyTradeNet,
    pnlClass,
    topMovers,
    viewsFor,
    type HistoryPoint,
  } from '../lib/math';
  import type { Period } from '../lib/types';
  import Money from '../components/Money.svelte';
  import Icon from '../components/Icon.svelte';
  import Donut from '../components/Donut.svelte';
  import LineChart from '../components/LineChart.svelte';
  import EmptyState from '../components/EmptyState.svelte';

  const lang = $derived(app.state.settings.lang);
  const totals = $derived(app.totals);
  const loading = $derived(!app.ready || (app.marketStatus === 'loading' && app.assets.length === 0));

  let period = $state<Period>('all');

  const PERIOD_DAYS: Record<Period, number> = {
    '1d': 1,
    '1w': 7,
    '1m': 30,
    '3m': 90,
    '6m': 180,
    '1y': 365,
    all: 36500,
  };

  const periods: Period[] = ['1w', '1m', '3m', '6m', '1y', 'all'];

  /**
   * Açık pozisyonların K/Z'si grafiğin son noktasına eklenir; böylece
   * "tarihsel değişim" açık pozisyonlarla kapanır. Dönem seçilince seri
   * sıfırdan başlar, "Tümü" ise ilk işlemden bugüne birikir.
   */
  const openPl = $derived(computeTotals(viewsFor(app.state, app.assets)).pl);

  const history = $derived.by(() => {
    const today = todayIso();
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - PERIOD_DAYS[period]);
    const cutoffIso = cutoff.toISOString().slice(0, 10);
    const closed = app.state.closedTrades.filter(
      (trade) => trade.sellDate && trade.sellDate <= today,
    );
    const trades =
      period === 'all'
        ? closed
        : closed.filter((trade) => trade.sellDate >= cutoffIso);
    const daily = dailyTradeNet(trades);
    const points: HistoryPoint[] = [];
    // Seçili dönem sıfırdan başlar: kesim tarihindeki değişim 0 kabul edilir.
    if (period !== 'all') points.push({ d: cutoffIso, v: 0 });
    points.push(
      ...daily.filter((point) => point.d !== today && point.d > cutoffIso),
    );
    const realized = daily.length > 0 ? daily[daily.length - 1].v : 0;
    points.push({ d: today, v: realized + openPl });
    if (points.length < 2) {
      return { values: [] as number[], labels: [] as string[], last: 0 };
    }
    return {
      values: points.map((point) => point.v),
      labels: points.map((point) => fmtDateShort(point.d, lang)),
      last: points[points.length - 1].v,
    };
  });

  const movers = $derived(topMovers(app.totalViews, 4));

  const donutSlices = $derived(
    app.slices.map((slice) => ({
      label: t(lang, `cat.${slice.category}`),
      value: slice.value,
      color: CATEGORY_COLOR[slice.category],
      pct: slice.pct,
      category: slice.category,
    })),
  );

  function addFirst(): void {
    if (app.state.portfolios.length === 0) {
      app.createPortfolio('Ana Portföy');
    }
    ui.openAddAsset();
    location.hash = '#/assets';
  }

  function selectPortfolio(id: string): void {
    app.selectPortfolio(id);
  }
</script>

{#if loading}
  <div class="page-head">
    <div class="col" style="gap:8px">
      <div class="sk sk-title"></div>
      <div class="sk sk-line" style="width:220px"></div>
    </div>
  </div>
  <div class="grid grid-kpi">
    {#each Array(4) as _}
      <div class="sk sk-card"></div>
    {/each}
  </div>
  <div class="grid grid-2">
    <div class="sk" style="height:300px;border-radius:18px"></div>
    <div class="sk" style="height:300px;border-radius:18px"></div>
  </div>
{:else if totals.count === 0}
  <div class="page-head">
    <div class="col">
      <h1 class="page-title">{t(lang, 'dash.title')}</h1>
      <p class="page-sub">{t(lang, 'dash.subtitle')}</p>
    </div>
  </div>
  <div class="card">
    <EmptyState icon="sparkles" title={t(lang, 'dash.noHoldings')} text={t(lang, 'dash.noHoldingsText')}>
      <button class="btn btn-primary" onclick={addFirst}>
        <Icon name="plus" size={16} />
        {t(lang, 'dash.addFirst')}
      </button>
    </EmptyState>
  </div>
{:else}
  <div class="page-head">
    <div class="col">
      <h1 class="page-title">{t(lang, 'dash.title')}</h1>
      <p class="page-sub">{t(lang, 'dash.subtitle')}</p>
    </div>
    <div class="row wrap">
      <span class="chip">
        <span class="dot {app.marketStatus === 'error' ? 'error' : app.marketSource === 'live' ? 'live' : 'cached'}"></span>
        {app.marketSource === 'live' ? t(lang, 'common.live') : app.marketSource === 'cache' ? t(lang, 'common.cached') : t(lang, 'common.offline')}
      </span>
      <span class="chip">{app.marketUpdated || '—'}</span>
    </div>
  </div>

  <div class="grid grid-kpi">
    <div class="kpi">
      <span class="kpi-label"><Icon name="wallet" size={14} />{t(lang, 'dash.totalValue')}</span>
      <span class="kpi-value"><Money value={totals.value} /></span>
      <span class="kpi-meta">
        <span class="delta {pnlClass(totals.dailyPct)}">{fmtPct(totals.dailyPct, lang)}</span>
        <span>{t(lang, 'dash.today')}</span>
      </span>
    </div>

    <div class="kpi">
      <span class="kpi-label"><Icon name="chart" size={14} />{t(lang, 'dash.dailyPl')}</span>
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
      <span class="kpi-label"><Icon name="layers" size={14} />{t(lang, 'dash.assets')}</span>
      <span class="kpi-value num">{totals.count}</span>
      <span class="kpi-meta">
        <span class="delta">{app.state.portfolios.length}</span>
        <span>{unit(lang, 'unit.portfolio', app.state.portfolios.length)}</span>
      </span>
    </div>
  </div>

  <div class="grid grid-2">
    <section class="card">
      <div class="card-head">
        <div class="col" style="gap:1px">
          <h2 class="card-title">{t(lang, 'dash.historyChart')}</h2>
          <span class="card-sub">
            {t(lang, 'dash.historySubtitle', { n: app.state.closedTrades.length })}
          </span>
        </div>
        <div class="segmented" role="tablist" aria-label={t(lang, 'trades.period')}>
          {#each periods as p (p)}
            <button
              type="button"
              role="tab"
              aria-selected={period === p}
              class:active={period === p}
              onclick={() => (period = p)}
            >
              {t(lang, `period.${p}`)}
            </button>
          {/each}
        </div>
      </div>

      {#if history.values.length > 1}
        <LineChart
          values={history.values}
          labels={history.labels}
          formatValue={(v) => fmtMoney(v, 'TL', lang, 0)}
          color={history.last >= 0 ? 'var(--pos)' : 'var(--neg)'}
        />
        <p class="tiny dim" style="margin-top:10px">{t(lang, 'dash.historyNote')}</p>
      {:else}
        <p class="small muted" style="padding:24px 0">{t(lang, 'dash.historyEmpty')}</p>
      {/if}
    </section>

    <section class="card">
      <div class="card-head">
        <h2 class="card-title">{t(lang, 'dash.allocation')}</h2>
        <span class="card-sub">{app.slices.length} {unit(lang, 'unit.category', app.slices.length)}</span>
      </div>
      <div class="donut-wrap">
        <Donut
          slices={donutSlices}
          size={160}
          thickness={18}
          centerValue={`${fmtCompact(totals.value, lang)} ₺`}
          centerLabel={t(lang, 'common.total')}
        />
        <div class="col grow" style="gap:9px;min-width:150px">
          {#each donutSlices as slice (slice.category)}
            <div class="row-between" style="gap:10px">
              <span class="legend-item">
                <span class="legend-swatch" style="background:{slice.color}"></span>
                {slice.label}
              </span>
              <span class="num small strong">{fmtPctPlain(slice.pct, lang, 1)}</span>
            </div>
          {/each}
        </div>
      </div>
    </section>
  </div>

  <div class="grid grid-2">
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">{t(lang, 'dash.movers')}</h2>
        <a class="link small" href="#/assets">{t(lang, 'common.details')}</a>
      </div>
      {#each movers as view (view.holding.id)}
        <div class="mover">
          <span class="symbol-badge soft">{badgeText(view.asset.symbol)}</span>
          <div class="col grow" style="gap:1px;min-width:0">
            <span class="strong truncate" style="font-size:12.5px">{view.asset.symbol}</span>
            <span class="tiny dim truncate">{view.asset.name}</span>
          </div>
          <div class="col" style="align-items:flex-end;gap:1px">
            <span class="small strong num" class:pos={view.pl > 0} class:neg={view.pl < 0}>
              <Money value={view.pl} sign />
            </span>
            <span class="tiny num" class:pos={view.plPct > 0} class:neg={view.plPct < 0}>
              {fmtPct(view.plPct, lang)}
            </span>
          </div>
        </div>
      {/each}
    </section>

    <section class="card">
      <div class="card-head">
        <h2 class="card-title">{t(lang, 'dash.portfolios')}</h2>
        <a class="btn btn-ghost btn-sm" href="#/settings">
          <Icon name="settings" size={14} />
          {t(lang, 'common.edit')}
        </a>
      </div>
      <div class="col" style="gap:2px">
        {#each app.portfolioViews as item (item.portfolio.id)}
          <button
            type="button"
            class="mover"
            style="width:100%;text-align:left;background:none;padding-inline:0"
            onclick={() => selectPortfolio(item.portfolio.id)}
          >
            <span
              class="symbol-badge soft"
              style={!app.isAllPortfolios() && app.isPortfolioSelected(item.portfolio.id)
                ? 'background:var(--accent);color:var(--accent-contrast)'
                : ''}
            >
              {item.portfolio.name.slice(0, 2).toUpperCase()}
            </span>
            <div class="col grow" style="gap:1px;min-width:0">
              <span class="strong truncate" style="font-size:12.5px">{item.portfolio.name}</span>
              <span class="tiny dim">{item.views.length} {t(lang, 'assets.holdingsCount')}</span>
            </div>
            <div class="col" style="align-items:flex-end;gap:1px">
              <span class="small strong num"><Money value={item.totals.value} /></span>
              <span class="tiny num" class:pos={item.totals.pl > 0} class:neg={item.totals.pl < 0}>
                {fmtPct(item.totals.plPct, lang)}
              </span>
            </div>
          </button>
        {:else}
          <p class="small muted" style="padding:10px 0">{t(lang, 'dash.noPortfolios')}</p>
        {/each}
      </div>
    </section>
  </div>
{/if}
