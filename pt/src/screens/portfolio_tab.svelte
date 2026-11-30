<script lang="ts">
  import { app } from '../state/app_state.svelte';
  import { ui } from '../state/global.svelte';
  import { t, unit } from '../util/l10n';
  import { fmtPct } from '../util/fmt';
  import { computeTotals } from '../util/math';
  import Icon from '../widgets/Icon.svelte';
  import Money from '../widgets/Money.svelte';
  import Modal from '../widgets/Modal.svelte';
  import EmptyState from '../widgets/EmptyState.svelte';
  import type { Portfolio } from '../models';

  const lang = $derived(app.state.settings.lang);
  /** Hero, toplama dahil edilen tüm portföyleri kapsar (Flutter ile aynı). */
  const totals = $derived(
    computeTotals(
      app.portfolioViews
        .filter((entry) => entry.portfolio.includeInTotal !== false)
        .flatMap((entry) => entry.views),
    ),
  );

  let createOpen = $state(false);
  let newName = $state('');
  let createError = $state('');

  let actionTarget = $state<Portfolio | null>(null);

  function openCreate(): void {
    newName = '';
    createError = '';
    createOpen = true;
  }

  function submitCreate(): void {
    const value = newName.trim();
    if (!value) {
      createError = t(lang, 'portfolio.nameRequired');
      return;
    }
    const folded = value.toLocaleLowerCase('tr');
    if (app.state.portfolios.some((p) => p.name.toLocaleLowerCase('tr') === folded)) {
      createError = t(lang, 'portfolio.duplicate');
      return;
    }
    app.createPortfolio(value);
    createOpen = false;
    app.showToast(t(lang, 'portfolio.added'), 'ok');
  }

  function rename(portfolio: Portfolio): void {
    const next = window.prompt(t(lang, 'portfolio.renamePrompt'), portfolio.name);
    if (next && next.trim()) {
      app.renamePortfolio(portfolio.id, next);
      app.showToast(t(lang, 'portfolio.renamed'), 'ok');
    }
    actionTarget = null;
  }

  function toggleInclude(portfolio: Portfolio): void {
    app.setPortfolioIncluded(portfolio.id, portfolio.includeInTotal === false);
    actionTarget = null;
  }

  function remove(portfolio: Portfolio): void {
    if (window.confirm(t(lang, 'portfolio.deleteConfirm', { name: portfolio.name }))) {
      app.deletePortfolio(portfolio.id);
      app.showToast(t(lang, 'portfolio.deleted'), 'ok');
    }
    actionTarget = null;
  }
</script>

<div class="page-head">
  <div class="col">
    <h1 class="page-title">{t(lang, 'portfolio.title')}</h1>
    <p class="page-sub">
      {t(lang, 'portfolio.subtitle', { n: app.state.portfolios.length })}
    </p>
  </div>
  <div class="row" style="gap:6px">
    <button class="btn btn-sm" onclick={openCreate}>
      <Icon name="plus" size={15} />
      <span class="hide-sm">{t(lang, 'portfolio.create')}</span>
    </button>
  </div>
</div>

<section class="hero">
  <span class="hero-label">{t(lang, 'dash.totalValue')}</span>
  <div class="hero-value"><Money value={totals.value} /></div>
  <div class="row wrap" style="gap:8px;align-items:center">
    <span class="hero-badge" class:pos={totals.daily > 0} class:neg={totals.daily < 0}>
      {fmtPct(totals.dailyPct, lang)}
    </span>
    <span class="hero-meta">
      <Money value={totals.daily} sign /> {t(lang, 'dash.today')}
    </span>
  </div>
  <div class="hero-grid">
    <div class="hero-stat">
      <span>{t(lang, 'portfolio.totalCost')}</span>
      <strong><Money value={totals.cost} /></strong>
    </div>
    <div class="hero-stat">
      <span>{t(lang, 'dash.totalPl')}</span>
      <strong class:pos={totals.pl > 0} class:neg={totals.pl < 0}>
        <Money value={totals.pl} sign />
      </strong>
    </div>
  </div>
</section>

<section class="card">
  <div class="card-head">
    <h2 class="card-title">{t(lang, 'portfolio.myPortfolios')}</h2>
    <span class="card-sub">
      {app.state.portfolios.length} {unit(lang, 'unit.portfolio', app.state.portfolios.length)}
    </span>
  </div>

  {#if app.state.portfolios.length === 0}
    <EmptyState icon="assets" title={t(lang, 'portfolio.empty')} text={t(lang, 'portfolio.emptyText')}>
      <button class="btn btn-primary" onclick={openCreate}>
        <Icon name="plus" size={15} />
        {t(lang, 'portfolio.create')}
      </button>
    </EmptyState>
  {:else}
    <div class="portfolio-list">
      {#each app.portfolioViews as item (item.portfolio.id)}
        <div class="portfolio-card">
          <a class="portfolio-main" href={`#/portfolio/${encodeURIComponent(item.portfolio.id)}`}>
            <span class="portfolio-icon"><Icon name="assets" size={19} /></span>
            <span class="col grow" style="gap:2px;min-width:0">
              <span class="row" style="gap:6px;min-width:0">
                <span class="strong truncate">{item.portfolio.name}</span>
                {#if item.portfolio.includeInTotal === false}
                  <span class="badge">{t(lang, 'portfolio.excluded')}</span>
                {/if}
              </span>
              <span class="tiny dim">
                {item.views.length} {t(lang, 'assets.holdingsCount')}
                {#if item.portfolio.holdings.length > 0}
                  · {fmtPct(item.totals.plPct, lang)}
                {/if}
              </span>
            </span>
            <span class="col" style="align-items:flex-end;gap:2px">
              <span class="strong num"><Money value={item.totals.value} /></span>
              <span class="tiny num" class:pos={item.totals.daily > 0} class:neg={item.totals.daily < 0}>
                <Money value={item.totals.daily} sign /> {t(lang, 'dash.today')}
              </span>
            </span>
          </a>
          <div class="row portfolio-actions">
            <button
              class="btn btn-ghost btn-icon btn-sm"
              onclick={() => ui.openAddAsset()}
              aria-label={t(lang, 'assets.add')}
              title={t(lang, 'assets.add')}
            >
              <Icon name="plus" size={15} />
            </button>
            <button
              class="btn btn-ghost btn-icon btn-sm"
              onclick={() => (actionTarget = item.portfolio)}
              aria-label={t(lang, 'portfolio.actions')}
              title={t(lang, 'portfolio.actions')}
            >
              <Icon name="settings" size={15} />
            </button>
          </div>
        </div>
      {/each}
    </div>

    <div class="row" style="justify-content:center;padding-top:14px">
      <button class="btn" onclick={openCreate}>
        <Icon name="plus" size={15} />
        {t(lang, 'portfolio.create')}
      </button>
    </div>
  {/if}
</section>

<Modal open={createOpen} title={t(lang, 'portfolio.add')} onclose={() => (createOpen = false)}>
  <div class="col" style="gap:10px">
    <label class="label" for="new-portfolio">{t(lang, 'portfolio.name')}</label>
    <input
      id="new-portfolio"
      class="input"
      bind:value={newName}
      placeholder={t(lang, 'portfolio.newPlaceholder')}
      onkeydown={(event) => {
        if (event.key === 'Enter') submitCreate();
      }}
    />
    {#if createError}<span class="small neg">{createError}</span>{/if}
    <div class="row" style="justify-content:flex-end;gap:8px">
      <button class="btn" onclick={() => (createOpen = false)}>{t(lang, 'common.cancel')}</button>
      <button class="btn btn-primary" onclick={submitCreate}>{t(lang, 'common.save')}</button>
    </div>
  </div>
</Modal>

<Modal
  open={actionTarget != null}
  title={actionTarget?.name ?? ''}
  subtitle={t(lang, 'portfolio.actions')}
  onclose={() => (actionTarget = null)}
>
  {#if actionTarget}
    <div class="col" style="gap:8px">
      <button class="btn" onclick={() => rename(actionTarget!)}>
        <Icon name="edit" size={15} />
        {t(lang, 'portfolio.rename')}
      </button>
      <button class="btn" onclick={() => toggleInclude(actionTarget!)}>
        <Icon name="check" size={15} />
        {actionTarget.includeInTotal === false
          ? t(lang, 'portfolio.includeOn')
          : t(lang, 'portfolio.includeOff')}
      </button>
      <button class="btn btn-danger" onclick={() => remove(actionTarget!)}>
        <Icon name="trash" size={15} />
        {t(lang, 'portfolio.delete')}
      </button>
    </div>
  {/if}
</Modal>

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
  .hero-badge {
    font-size: 12px;
    font-weight: 700;
    padding: 3px 9px;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.16);
    color: #fff;
  }
  .hero-badge.pos {
    color: #d9fbe5;
  }
  .hero-badge.neg {
    color: #ffe0dc;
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

  .portfolio-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .portfolio-card {
    display: flex;
    align-items: center;
    gap: 4px;
    border: 1px solid var(--divider);
    border-radius: 14px;
    padding: 10px 8px 10px 12px;
    background: var(--surface);
    transition: border-color 120ms ease, box-shadow 120ms ease;
  }
  .portfolio-card:hover {
    border-color: color-mix(in srgb, var(--accent) 40%, var(--divider));
    box-shadow: 0 10px 26px -20px color-mix(in srgb, var(--accent) 60%, transparent);
  }
  .portfolio-main {
    display: flex;
    align-items: center;
    gap: 12px;
    flex: 1;
    min-width: 0;
    color: inherit;
  }
  .portfolio-icon {
    width: 40px;
    height: 40px;
    flex: 0 0 auto;
    border-radius: 12px;
    display: grid;
    place-items: center;
    background: var(--accent-soft);
    color: var(--accent-strong);
  }
  .portfolio-actions {
    gap: 2px;
    flex: 0 0 auto;
  }
  @media (max-width: 720px) {
    .hero-value {
      font-size: 27px;
    }
    .portfolio-actions {
      flex-direction: column;
    }
  }
</style>

