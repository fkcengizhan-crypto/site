<script lang="ts">
  import { app } from '../state/app_state.svelte';
  import { ui } from '../state/global.svelte';
  import { t, unit } from '../util/l10n';
  import {
    badgeText,
    fmtPct,
    fmtPctPlain,
    fmtQty,
    parseLocaleNumber,
  } from '../util/fmt';
  import { CATEGORY_COLOR, allocation, computeTotals, type AssetView } from '../util/math';
  import { tradeStats } from '../util/closed_stats';
  import type { Holding, Portfolio } from '../models';
  import Icon from '../widgets/Icon.svelte';
  import Money from '../widgets/Money.svelte';
  import EmptyState from '../widgets/EmptyState.svelte';
  import Modal from '../widgets/Modal.svelte';
  import AddAssetModal from '../widgets/AddAssetModal.svelte';
  import ClosePositionModal from '../widgets/ClosePositionModal.svelte';

  interface Props {
    id: string;
  }

  let { id }: Props = $props();

  type SortKey = 'symbol' | 'qty' | 'cost' | 'value' | 'pl' | 'day';

  const lang = $derived(app.state.settings.lang);
  const item = $derived(app.portfolioViews.find((entry) => entry.portfolio.id === id) ?? null);
  /** Portföyün kategori dağılımı ve bu portföye ait kapanan işlemler. */
  const slices = $derived(allocation(item?.views ?? []));
  const closed = $derived(
    item
      ? app.state.closedTrades.filter((trade) => trade.portfolioName === item.portfolio.name)
      : [],
  );
  const stats = $derived(tradeStats(closed));
  /** Toplama dahil portföylerin toplam değeri; pay hesabı için. */
  const globalValue = $derived(
    computeTotals(
      app.portfolioViews
        .filter((entry) => entry.portfolio.includeInTotal !== false)
        .flatMap((entry) => entry.views),
    ).value,
  );
  const sharePct = $derived(
    item && item.portfolio.includeInTotal !== false && globalValue > 0
      ? (item.totals.value / globalValue) * 100
      : null,
  );

  let sortKey = $state<SortKey>('value');
  let sortDir = $state<'asc' | 'desc'>('desc');

  let addOpen = $state(false);
  let addSeed = $state<string | null>(null);
  let actionsOpen = $state(false);
  let editTarget = $state<AssetView | null>(null);
  let closeTarget = $state<AssetView | null>(null);
  let deleteTarget = $state<AssetView | null>(null);

  let editQty = $state('');
  let editCost = $state('');
  let editDate = $state('');
  let editNote = $state('');
  let editError = $state('');

  const sorted = $derived.by(() => {
    const list = [...(item?.views ?? [])];
    const dir = sortDir === 'asc' ? 1 : -1;
    return list.sort((a, b) => {
      switch (sortKey) {
        case 'symbol':
          return a.asset.symbol.localeCompare(b.asset.symbol, 'tr') * dir;
        case 'qty':
          return (a.qty - b.qty) * dir;
        case 'cost':
          return (a.holding.cost - b.holding.cost) * dir;
        case 'pl':
          return (a.pl - b.pl) * dir;
        case 'day':
          return (a.daily - b.daily) * dir;
        default:
          return (a.value - b.value) * dir;
      }
    });
  });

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

  function openAdd(seed?: string): void {
    addSeed = seed ?? null;
    addOpen = true;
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

  function rename(portfolio: Portfolio): void {
    const next = window.prompt(t(lang, 'portfolio.renamePrompt'), portfolio.name);
    if (next && next.trim()) {
      app.renamePortfolio(portfolio.id, next);
      app.showToast(t(lang, 'portfolio.renamed'), 'ok');
    }
    actionsOpen = false;
  }

  function toggleInclude(portfolio: Portfolio): void {
    app.setPortfolioIncluded(portfolio.id, portfolio.includeInTotal === false);
    actionsOpen = false;
  }

  function removePortfolio(portfolio: Portfolio): void {
    if (window.confirm(t(lang, 'portfolio.deleteConfirm', { name: portfolio.name }))) {
      app.deletePortfolio(portfolio.id);
      app.showToast(t(lang, 'portfolio.deleted'), 'ok');
      location.hash = '#/portfolio';
    }
    actionsOpen = false;
  }
</script>

{#if !item}
  <div class="page-head">
    <div class="col">
      <h1 class="page-title">{t(lang, 'portfolio.notFound')}</h1>
      <p class="page-sub">{t(lang, 'portfolio.notFoundText')}</p>
    </div>
  </div>
  <section class="card">
    <EmptyState icon="assets" title={t(lang, 'portfolio.notFound')}>
      <a class="btn btn-primary" href="#/portfolio">{t(lang, 'portfolio.back')}</a>
    </EmptyState>
  </section>
{:else}
  <div class="page-head">
    <div class="col">
      <a class="back-link" href="#/portfolio">
        <Icon name="chevronLeft" size={15} />
        {t(lang, 'portfolio.back')}
      </a>
      <h1 class="page-title">{item.portfolio.name}</h1>
      <p class="page-sub">
        {item.views.length} {t(lang, 'assets.holdingsCount')} · {t(lang, 'portfolio.detailSubtitle')}
      </p>
    </div>
    <div class="row wrap" style="gap:6px">
      <button class="btn btn-sm" onclick={() => (actionsOpen = true)}>
        <Icon name="settings" size={15} />
        <span class="hide-sm">{t(lang, 'portfolio.actions')}</span>
      </button>
      <button class="btn btn-primary btn-sm" onclick={() => openAdd()}>
        <Icon name="plus" size={15} />
        {t(lang, 'assets.add')}
      </button>
    </div>
  </div>

  <section class="hero">
    <span class="hero-label">{t(lang, 'dash.totalValue')}</span>
    <div class="hero-value"><Money value={item.totals.value} /></div>
    <div class="row wrap" style="gap:8px;align-items:center">
      <span class="hero-badge" class:pos={item.totals.daily > 0} class:neg={item.totals.daily < 0}>
        {fmtPct(item.totals.dailyPct, lang)}
      </span>
      <span class="hero-meta">
        <Money value={item.totals.daily} sign /> {t(lang, 'dash.today')}
      </span>
    </div>
    <div class="hero-grid">
      <div class="hero-stat">
        <span>{t(lang, 'portfolio.totalCost')}</span>
        <strong><Money value={item.totals.cost} /></strong>
      </div>
      <div class="hero-stat">
        <span>{t(lang, 'dash.totalPl')}</span>
        <strong class:pos={item.totals.pl > 0} class:neg={item.totals.pl < 0}>
          <Money value={item.totals.pl} sign />
        </strong>
      </div>
    </div>
  </section>

  <section class="card flush">
    <div class="card-head" style="padding:15px 16px 0">
      <h2 class="card-title">{t(lang, 'portfolio.holdings')}</h2>
      <span class="card-sub">
        {item.views.length} {unit(lang, 'unit.asset', item.views.length)}
      </span>
    </div>

    {#if item.views.length === 0}
      <EmptyState icon="assets" title={t(lang, 'dash.emptyPortfolio')} text={t(lang, 'assets.emptyText')}>
        <button class="btn btn-primary" onclick={() => openAdd()}>
          <Icon name="plus" size={16} />
          {t(lang, 'assets.add')}
        </button>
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
              <th class="sortable align-right" onclick={() => toggleSort('value')}>
                {t(lang, 'assets.value')}<span class="arrow">{arrow('value')}</span>
              </th>
              <th class="sortable align-right" onclick={() => toggleSort('pl')}>
                {t(lang, 'assets.pl')}<span class="arrow">{arrow('pl')}</span>
              </th>
              <th class="align-right">{t(lang, 'common.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {#each sorted as view (view.holding.id)}
              <tr>
                <td>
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
                </td>
                <td class="hide-sm">
                  <span class="badge">{t(lang, `cat.${view.asset.category}`)}</span>
                </td>
                <td class="align-right num">{fmtQty(view.qty, lang)}</td>
                <td class="align-right num">
                  <Money value={view.holding.cost} digits={view.holding.cost < 1 ? 4 : 2} />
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
                    <button
                      class="btn btn-ghost btn-icon btn-sm"
                      onclick={() => (deleteTarget = view)}
                      aria-label={t(lang, 'common.remove')}
                      title={t(lang, 'common.remove')}
                    >
                      <Icon name="trash" size={15} />
                    </button>
                  </div>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <div class="mobile-only holding-list">
        {#each sorted as view (view.holding.id)}
          <div class="holding-card">
            <a class="holding-main" href={`#/asset/${encodeURIComponent(view.asset.id)}`}>
              <span
                class="symbol-badge"
                style={`background:linear-gradient(140deg, ${CATEGORY_COLOR[view.asset.category]}, color-mix(in srgb, ${CATEGORY_COLOR[view.asset.category]} 55%, #000))`}
              >
                {badgeText(view.asset.symbol)}
              </span>
              <span class="col grow" style="gap:2px;min-width:0">
                <span class="strong truncate">{view.asset.symbol}</span>
                <span class="tiny dim truncate">
                  {fmtQty(view.qty, lang)} · <Money value={view.holding.cost} digits={view.holding.cost < 1 ? 4 : 2} />
                </span>
              </span>
              <span class="col" style="align-items:flex-end;gap:2px">
                <span class="strong num"><Money value={view.value} /></span>
                <span class="tiny num" class:pos={view.pl > 0} class:neg={view.pl < 0}>
                  {fmtPct(view.plPct, lang)}
                </span>
              </span>
            </a>
            <div class="row holding-actions">
              <button class="btn btn-ghost btn-sm" onclick={() => openEdit(view)}>
                <Icon name="edit" size={14} />
                {t(lang, 'common.edit')}
              </button>
              <button class="btn btn-ghost btn-sm" onclick={() => (closeTarget = view)}>
                <Icon name="check" size={14} />
                {t(lang, 'assets.closeTitle')}
              </button>
              <button
                class="btn btn-ghost btn-icon btn-sm"
                onclick={() => (deleteTarget = view)}
                aria-label={t(lang, 'common.remove')}
              >
                <Icon name="trash" size={14} />
              </button>
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </section>

  <section class="card" style="margin-top:16px">
    <div class="card-head">
      <h2 class="card-title">{t(lang, 'dash.allocation')}</h2>
      <span class="card-sub">
        {slices.length} {unit(lang, 'unit.category', slices.length)}
      </span>
    </div>
    {#if slices.length === 0}
      <p class="small muted" style="margin:0">{t(lang, 'portfolio.noAllocation')}</p>
    {:else}
      <div class="alloc-list">
        {#each slices as slice (slice.category)}
          <div class="alloc-row">
            <span
              class="alloc-dot"
              style={`background:${CATEGORY_COLOR[slice.category]}`}
            ></span>
            <span class="alloc-name truncate">{t(lang, `cat.${slice.category}`)}</span>
            <span class="alloc-track">
              <span
                class="alloc-fill"
                style={`width:${Math.min(slice.pct, 100)}%;background:${CATEGORY_COLOR[slice.category]}`}
              ></span>
            </span>
            <span class="alloc-value num"><Money value={slice.value} /></span>
            <span class="alloc-pct num">{fmtPctPlain(slice.pct, lang, 1)}</span>
          </div>
        {/each}
      </div>
    {/if}
  </section>

  <section class="card" style="margin-top:16px">
    <div class="card-head">
      <h2 class="card-title">{t(lang, 'portfolio.stats')}</h2>
      <span class="card-sub">
        {closed.length} {unit(lang, 'unit.trade', closed.length)}
      </span>
    </div>

    <div class="stats-grid">
      <div class="stat-cell">
        <span class="stat-label">{t(lang, 'portfolio.assetCount')}</span>
        <span class="stat-value num">{item.views.length}</span>
      </div>
      <div class="stat-cell">
        <span class="stat-label">{t(lang, 'portfolio.categoryCount')}</span>
        <span class="stat-value num">{slices.length}</span>
      </div>
      <div class="stat-cell">
        <span class="stat-label">{t(lang, 'portfolio.totalCost')}</span>
        <span class="stat-value num"><Money value={item.totals.cost} /></span>
      </div>
      <div class="stat-cell">
        <span class="stat-label">{t(lang, 'dash.totalPl')}</span>
        <span class="stat-value num" class:pos={item.totals.pl > 0} class:neg={item.totals.pl < 0}>
          <Money value={item.totals.pl} sign />
        </span>
        <span class="stat-sub num" class:pos={item.totals.pl > 0} class:neg={item.totals.pl < 0}>
          {fmtPct(item.totals.plPct, lang)}
        </span>
      </div>
      <div class="stat-cell">
        <span class="stat-label">{t(lang, 'assets.dailyPl')}</span>
        <span class="stat-value num" class:pos={item.totals.daily > 0} class:neg={item.totals.daily < 0}>
          <Money value={item.totals.daily} sign />
        </span>
        <span class="stat-sub num" class:pos={item.totals.daily > 0} class:neg={item.totals.daily < 0}>
          {fmtPct(item.totals.dailyPct, lang)}
        </span>
      </div>
      <div class="stat-cell">
        <span class="stat-label">
          {item.portfolio.includeInTotal !== false
            ? t(lang, 'portfolio.share')
            : t(lang, 'portfolio.excluded')}
        </span>
        <span class="stat-value num">
          {sharePct == null ? '—' : fmtPctPlain(sharePct, lang, 1)}
        </span>
        <span class="stat-sub small dim">
          {item.portfolio.includeInTotal !== false
            ? t(lang, 'portfolio.included')
            : t(lang, 'portfolio.excluded')}
        </span>
      </div>
    </div>

    {#if stats.count > 0}
      <div class="stats-grid trade-grid">
        <div class="stat-cell">
          <span class="stat-label">{t(lang, 'trades.net')}</span>
          <span class="stat-value num" class:pos={stats.net > 0} class:neg={stats.net < 0}>
            <Money value={stats.net} sign />
          </span>
        </div>
        <div class="stat-cell">
          <span class="stat-label">{t(lang, 'trades.gross')}</span>
          <span class="stat-value num"><Money value={stats.gross} sign /></span>
        </div>
        <div class="stat-cell">
          <span class="stat-label">{t(lang, 'trades.tax')}</span>
          <span class="stat-value num"><Money value={stats.tax} /></span>
        </div>
        <div class="stat-cell">
          <span class="stat-label">{t(lang, 'profit.wins')} / {t(lang, 'profit.losses')}</span>
          <span class="stat-value num">{stats.wins} / {stats.losses}</span>
          <span class="stat-sub small dim">{t(lang, 'profit.winRate')} {fmtPct(stats.winRate, lang)}</span>
        </div>
      </div>
    {/if}
  </section>

  <Modal
    open={actionsOpen}
    title={item.portfolio.name}
    subtitle={t(lang, 'portfolio.actions')}
    onclose={() => (actionsOpen = false)}
  >
    <div class="col" style="gap:8px">
      <button class="btn" onclick={() => rename(item.portfolio)}>
        <Icon name="edit" size={15} />
        {t(lang, 'portfolio.rename')}
      </button>
      <button class="btn" onclick={() => toggleInclude(item.portfolio)}>
        <Icon name="check" size={15} />
        {item.portfolio.includeInTotal === false
          ? t(lang, 'portfolio.includeOn')
          : t(lang, 'portfolio.includeOff')}
      </button>
      <button class="btn btn-danger" onclick={() => removePortfolio(item.portfolio)}>
        <Icon name="trash" size={15} />
        {t(lang, 'portfolio.delete')}
      </button>
    </div>
  </Modal>

  <Modal
    open={editTarget != null}
    title={t(lang, 'assets.editTitle')}
    subtitle={editTarget?.asset.name}
    onclose={() => (editTarget = null)}
  >
    {#if editTarget}
      <div class="col" style="gap:10px">
        <div class="row" style="gap:10px">
          <div class="col grow" style="gap:5px">
            <label class="label" for="edit-qty">{t(lang, 'assets.qtyLabel')}</label>
            <input id="edit-qty" class="input" bind:value={editQty} inputmode="decimal" />
          </div>
          <div class="col grow" style="gap:5px">
            <label class="label" for="edit-cost">{t(lang, 'assets.costLabel')}</label>
            <input id="edit-cost" class="input" bind:value={editCost} inputmode="decimal" />
          </div>
        </div>
        <div class="row" style="gap:10px">
          <div class="col grow" style="gap:5px">
            <label class="label" for="edit-date">{t(lang, 'assets.dateLabel')}</label>
            <input id="edit-date" class="input" type="date" bind:value={editDate} />
          </div>
          <div class="col grow" style="gap:5px">
            <label class="label" for="edit-note">{t(lang, 'assets.noNote')}</label>
            <input id="edit-note" class="input" bind:value={editNote} />
          </div>
        </div>
        {#if editError}<span class="small neg">{editError}</span>{/if}
        <div class="row" style="justify-content:flex-end;gap:8px">
          <button class="btn" onclick={() => (editTarget = null)}>{t(lang, 'common.cancel')}</button>
          <button class="btn btn-primary" onclick={saveEdit}>{t(lang, 'common.save')}</button>
        </div>
      </div>
    {/if}
  </Modal>

  <Modal
    open={deleteTarget != null}
    title={t(lang, 'common.remove')}
    subtitle={deleteTarget?.asset.name}
    onclose={() => (deleteTarget = null)}
  >
    <p class="small" style="margin:0 0 12px">{t(lang, 'assets.deleteConfirm')}</p>
    <div class="row" style="justify-content:flex-end;gap:8px">
      <button class="btn" onclick={() => (deleteTarget = null)}>{t(lang, 'common.cancel')}</button>
      <button class="btn btn-danger" onclick={confirmDelete}>{t(lang, 'common.remove')}</button>
    </div>
  </Modal>

  <ClosePositionModal
    open={closeTarget != null}
    view={closeTarget}
    onclose={() => (closeTarget = null)}
  />
  <AddAssetModal
    open={addOpen}
    onclose={() => (addOpen = false)}
    presetAssetId={addSeed ?? undefined}
    presetPortfolioId={id}
  />
{/if}

<style>
  .back-link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    color: var(--text-dim);
    margin-bottom: 2px;
  }
  .back-link:hover {
    color: var(--accent-strong);
  }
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
  .hero-stat strong.pos {
    color: #b9f6cd;
  }
  .hero-stat strong.neg {
    color: #ffc9c2;
  }
  .holding-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
  }
  .holding-card {
    border: 1px solid var(--divider);
    border-radius: 14px;
    background: var(--surface);
    padding: 10px 12px;
  }
  .holding-main {
    display: flex;
    align-items: center;
    gap: 10px;
    color: inherit;
  }
  .holding-actions {
    gap: 4px;
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--divider);
  }
  .alloc-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .alloc-row {
    display: grid;
    grid-template-columns: 10px minmax(84px, 120px) minmax(0, 1fr) auto 56px;
    align-items: center;
    gap: 10px;
  }
  .alloc-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
  }
  .alloc-name {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--text);
  }
  .alloc-track {
    height: 7px;
    border-radius: 999px;
    background: var(--surface-2);
    overflow: hidden;
  }
  .alloc-fill {
    display: block;
    height: 100%;
    border-radius: 999px;
  }
  .alloc-value {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--text);
    white-space: nowrap;
  }
  .alloc-pct {
    font-size: 11.5px;
    color: var(--text-dim);
    text-align: right;
    white-space: nowrap;
  }
  .stats-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }
  .stats-grid.trade-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid var(--divider);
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
  .stat-sub {
    font-size: 11px;
  }
  @media (max-width: 900px) {
    .stats-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .stats-grid.trade-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .alloc-row {
      grid-template-columns: 10px minmax(0, 1fr) auto 52px;
    }
    .alloc-track {
      display: none;
    }
  }
  @media (max-width: 720px) {
    .hero-value {
      font-size: 27px;
    }
  }
</style>
