<script lang="ts">
  import { app } from '../lib/store.svelte';
  import { ui } from '../lib/ui.svelte';
  import { t } from '../lib/i18n';
  import { badgeText, fmtMoney, fmtPct, fmtPctPlain, fmtQty, parseLocaleNumber } from '../lib/format';
  import { CATEGORY_COLOR, pnlClass, type AssetView } from '../lib/math';
  import type { Category, Holding } from '../lib/types';
  import Icon from '../components/Icon.svelte';
  import Money from '../components/Money.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import Modal from '../components/Modal.svelte';
  import AddAssetModal from '../components/AddAssetModal.svelte';
  import ClosePositionModal from '../components/ClosePositionModal.svelte';

  const lang = $derived(app.state.settings.lang);
  const views = $derived(app.views);
  const totals = $derived(app.totals);

  let query = $state('');
  let category = $state<Category | 'all'>('all');
  let sortKey = $state<'symbol' | 'qty' | 'cost' | 'price' | 'value' | 'pl'>('value');
  let sortDir = $state<'asc' | 'desc'>('desc');

  let addOpen = $state(false);
  let editTarget = $state<AssetView | null>(null);
  let closeTarget = $state<AssetView | null>(null);
  let deleteTarget = $state<AssetView | null>(null);

  let editQty = $state('');
  let editCost = $state('');
  let editDate = $state('');
  let editNote = $state('');
  let editError = $state('');

  const categories = $derived.by(() => {
    const set = new Set<Category>();
    for (const view of views) set.add(view.asset.category);
    return [...set];
  });

  const filtered = $derived.by(() => {
    const q = query.trim().toLocaleLowerCase('tr');
    const list = views.filter((view) => {
      if (category !== 'all' && view.asset.category !== category) return false;
      if (!q) return true;
      return (
        view.asset.symbol.toLocaleLowerCase('tr').includes(q) ||
        view.asset.name.toLocaleLowerCase('tr').includes(q)
      );
    });
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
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

  function toggleSort(key: typeof sortKey): void {
    if (sortKey === key) {
      sortDir = sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      sortKey = key;
      sortDir = key === 'symbol' ? 'asc' : 'desc';
    }
  }

  function arrow(key: typeof sortKey): string {
    if (sortKey !== key) return '';
    return sortDir === 'asc' ? '▲' : '▼';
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

  function openAdd(): void {
    if (app.state.portfolios.length === 0) app.createPortfolio('Ana Portföy');
    addOpen = true;
  }
</script>

<div class="page-head">
  <div class="col">
    <h1 class="page-title">{t(lang, 'assets.title')}</h1>
    <p class="page-sub">{t(lang, 'assets.subtitle')}</p>
  </div>
</div>

{#if views.length > 0}
  <div class="grid grid-kpi">
    <div class="kpi">
      <span class="kpi-label"><Icon name="wallet" size={14} />{t(lang, 'dash.totalValue')}</span>
      <span class="kpi-value"><Money value={totals.value} /></span>
      <span class="kpi-meta"><span class="delta {pnlClass(totals.dailyPct)}">{fmtPct(totals.dailyPct, lang)}</span><span>{t(lang, 'dash.today')}</span></span>
    </div>
    <div class="kpi">
      <span class="kpi-label"><Icon name="tag" size={14} />{t(lang, 'dash.totalPl')}</span>
      <span class="kpi-value" class:pos={totals.pl > 0} class:neg={totals.pl < 0}>
        <Money value={totals.pl} sign />
      </span>
      <span class="kpi-meta"><span class="delta {pnlClass(totals.plPct)}">{fmtPct(totals.plPct, lang)}</span></span>
    </div>
    <div class="kpi">
      <span class="kpi-label"><Icon name="tag" size={14} />{t(lang, 'assets.totalCost')}</span>
      <span class="kpi-value"><Money value={totals.cost} /></span>
      <span class="kpi-meta"><span class="small dim">{t(lang, 'assets.costNote')}</span></span>
    </div>
    <div class="kpi">
      <span class="kpi-label"><Icon name="layers" size={14} />{t(lang, 'dash.assets')}</span>
      <span class="kpi-value num">{totals.count}</span>
      <span class="kpi-meta"><span class="small dim">{t(lang, 'assets.holdingsCount')}</span></span>
    </div>
  </div>
{/if}

<div class="card flush">
  <div class="row wrap filter-bar">
    <div class="search grow" style="max-width:320px;min-width:180px">
      <Icon name="search" size={16} />
      <input
        class="input"
        type="search"
        bind:value={query}
        placeholder={t(lang, 'assets.searchPlaceholder')}
        aria-label={t(lang, 'common.search')}
      />
    </div>
    <div class="row wrap" style="gap:6px">
      <button class="chip" class:active={category === 'all'} onclick={() => (category = 'all')}>
        {t(lang, 'common.all')}
      </button>
      {#each categories as cat (cat)}
        <button class="chip" class:active={category === cat} onclick={() => (category = cat)}>
          <span class="legend-swatch" style="background:{CATEGORY_COLOR[cat]}"></span>
          {t(lang, `cat.${cat}`)}
        </button>
      {/each}
    </div>
    <span class="small dim filter-count">{filtered.length} {t(lang, 'assets.holdingsCount')}</span>
  </div>

  {#if filtered.length === 0}
    <EmptyState
      icon="assets"
      title={views.length === 0 ? t(lang, 'dash.noHoldings') : t(lang, 'assets.empty')}
      text={views.length === 0 ? t(lang, 'assets.emptyText') : t(lang, 'assets.noMatch')}
    >
      <button class="btn btn-primary" onclick={openAdd}>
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
        <tbody>
          {#each filtered as view (view.holding.id)}
            <tr>
              <td>
                <a class="cell-symbol" href={`#/asset/${encodeURIComponent(view.asset.id)}`}>
                  <span class="symbol-badge" style={`background:linear-gradient(140deg, ${CATEGORY_COLOR[view.asset.category]}, color-mix(in srgb, ${CATEGORY_COLOR[view.asset.category]} 55%, #000))`}>
                    {badgeText(view.asset.symbol)}
                  </span>
                  <div class="col" style="gap:1px;min-width:0">
                    <span class="strong truncate">{view.asset.symbol}</span>
                    <span class="tiny dim truncate" style="max-width:230px">{view.asset.name}</span>
                  </div>
                </a>
              </td>
              <td class="align-right num">{fmtQty(view.qty, lang)}</td>
              <td class="align-right num">{fmtMoney(view.holding.cost, 'TL', lang, view.holding.cost < 1 ? 4 : 2)}</td>
              <td class="align-right num">
                {fmtMoney(view.asset.price, 'TL', lang, view.asset.price < 1 ? 4 : 2)}
                {#if view.asset.change != null}
                  <div class="tiny num" class:pos={view.asset.change > 0} class:neg={view.asset.change < 0}>
                    {fmtPct(view.asset.change, lang)}
                  </div>
                {/if}
              </td>
              <td class="align-right">
                <div class="num strong"><Money value={view.value} /></div>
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
                  <button class="btn btn-ghost btn-icon btn-sm" onclick={() => openEdit(view)} aria-label={t(lang, 'common.edit')} title={t(lang, 'common.edit')}>
                    <Icon name="edit" size={15} />
                  </button>
                  <button class="btn btn-ghost btn-icon btn-sm" onclick={() => (closeTarget = view)} aria-label={t(lang, 'assets.closeTitle')} title={t(lang, 'assets.closeTitle')}>
                    <Icon name="check" size={15} />
                  </button>
                  <button class="btn btn-ghost btn-icon btn-sm" onclick={() => (deleteTarget = view)} aria-label={t(lang, 'common.delete')} title={t(lang, 'common.delete')}>
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              </td>
            </tr>
          {/each}
        </tbody>
        <tfoot>
          <tr>
            <td>{t(lang, 'common.total')}</td>
            <td></td>
            <td></td>
            <td></td>
            <td class="align-right num"><Money value={totals.value} /></td>
            <td class="align-right num" class:pos={totals.pl > 0} class:neg={totals.pl < 0}>
              <Money value={totals.pl} sign />
            </td>
            <td></td>
          </tr>
        </tfoot>
      </table>
    </div>

    <div class="asset-cards mobile-only">
      {#each filtered as view (view.holding.id)}
        <div class="asset-card">
          <div class="asset-card-top">
            <span class="symbol-badge" style={`background:linear-gradient(140deg, ${CATEGORY_COLOR[view.asset.category]}, color-mix(in srgb, ${CATEGORY_COLOR[view.asset.category]} 55%, #000))`}>
              {badgeText(view.asset.symbol)}
            </span>
            <div class="col grow" style="gap:1px;min-width:0">
              <span class="strong truncate">{view.asset.symbol}</span>
              <span class="tiny dim truncate">{view.asset.name}</span>
            </div>
            <div class="col" style="align-items:flex-end;gap:1px">
              <span class="strong num"><Money value={view.value} /></span>
              <span class="tiny num" class:pos={view.pl > 0} class:neg={view.pl < 0}>{fmtPct(view.plPct, lang)}</span>
            </div>
          </div>
          <div class="asset-card-metrics">
            <div><span>{t(lang, 'assets.qty')}</span><span>{fmtQty(view.qty, lang)}</span></div>
            <div><span>{t(lang, 'assets.avgCost')}</span><span>{fmtMoney(view.holding.cost, 'TL', lang)}</span></div>
            <div><span>{t(lang, 'assets.pl')}</span><span class:pos={view.pl > 0} class:neg={view.pl < 0}><Money value={view.pl} sign /></span></div>
          </div>
          <div class="row" style="justify-content:flex-end;gap:6px">
            <button class="btn btn-sm" onclick={() => openEdit(view)}>{t(lang, 'common.edit')}</button>
            <button class="btn btn-sm" onclick={() => (closeTarget = view)}>{t(lang, 'assets.closeTitle')}</button>
            <button class="btn btn-sm btn-danger" onclick={() => (deleteTarget = view)}>{t(lang, 'common.delete')}</button>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

<AddAssetModal open={addOpen} onclose={() => (addOpen = false)} />

<Modal open={editTarget != null} title={t(lang, 'assets.editTitle')} subtitle={editTarget?.asset.symbol} onclose={() => (editTarget = null)}>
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
