<script lang="ts">
  import { app } from '../state/app_state.svelte';
  import { t, unit } from '../util/l10n';
  import { backupPayload, tradesToCsv } from '../data/backup';
  import { parseBackup, type ImportResult } from '../data/portfolio_import';
  import {
    SOURCES,
    actionsUrl,
    clearToken,
    dispatchWorkflow,
    loadToken,
    repoUrl,
    saveToken,
    type WorkflowSource,
  } from '../data/data_sync';
  import type { Accent, Currency, Lang, Portfolio, ThemeMode } from '../models';
  import Icon from '../widgets/Icon.svelte';
  import Modal from '../widgets/Modal.svelte';

  const lang = $derived(app.state.settings.lang);
  const settings = $derived(app.state.settings);

  const themes: { key: ThemeMode; icon: string; label: string }[] = [
    { key: 'system', icon: 'monitor', label: 'settings.themeSystem' },
    { key: 'light', icon: 'sun', label: 'settings.themeLight' },
    { key: 'dark', icon: 'moon', label: 'settings.themeDark' },
  ];

  const accents: { key: Accent; color: string; label: string }[] = [
    { key: 'emerald', color: '#0f766e', label: 'settings.accentEmerald' },
    { key: 'navy', color: '#1d4ed8', label: 'settings.accentNavy' },
    { key: 'violet', color: '#6d28d9', label: 'settings.accentViolet' },
    { key: 'amber', color: '#b45309', label: 'settings.accentAmber' },
  ];

  const currencies: Currency[] = ['TL', 'USD', 'EUR'];
  const languages: { key: Lang; label: string }[] = [
    { key: 'tr', label: 'Türkçe' },
    { key: 'en', label: 'English' },
  ];

  const positionCount = $derived(
    app.state.portfolios.reduce((sum, portfolio) => sum + portfolio.holdings.length, 0),
  );

  let resetOpen = $state(false);
  let deleteTarget = $state<Portfolio | null>(null);
  let newPortfolioName = $state('');
  let fileInput: HTMLInputElement | undefined = $state();
  let busy = $state(false);

  let pendingImport = $state<ImportResult | null>(null);
  let token = $state(loadToken());
  let tokenDraft = $state(loadToken());
  let running = $state<string | null>(null);

  function download(name: string, content: string, type: string): void {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportJson(): void {
    const payload = backupPayload(app.exportState());
    const stamp = new Date().toISOString().slice(0, 10);
    download(`pt-yedek-${stamp}.json`, JSON.stringify(payload, null, 2), 'application/json');
    app.showToast(t(lang, 'settings.exported'));
  }

  function exportCsv(): void {
    const stamp = new Date().toISOString().slice(0, 10);
    const csv = '\ufeff' + tradesToCsv(app.state.closedTrades);
    download(`pt-islemler-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
    app.showToast(t(lang, 'settings.exported'));
  }

  async function importFile(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    busy = true;
    try {
      const text = await file.text();
      pendingImport = parseBackup(text, (category, code) => app.resolveAsset(category, code));
    } catch {
      app.showToast(t(lang, 'settings.importError'), 'err');
    } finally {
      busy = false;
      input.value = '';
    }
  }

  function confirmImport(): void {
    if (!pendingImport) return;
    const { state, summary } = pendingImport;
    // Flutter yedeğinde görünüm/para birimi yok; mevcut tercihler korunur.
    const next =
      summary.source === 'flutter'
        ? { ...state, settings: app.state.settings, selectedPortfolios: app.state.selectedPortfolios }
        : state;
    app.importState(next);
    pendingImport = null;
    app.showToast(
      t(lang, 'settings.importDone', {
        p: summary.portfolios,
        h: summary.holdings,
        s: summary.trades,
      }),
    );
  }

  async function refresh(): Promise<void> {
    busy = true;
    await app.refresh();
    busy = false;
  }

  function reset(): void {
    app.reset();
    resetOpen = false;
    app.showToast(t(lang, 'settings.resetDone'));
  }

  function createPortfolio(): void {
    const name = newPortfolioName.trim();
    if (!name) return;
    app.createPortfolio(name);
    newPortfolioName = '';
    app.showToast(t(lang, 'settings.portfolioAdded'));
  }

  function confirmDeletePortfolio(): void {
    if (!deleteTarget) return;
    app.deletePortfolio(deleteTarget.id);
    deleteTarget = null;
    app.showToast(t(lang, 'settings.portfolioDeleted'));
  }

  function storeToken(): void {
    const clean = tokenDraft.trim();
    if (!clean) return;
    saveToken(clean);
    token = clean;
    app.showToast(t(lang, 'settings.tokenSaved'));
  }

  function forgetToken(): void {
    clearToken();
    token = '';
    tokenDraft = '';
    app.showToast(t(lang, 'settings.tokenCleared'));
  }

  async function runSource(source: WorkflowSource): Promise<void> {
    if (!token) {
      window.open(actionsUrl(source), '_blank', 'noopener');
      app.showToast(t(lang, 'settings.sourceNeedToken'));
      return;
    }
    running = source.repo;
    try {
      await dispatchWorkflow(source, token);
      app.showToast(t(lang, 'settings.sourceDispatched', { name: source.label }));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      app.showToast(t(lang, 'settings.sourceFailed', { error: message }), 'err');
    } finally {
      running = null;
    }
  }
</script>

<div class="page-head">
  <div class="col">
    <h1 class="page-title">{t(lang, 'settings.title')}</h1>
    <p class="page-sub">{t(lang, 'settings.subtitle')}</p>
  </div>
</div>

<div class="grid grid-2">
  <section class="card">
    <div class="card-head">
      <h2 class="card-title">{t(lang, 'settings.appearance')}</h2>
    </div>

    <div class="col" style="gap:9px">
      <span class="label">{t(lang, 'settings.theme')}</span>
      <div class="option-grid">
        {#each themes as item (item.key)}
          <button
            class="option"
            class:active={settings.theme === item.key}
            onclick={() => app.updateSettings({ theme: item.key })}
            aria-pressed={settings.theme === item.key}
          >
            <Icon name={item.icon} size={18} />
            {t(lang, item.label)}
          </button>
        {/each}
      </div>
      <p class="tiny dim" style="margin:0">{t(lang, 'settings.themeNote')}</p>
    </div>

    <div class="divider" style="margin:16px 0"></div>

    <div class="settings-row">
      <div class="col">
        <span class="small strong">{t(lang, 'settings.accent')}</span>
        <span class="tiny dim">{t(lang, accents.find((a) => a.key === settings.accent)?.label ?? '')}</span>
      </div>
      <div class="swatches">
        {#each accents as item (item.key)}
          <button
            class="swatch"
            class:active={settings.accent === item.key}
            style={`background:${item.color}`}
            onclick={() => app.updateSettings({ accent: item.key })}
            aria-label={t(lang, item.label)}
            aria-pressed={settings.accent === item.key}
          ></button>
        {/each}
      </div>
    </div>

    <div class="settings-row">
      <div class="col">
        <span class="small strong">{t(lang, 'settings.privacy')}</span>
        <span class="tiny dim">{t(lang, 'settings.privacyHint')}</span>
      </div>
      <button
        class="switch"
        role="switch"
        aria-checked={settings.privacy}
        aria-label={t(lang, 'settings.privacy')}
        onclick={() => app.togglePrivacy()}
      ></button>
    </div>
  </section>

  <section class="card">
    <div class="card-head">
      <h2 class="card-title">{t(lang, 'settings.region')}</h2>
    </div>

    <div class="col" style="gap:8px">
      <span class="label">{t(lang, 'settings.currency')}</span>
      <div class="segmented" style="width:fit-content">
        {#each currencies as currency (currency)}
          <button
            class:active={settings.currency === currency}
            aria-pressed={settings.currency === currency}
            onclick={() => app.updateSettings({ currency })}
          >
            {currency === 'TL' ? '₺ TL' : currency === 'USD' ? '$ USD' : '€ EUR'}
          </button>
        {/each}
      </div>
    </div>

    <div class="col" style="gap:8px;margin-top:16px">
      <span class="label">{t(lang, 'settings.language')}</span>
      <div class="segmented" style="width:fit-content">
        {#each languages as item (item.key)}
          <button
            class:active={settings.lang === item.key}
            aria-pressed={settings.lang === item.key}
            onclick={() => app.updateSettings({ lang: item.key })}
          >
            {item.label}
          </button>
        {/each}
      </div>
    </div>

    <div class="divider" style="margin:16px 0"></div>

    <div class="settings-row">
      <div class="col">
        <span class="small strong">{t(lang, 'settings.lastUpdate')}</span>
        <span class="tiny dim">
          {app.marketUpdated || '—'}
          {#if app.marketSource !== 'live'}· {t(lang, 'common.cached')}{/if}
        </span>
      </div>
      <button class="btn btn-sm" onclick={refresh} disabled={busy || app.marketStatus === 'loading'}>
        <Icon name="refresh" size={14} />
        {t(lang, 'settings.refresh')}
      </button>
    </div>

    <div class="settings-row">
      <div class="col">
        <span class="small strong">{t(lang, 'common.total')}</span>
        <span class="tiny dim">
          {app.state.portfolios.length} {unit(lang, 'unit.portfolio', app.state.portfolios.length)} ·
          {positionCount} {unit(lang, 'unit.position', positionCount)} ·
          {app.state.closedTrades.length} {unit(lang, 'unit.trade', app.state.closedTrades.length)}
        </span>
      </div>
      <span class="chip">{app.state.snapshots.length} {t(lang, 'settings.history')}</span>
    </div>
  </section>
</div>

<section class="card">
  <div class="card-head">
    <h2 class="card-title">{t(lang, 'settings.portfolios')}</h2>
    <span class="card-sub">{t(lang, 'settings.portfolioHint')}</span>
  </div>

  <div class="col" style="gap:2px">
    {#each app.state.portfolios as portfolio (portfolio.id)}
      <div class="mover">
        <button
          type="button"
          class="row grow"
          style="gap:10px;text-align:left;min-width:0;background:none;border:0;padding:0;color:inherit"
          onclick={() => app.selectPortfolio(portfolio.id)}
        >
          <span
            class="symbol-badge soft"
            style={app.state.selectedPortfolios.includes(portfolio.id)
              ? 'background:var(--accent);color:var(--accent-contrast)'
              : ''}
          >
            {portfolio.name.slice(0, 2).toLocaleUpperCase('tr')}
          </span>
          <span class="col grow" style="gap:1px;min-width:0">
            <span class="strong truncate" style="font-size:12.5px">{portfolio.name}</span>
            <span class="tiny dim">
              {portfolio.holdings.length} {unit(lang, 'unit.position', portfolio.holdings.length)}
            </span>
          </span>
          {#if app.state.selectedPortfolios.includes(portfolio.id)}
            <span class="badge accent">{t(lang, 'common.selected')}</span>
          {/if}
        </button>
        <button
          type="button"
          class="switch"
          class:on={portfolio.includeInTotal !== false}
          role="switch"
          aria-checked={portfolio.includeInTotal !== false}
          aria-label={`${portfolio.name} — ${t(lang, 'settings.includeInTotal')}`}
          title={portfolio.includeInTotal !== false
            ? t(lang, 'settings.includeInTotalOn')
            : t(lang, 'settings.includeInTotalOff')}
          onclick={() => app.setPortfolioIncluded(portfolio.id, portfolio.includeInTotal === false)}
        >
          <span></span>
        </button>
        <button
          class="btn btn-ghost btn-icon btn-sm"
          onclick={() => (deleteTarget = portfolio)}
          aria-label={`${portfolio.name} — ${t(lang, 'common.delete')}`}
          title={t(lang, 'common.delete')}
        >
          <Icon name="trash" size={15} />
        </button>
      </div>
    {:else}
      <p class="small muted" style="margin:0">{t(lang, 'dash.noPortfolios')}</p>
    {/each}
  </div>

  <div class="row" style="gap:8px;margin-top:14px">
    <input
      class="input"
      bind:value={newPortfolioName}
      placeholder={t(lang, 'assets.portfolioName')}
      aria-label={t(lang, 'assets.portfolioName')}
      maxlength="40"
      onkeydown={(event) => {
        if (event.key === 'Enter') createPortfolio();
      }}
    />
    <button class="btn btn-primary" onclick={createPortfolio} disabled={!newPortfolioName.trim()}>
      <Icon name="plus" size={16} />
      {t(lang, 'common.add')}
    </button>
  </div>
</section>

<section class="card">
  <div class="card-head">
    <h2 class="card-title">{t(lang, 'settings.data')}</h2>
    <span class="card-sub">{t(lang, 'settings.dataHint')}</span>
  </div>

  <div class="grid grid-3">
    <button class="option" onclick={exportJson}>
      <Icon name="download" size={18} />
      {t(lang, 'settings.exportJson')}
    </button>
    <button class="option" onclick={() => fileInput?.click()} disabled={busy}>
      <Icon name="upload" size={18} />
      {t(lang, 'settings.importJson')}
    </button>
    <button class="option" onclick={exportCsv} disabled={app.state.closedTrades.length === 0}>
      <Icon name="file" size={18} />
      {t(lang, 'settings.exportCsv')}
    </button>
  </div>
  <input
    bind:this={fileInput}
    type="file"
    accept="application/json,.json"
    style="display:none"
    onchange={importFile}
  />

  <div class="divider" style="margin:16px 0"></div>

  <div class="settings-row">
    <div class="col">
      <span class="small strong">{t(lang, 'settings.reset')}</span>
      <span class="tiny dim">{t(lang, 'settings.resetConfirm')}</span>
    </div>
    <button class="btn btn-danger" onclick={() => (resetOpen = true)}>
      <Icon name="trash" size={15} />
      {t(lang, 'settings.reset')}
    </button>
  </div>
</section>

<section class="card">
  <div class="card-head">
    <h2 class="card-title">{t(lang, 'settings.sourceTitle')}</h2>
    <span class="card-sub">{t(lang, 'settings.sourceHint')}</span>
  </div>

  <div class="col" style="gap:2px">
    {#each SOURCES as source (source.repo)}
      <div class="mover source-row">
        <div class="col grow" style="gap:1px;min-width:0">
          <a
            class="strong truncate"
            style="font-size:12.5px"
            href={repoUrl(source)}
            target="_blank"
            rel="noreferrer noopener"
          >
            {source.label}
          </a>
          <span class="tiny dim truncate">{source.detail}</span>
        </div>
        <a
          class="btn btn-ghost btn-sm"
          href={actionsUrl(source)}
          target="_blank"
          rel="noreferrer noopener"
          title={t(lang, 'settings.sourceOpen')}
        >
          <Icon name="external" size={14} />
          {t(lang, 'settings.sourceOpen')}
        </a>
        <button
          class="btn btn-sm btn-primary"
          onclick={() => runSource(source)}
          disabled={running === source.repo}
        >
          <Icon name="refresh" size={14} />
          {running === source.repo ? t(lang, 'settings.sourceRunning') : t(lang, 'settings.sourceRun')}
        </button>
      </div>
    {/each}
  </div>

  <div class="divider" style="margin:16px 0"></div>

  <div class="col" style="gap:8px">
    <div class="row wrap" style="justify-content:space-between;gap:8px">
      <span class="label" style="margin:0">{t(lang, 'settings.token')}</span>
      {#if token}
        <span class="badge accent">{t(lang, 'settings.tokenActive')}</span>
      {/if}
    </div>
    <div class="row wrap" style="gap:8px">
      <input
        class="input grow"
        type="password"
        autocomplete="off"
        spellcheck="false"
        bind:value={tokenDraft}
        placeholder={t(lang, 'settings.tokenPlaceholder')}
        aria-label={t(lang, 'settings.token')}
      />
      <button class="btn" onclick={storeToken} disabled={!tokenDraft.trim() || tokenDraft.trim() === token}>
        {t(lang, 'common.save')}
      </button>
      {#if token}
        <button class="btn btn-danger" onclick={forgetToken}>{t(lang, 'settings.tokenClear')}</button>
      {/if}
    </div>
    <p class="tiny dim" style="margin:0">{t(lang, 'settings.tokenHint')}</p>
  </div>
</section>

<section class="card">
  <div class="card-head">
    <h2 class="card-title">{t(lang, 'settings.about')}</h2>
  </div>

  <div class="settings-row">
    <span class="small muted">{t(lang, 'settings.version')}</span>
    <span class="small strong">1.0.0 · web</span>
  </div>

  <div class="settings-row">
    <div class="col">
      <span class="small strong">{t(lang, 'settings.sources')}</span>
      <span class="tiny dim">Piyasa verileri · BIST temel veriler</span>
    </div>
    <div class="row wrap" style="gap:6px">
      <a class="btn btn-sm" href="https://github.com/fkcengizhan-crypto/piyasa_verileri" target="_blank" rel="noreferrer noopener">
        <Icon name="external" size={14} />
        piyasa_verileri
      </a>
      <a class="btn btn-sm" href="https://github.com/fkcengizhan-crypto/BistTemelVeriler" target="_blank" rel="noreferrer noopener">
        <Icon name="external" size={14} />
        BistTemelVeriler
      </a>
    </div>
  </div>

  <div class="settings-row">
    <p class="tiny dim" style="margin:0">{t(lang, 'settings.disclaimer')}</p>
  </div>

  {#if app.marketStatus === 'error'}
    <div class="banner" role="alert" style="margin-top:12px">
      <Icon name="alert" size={16} />
      <span>{t(lang, 'settings.refreshFailed')} ({app.marketError})</span>
    </div>
  {/if}
</section>

<Modal
  open={pendingImport != null}
  title={t(lang, 'settings.importPreviewTitle')}
  onclose={() => (pendingImport = null)}
>
  {#if pendingImport}
    {@const summary = pendingImport.summary}
    <div class="col" style="gap:10px">
      <div class="stat-grid">
        <div class="stat">
          <span class="stat-label">{t(lang, 'dash.portfolios')}</span>
          <span class="stat-value num">{summary.portfolios}</span>
        </div>
        <div class="stat">
          <span class="stat-label">{t(lang, 'assets.holdingsCount')}</span>
          <span class="stat-value num">{summary.holdings}</span>
        </div>
        <div class="stat">
          <span class="stat-label">{t(lang, 'trades.title')}</span>
          <span class="stat-value num">{summary.trades}</span>
        </div>
      </div>

      {#if summary.portfolios === 0 && summary.trades === 0}
        <div class="banner" role="alert">
          <Icon name="alert" size={16} />
          <span>{t(lang, 'settings.importEmpty')}</span>
        </div>
      {/if}

      {#if summary.skipped.length > 0}
        <div class="banner" role="alert">
          <Icon name="alert" size={16} />
          <span>
            {t(lang, 'settings.importSkipped', {
              codes: summary.skipped.slice(0, 6).join(', ') +
                (summary.skipped.length > 6 ? ` +${summary.skipped.length - 6}` : ''),
            })}
          </span>
        </div>
      {/if}

      <p class="small muted" style="margin:0">{t(lang, 'settings.importReplace')}</p>
    </div>
  {/if}
  {#snippet footer()}
    <button class="btn" onclick={() => (pendingImport = null)}>{t(lang, 'common.cancel')}</button>
    <button class="btn btn-primary" onclick={confirmImport} disabled={!pendingImport}>
      {t(lang, 'common.import')}
    </button>
  {/snippet}
</Modal>

<Modal open={resetOpen} title={t(lang, 'settings.resetTitle')} onclose={() => (resetOpen = false)}>
  <p class="small muted" style="margin:0">{t(lang, 'settings.resetConfirm')}</p>
  {#snippet footer()}
    <button class="btn" onclick={() => (resetOpen = false)}>{t(lang, 'common.cancel')}</button>
    <button class="btn btn-danger" onclick={reset}>{t(lang, 'settings.reset')}</button>
  {/snippet}
</Modal>

<Modal
  open={deleteTarget != null}
  title={t(lang, 'common.delete')}
  subtitle={deleteTarget?.name}
  onclose={() => (deleteTarget = null)}
>
  <p class="small muted" style="margin:0">{t(lang, 'settings.deletePortfolioConfirm')}</p>
  {#snippet footer()}
    <button class="btn" onclick={() => (deleteTarget = null)}>{t(lang, 'common.cancel')}</button>
    <button class="btn btn-danger" onclick={confirmDeletePortfolio}>{t(lang, 'common.delete')}</button>
  {/snippet}
</Modal>
