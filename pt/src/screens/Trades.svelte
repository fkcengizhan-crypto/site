<script lang="ts">
  import { app } from '../lib/store.svelte';
  import { t } from '../lib/i18n';
  import { badgeText, fmtDateShort, fmtMoney, fmtPct, fmtPctPlain, fmtQty, parseLocaleNumber } from '../lib/format';
  import { netOf, pnlClass, taxOf, tradeStats } from '../lib/math';
  import type { ClosedTrade, Period } from '../lib/types';
  import Icon from '../components/Icon.svelte';
  import Money from '../components/Money.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import LineChart from '../components/LineChart.svelte';
  import Modal from '../components/Modal.svelte';

  const lang = $derived(app.state.settings.lang);
  const trades = $derived(
    [...app.state.closedTrades].sort((a, b) => (a.sellDate < b.sellDate ? 1 : a.sellDate > b.sellDate ? -1 : 0)),
  );
  const stats = $derived(tradeStats(trades));

  let period = $state<Period>('all');
  const periods: Period[] = ['1m', '3m', '6m', '1y', 'all'];

  const PERIOD_DAYS: Record<Period, number> = {
    '1d': 1,
    '1w': 7,
    '1m': 30,
    '3m': 90,
    '6m': 180,
    '1y': 365,
    all: 36500,
  };

  const filtered = $derived.by(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - PERIOD_DAYS[period]);
    const iso = cutoff.toISOString().slice(0, 10);
    return trades.filter((trade) => !trade.sellDate || trade.sellDate >= iso);
  });

  const cumulative = $derived.by(() => {
    const ordered = [...filtered].sort((a, b) => (a.sellDate < b.sellDate ? -1 : 1));
    let sum = 0;
    const values = ordered.map((trade) => {
      sum += netOf(trade);
      return sum;
    });
    return {
      values,
      labels: ordered.map((trade) => fmtDateShort(trade.sellDate, lang)),
    };
  });

  let editTarget = $state<ClosedTrade | null>(null);
  let deleteTarget = $state<ClosedTrade | null>(null);

  let editQty = $state('');
  let editBuy = $state('');
  let editSell = $state('');
  let editBuyDate = $state('');
  let editSellDate = $state('');
  let editTax = $state('0');
  let editError = $state('');

  function openEdit(trade: ClosedTrade): void {
    editTarget = trade;
    editQty = String(trade.qty);
    editBuy = String(trade.buyPrice);
    editSell = String(trade.sellPrice);
    editBuyDate = trade.buyDate;
    editSellDate = trade.sellDate;
    editTax = String(Math.round(trade.taxRate * 1000) / 10);
    editError = '';
  }

  function saveEdit(): void {
    if (!editTarget) return;
    const qty = parseLocaleNumber(editQty);
    const buy = parseLocaleNumber(editBuy);
    const sell = parseLocaleNumber(editSell);
    const tax = parseLocaleNumber(editTax);
    if (qty == null || qty <= 0) {
      editError = 'Adet 0’dan büyük olmalı.';
      return;
    }
    if (buy == null || buy < 0 || sell == null || sell < 0) {
      editError = 'Fiyatlar negatif olamaz.';
      return;
    }
    app.updateTrade(editTarget.id, {
      qty,
      buyPrice: buy,
      sellPrice: sell,
      buyDate: editBuyDate,
      sellDate: editSellDate,
      taxRate: Math.min(Math.max((tax ?? 0) / 100, 0), 0.5),
    });
    app.showToast(t(lang, 'trades.updated'));
    editTarget = null;
  }

  function confirmDelete(): void {
    if (!deleteTarget) return;
    app.removeTrade(deleteTarget.id);
    app.showToast(t(lang, 'trades.deleted'));
    deleteTarget = null;
  }
</script>

<div class="page-head">
  <div class="col">
    <h1 class="page-title">{t(lang, 'trades.title')}</h1>
    <p class="page-sub">{t(lang, 'trades.subtitle')}</p>
  </div>
  <div class="segmented" role="tablist" aria-label={t(lang, 'trades.period')}>
    {#each periods as p (p)}
      <button type="button" role="tab" aria-selected={period === p} class:active={period === p} onclick={() => (period = p)}>
        {t(lang, `period.${p}`)}
      </button>
    {/each}
  </div>
</div>

{#if trades.length === 0}
  <div class="card">
    <EmptyState icon="trades" title={t(lang, 'trades.empty')} text={t(lang, 'trades.emptyText')}>
      <a class="btn btn-primary" href="#/assets">
        <Icon name="assets" size={16} />
        {t(lang, 'nav.assets')}
      </a>
    </EmptyState>
  </div>
{:else}
  <div class="grid grid-kpi">
    <div class="kpi">
      <span class="kpi-label"><Icon name="wallet" size={14} />{t(lang, 'trades.net')}</span>
      <span class="kpi-value" class:pos={stats.net > 0} class:neg={stats.net < 0}>
        <Money value={stats.net} sign />
      </span>
      <span class="kpi-meta">
        <span class="delta {pnlClass(stats.net)}">{t(lang, 'trades.count')}: {stats.count}</span>
      </span>
    </div>
    <div class="kpi">
      <span class="kpi-label"><Icon name="percent" size={14} />{t(lang, 'trades.winRate')}</span>
      <span class="kpi-value num">{fmtPctPlain(stats.winRate, lang, 1)}</span>
      <span class="kpi-meta">
        <span class="delta pos">{stats.wins}↑</span>
        <span class="delta neg">{stats.losses}↓</span>
      </span>
    </div>
    <div class="kpi">
      <span class="kpi-label"><Icon name="chart" size={14} />{t(lang, 'trades.avgNet')}</span>
      <span class="kpi-value" class:pos={stats.avgNet > 0} class:neg={stats.avgNet < 0}>
        <Money value={stats.avgNet} sign />
      </span>
      <span class="kpi-meta"><span class="small dim">{t(lang, 'trades.count')}: {stats.count}</span></span>
    </div>
    <div class="kpi">
      <span class="kpi-label"><Icon name="percent" size={14} />{t(lang, 'trades.tax')}</span>
      <span class="kpi-value"><Money value={stats.tax} /></span>
      <span class="kpi-meta"><span class="small dim">{t(lang, 'trades.gross')}: <Money value={stats.gross} /></span></span>
    </div>
  </div>

  <section class="card">
    <div class="card-head">
      <div class="col" style="gap:1px">
        <h2 class="card-title">{t(lang, 'trades.chartTitle')}</h2>
        <span class="card-sub">{filtered.length} {t(lang, 'trades.count').toLowerCase()} · {t(lang, `period.${period}`)}</span>
      </div>
    </div>
    {#if cumulative.values.length > 1}
      <LineChart
        values={cumulative.values}
        labels={cumulative.labels}
        formatValue={(v) => fmtMoney(v, 'TL', lang, 0)}
      />
    {:else}
      <p class="small muted" style="padding:20px 0;margin:0">{t(lang, 'trades.noData')}</p>
    {/if}
  </section>

  <section class="card flush">
    <div class="card-head" style="padding:15px 16px 0">
      <h2 class="card-title">{t(lang, 'trades.title')}</h2>
      <span class="card-sub">{filtered.length}</span>
    </div>
    {#if filtered.length === 0}
      <EmptyState icon="clock" title={t(lang, 'trades.empty')} text={t(lang, 'trades.noData')} />
    {:else}
      <div class="table-wrap desktop-only">
        <table class="data">
          <thead>
            <tr>
              <th>{t(lang, 'assets.name')}</th>
              <th class="hide-sm">{t(lang, 'trades.sellDate')}</th>
              <th class="align-right">{t(lang, 'trades.qty')}</th>
              <th class="align-right hide-sm">{t(lang, 'trades.buy')}</th>
              <th class="align-right hide-sm">{t(lang, 'trades.sell')}</th>
              <th class="align-right hide-sm">{t(lang, 'trades.tax')}</th>
              <th class="align-right">{t(lang, 'trades.net')}</th>
              <th class="align-right">{t(lang, 'common.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {#each filtered as trade (trade.id)}
              <tr>
                <td>
                  <div class="cell-symbol">
                    <span class="symbol-badge soft">{badgeText(trade.symbol)}</span>
                    <div class="col" style="gap:1px;min-width:0">
                      <span class="strong">{trade.symbol}</span>
                      <span class="tiny dim truncate" style="max-width:200px">{trade.name}</span>
                    </div>
                  </div>
                </td>
                <td class="hide-sm small muted num">
                  {fmtDateShort(trade.sellDate, lang)}
                  <div class="tiny dim" style="font-weight:500">{t(lang, 'trades.buyDate')}: {fmtDateShort(trade.buyDate, lang)}</div>
                </td>
                <td class="align-right num">{fmtQty(trade.qty, lang)}</td>
                <td class="align-right num hide-sm">{fmtMoney(trade.buyPrice, 'TL', lang)}</td>
                <td class="align-right num hide-sm">{fmtMoney(trade.sellPrice, 'TL', lang)}</td>
                <td class="align-right num hide-sm dim">{fmtMoney(taxOf(trade), 'TL', lang)}</td>
                <td class="align-right num strong" class:pos={netOf(trade) > 0} class:neg={netOf(trade) < 0}>
                  <Money value={netOf(trade)} sign />
                  <div class="tiny dim" style="font-weight:500">{fmtPct(((trade.sellPrice - trade.buyPrice) / Math.max(trade.buyPrice, 1e-9)) * 100, lang)}</div>
                </td>
                <td class="align-right">
                  <div class="row" style="justify-content:flex-end;gap:2px">
                    <button class="btn btn-ghost btn-icon btn-sm" onclick={() => openEdit(trade)} aria-label={t(lang, 'common.edit')}>
                      <Icon name="edit" size={15} />
                    </button>
                    <button class="btn btn-ghost btn-icon btn-sm" onclick={() => (deleteTarget = trade)} aria-label={t(lang, 'common.delete')}>
                      <Icon name="trash" size={15} />
                    </button>
                  </div>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <div class="asset-cards mobile-only">
        {#each filtered as trade (trade.id)}
          <div class="asset-card">
            <div class="asset-card-top">
              <span class="symbol-badge soft">{badgeText(trade.symbol)}</span>
              <div class="col grow" style="gap:1px;min-width:0">
                <span class="strong truncate">{trade.symbol}</span>
                <span class="tiny dim truncate">{trade.name}</span>
              </div>
              <div class="col" style="align-items:flex-end;gap:1px">
                <span class="strong num" class:pos={netOf(trade) > 0} class:neg={netOf(trade) < 0}>
                  <Money value={netOf(trade)} sign />
                </span>
                <span class="tiny num" class:pos={netOf(trade) > 0} class:neg={netOf(trade) < 0}>
                  {fmtPct(((trade.sellPrice - trade.buyPrice) / Math.max(trade.buyPrice, 1e-9)) * 100, lang)}
                </span>
              </div>
            </div>
            <div class="asset-card-metrics">
              <div><span>{t(lang, 'trades.qty')}</span><span>{fmtQty(trade.qty, lang)}</span></div>
              <div><span>{t(lang, 'trades.sellDate')}</span><span>{fmtDateShort(trade.sellDate, lang)}</span></div>
              <div><span>{t(lang, 'trades.buyDate')}</span><span>{fmtDateShort(trade.buyDate, lang)}</span></div>
            </div>
            {#if taxOf(trade) > 0}
              <span class="tiny dim num">{t(lang, 'trades.tax')}: {fmtMoney(taxOf(trade), 'TL', lang)}</span>
            {/if}
            <div class="row" style="justify-content:flex-end;gap:6px">
              <button class="btn btn-sm" onclick={() => openEdit(trade)}>{t(lang, 'common.edit')}</button>
              <button class="btn btn-sm btn-danger" onclick={() => (deleteTarget = trade)}>{t(lang, 'common.delete')}</button>
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </section>
{/if}

<Modal open={editTarget != null} title={t(lang, 'trades.editTitle')} subtitle={editTarget?.symbol} onclose={() => (editTarget = null)}>
  <div class="form-grid">
    <label class="field">
      <span class="label">{t(lang, 'trades.qty')}</span>
      <input class="input" inputmode="decimal" bind:value={editQty} />
    </label>
    <label class="field">
      <span class="label">{t(lang, 'trades.buy')} (₺)</span>
      <input class="input" inputmode="decimal" bind:value={editBuy} />
    </label>
    <label class="field">
      <span class="label">{t(lang, 'trades.sell')} (₺)</span>
      <input class="input" inputmode="decimal" bind:value={editSell} />
    </label>
    <label class="field">
      <span class="label">{t(lang, 'trades.buyDate')}</span>
      <input class="input" type="date" bind:value={editBuyDate} />
    </label>
    <label class="field">
      <span class="label">{t(lang, 'trades.sellDate')}</span>
      <input class="input" type="date" bind:value={editSellDate} />
    </label>
    <label class="field">
      <span class="label">{t(lang, 'assets.taxRate')} (%)</span>
      <input class="input" inputmode="decimal" bind:value={editTax} />
    </label>
  </div>
  {#if editError}
    <div class="banner" role="alert"><Icon name="alert" size={16} /><span>{editError}</span></div>
  {/if}
  {#snippet footer()}
    <button class="btn" onclick={() => (editTarget = null)}>{t(lang, 'common.cancel')}</button>
    <button class="btn btn-primary" onclick={saveEdit}>{t(lang, 'common.save')}</button>
  {/snippet}
</Modal>

<Modal open={deleteTarget != null} title={t(lang, 'common.delete')} onclose={() => (deleteTarget = null)}>
  <p class="small muted" style="margin:0">{t(lang, 'trades.deleteConfirm')}</p>
  {#snippet footer()}
    <button class="btn" onclick={() => (deleteTarget = null)}>{t(lang, 'common.cancel')}</button>
    <button class="btn btn-danger" onclick={confirmDelete}>{t(lang, 'common.delete')}</button>
  {/snippet}
</Modal>
