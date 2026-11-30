<script lang="ts">
  import { app } from '../state/app_state.svelte';
  import { t, unit } from '../util/l10n';
  import { fmtDateShort, fmtMoney, fmtPct, fmtPctPlain } from '../util/fmt';
  import { computeTotals } from '../util/math';
  import { tradeStats } from '../util/closed_stats';
  import { closedProfitSeries, type ProfitChartRange } from '../util/monthly_profit';
  import Money from '../widgets/Money.svelte';
  import LineChart from '../widgets/LineChart.svelte';
  import EmptyState from '../widgets/EmptyState.svelte';

  const lang = $derived(app.state.settings.lang);
  /** Toplama dahil edilen tüm portföyler; kapanan işlem istatistikleri de global. */
  const totals = $derived(
    computeTotals(
      app.portfolioViews
        .filter((entry) => entry.portfolio.includeInTotal !== false)
        .flatMap((entry) => entry.views),
    ),
  );
  const closed = $derived(app.state.closedTrades);
  const stats = $derived(tradeStats(closed));

  const ranges: { key: ProfitChartRange; label: string }[] = [
    { key: '1w', label: 'period.1w' },
    { key: '1m', label: 'period.1m' },
    { key: '6m', label: 'period.6m' },
    { key: '1y', label: 'period.1y' },
    { key: 'ytd', label: 'period.ytd' },
    { key: 'all', label: 'period.all' },
  ];

  let range = $state<ProfitChartRange>('all');

  /**
   * Kapanan işlemlerin birikimli net K/Z'si. Gerçekleşen seridir: açık
   * pozisyonların K/Z'si hero'da gösterilir, grafiğe karışmaz.
   */
  const series = $derived.by(() => {
    const base = closedProfitSeries(closed, range);
    const points = base.points.map((point) => ({
      label: fmtDateShort(point.date, lang),
      value: point.value,
    }));
    return { points, last: base.total };
  });

  const statsList = $derived([
    { key: 'trades.net', value: stats.net, money: true, sign: true },
    { key: 'trades.gross', value: stats.gross, money: true, sign: true },
    { key: 'trades.tax', value: stats.tax, money: true, sign: false },
    { key: 'profit.cost', value: stats.cost, money: true, sign: false },
    { key: 'profit.wins', value: stats.wins, money: false, sign: false },
    { key: 'profit.losses', value: stats.losses, money: false, sign: false },
    { key: 'profit.winRate', value: stats.winRate, money: false, sign: false, pct: true },
    { key: 'trades.avgNet', value: stats.averageNet, money: true, sign: true },
  ]);
</script>

<div class="page-head">
  <div class="col">
    <h1 class="page-title">{t(lang, 'profit.title')}</h1>
    <p class="page-sub">{t(lang, 'profit.subtitle')}</p>
  </div>
  <span class="chip">
    {app.state.portfolios.length} {unit(lang, 'unit.portfolio', app.state.portfolios.length)}
  </span>
</div>

<section class="hero">
  <span class="hero-label">{t(lang, 'dash.totalPl')}</span>
  <div class="hero-value" class:pos={totals.pl > 0} class:neg={totals.pl < 0}>
    <Money value={totals.pl} sign />
  </div>
  <div class="row wrap" style="gap:8px;align-items:center">
    <span class="hero-badge">{fmtPct(totals.plPct, lang)}</span>
    <span class="hero-meta">
      <Money value={totals.daily} sign /> {t(lang, 'dash.today')} · {fmtPct(totals.dailyPct, lang)}
    </span>
  </div>
  <div class="hero-grid">
    <div class="hero-stat">
      <span>{t(lang, 'dash.totalValue')}</span>
      <strong><Money value={totals.value} /></strong>
    </div>
    <div class="hero-stat">
      <span>{t(lang, 'portfolio.totalCost')}</span>
      <strong><Money value={totals.cost} /></strong>
    </div>
  </div>
</section>

<section class="card">
  <div class="card-head">
    <div class="col" style="gap:1px">
      <h2 class="card-title">{t(lang, 'dash.historyChart')}</h2>
      <span class="card-sub">
        {t(lang, 'dash.historySubtitle', { n: closed.length })}
      </span>
    </div>
    <div class="segmented" role="tablist" aria-label={t(lang, 'trades.period')}>
      {#each ranges as item (item.key)}
        <button
          type="button"
          role="tab"
          aria-selected={range === item.key}
          class:active={range === item.key}
          onclick={() => (range = item.key)}
        >
          {t(lang, item.label)}
        </button>
      {/each}
    </div>
  </div>

  {#if series.points.length > 1}
    <LineChart
      values={series.points.map((point) => point.value)}
      labels={series.points.map((point) => point.label)}
      formatValue={(value) => fmtMoney(value, 'TL', lang, 0)}
      color={series.last >= 0 ? 'var(--pos)' : 'var(--neg)'}
    />
    <p class="tiny dim" style="margin-top:10px">{t(lang, 'dash.historyNote')}</p>
  {:else}
    <EmptyState icon="chart" title={t(lang, 'profit.empty')} text={t(lang, 'profit.emptyText')} />
  {/if}
</section>

<section class="card">
  <div class="card-head">
    <h2 class="card-title">{t(lang, 'profit.closedStats')}</h2>
    <span class="card-sub">
      {closed.length} {unit(lang, 'unit.trade', closed.length)}
    </span>
  </div>

  {#if closed.length === 0}
    <p class="small muted" style="padding:18px 0">{t(lang, 'trades.emptyText')}</p>
  {:else}
    <div class="stats-grid">
      {#each statsList as item (item.key)}
        <div class="stat-cell">
          <span class="stat-label">{t(lang, item.key)}</span>
          <span class="stat-value num">
            {#if item.money}
              <Money value={item.value} sign={item.sign} />
            {:else if item.pct}
              {fmtPctPlain(item.value, lang)}
            {:else}
              {item.value}
            {/if}
          </span>
        </div>
      {/each}
    </div>
  {/if}
</section>

<style>
  .hero {
    background: linear-gradient(140deg, color-mix(in srgb, var(--accent) 78%, #000), var(--accent));
    color: #fff;
    border-radius: 20px;
    padding: 22px 22px 18px;
    margin-bottom: 16px;
    box-shadow: 0 18px 40px -24px color-mix(in srgb, var(--accent) 70%, transparent);
  }
  .hero-label {
    font-size: 12.5px;
    color: rgba(255, 255, 255, 0.78);
  }
  .hero-value {
    font-size: 34px;
    font-weight: 750;
    letter-spacing: -0.6px;
    line-height: 1.15;
    margin: 4px 0 10px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .hero-value :global(.num) {
    color: #fff;
  }
  .hero-badge {
    font-size: 12px;
    font-weight: 700;
    padding: 3px 9px;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.16);
    color: #fff;
  }
  .hero-meta {
    font-size: 12px;
    color: rgba(255, 255, 255, 0.75);
  }
  .hero-meta :global(.num) {
    color: #fff;
  }
  .hero-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin-top: 16px;
    padding-top: 14px;
    border-top: 1px solid rgba(255, 255, 255, 0.16);
  }
  .hero-stat {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }
  .hero-stat span {
    font-size: 10.5px;
    color: rgba(255, 255, 255, 0.66);
  }
  .hero-stat strong {
    font-size: 13.5px;
    font-weight: 700;
    color: #fff;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .stats-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
  }
  .stat-cell {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 10px 12px;
    border-radius: 12px;
    background: var(--surface-2);
    border: 1px solid var(--divider);
    min-width: 0;
  }
  .stat-label {
    font-size: 10.5px;
    color: var(--text-dim);
  }
  .stat-value {
    font-size: 13px;
    font-weight: 700;
    color: var(--text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  @media (max-width: 900px) {
    .stats-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @media (max-width: 720px) {
    .hero-value {
      font-size: 27px;
    }
  }
</style>
