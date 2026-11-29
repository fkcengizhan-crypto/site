<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from './lib/store.svelte';
  import { parseHash, type NavRoute } from './lib/router';
  import { ui } from './lib/ui.svelte';
  import { t } from './lib/i18n';
  import type { Route } from './lib/types';
  import Icon from './components/Icon.svelte';
  import Toast from './components/Toast.svelte';
  import Dashboard from './screens/Dashboard.svelte';
  import Assets from './screens/Assets.svelte';
  import Trades from './screens/Trades.svelte';
  import AssetDetail from './screens/AssetDetail.svelte';
  import SettingsScreen from './screens/Settings.svelte';

  let route = $state<Route>(parseHash(typeof location === 'undefined' ? '' : location.hash));

  const lang = $derived(app.state.settings.lang);
  const settings = $derived(app.state.settings);
  const nav: { key: NavRoute; icon: string; label: string }[] = [
    { key: 'dashboard', icon: 'dashboard', label: 'nav.dashboard' },
    { key: 'assets', icon: 'assets', label: 'nav.assets' },
    { key: 'trades', icon: 'trades', label: 'nav.trades' },
    { key: 'settings', icon: 'settings', label: 'nav.settings' },
  ];

  const active = $derived(
    route.name === 'asset' ? 'assets' : (route.name as NavRoute),
  );

  const sourceLabel = $derived.by(() => {
    switch (app.marketSource) {
      case 'live':
        return t(lang, 'common.live');
      case 'cache':
        return t(lang, 'common.cached');
      default:
        return t(lang, 'common.offline');
    }
  });

  const dotClass = $derived(
    app.marketStatus === 'error'
      ? 'error'
      : app.marketSource === 'live'
        ? 'live'
        : app.marketSource === 'cache'
          ? 'cached'
          : '',
  );

  let systemDark = $state(false);

  const isDark = $derived(
    settings.theme === 'dark' || (settings.theme === 'system' && systemDark),
  );

  function toggleTheme(): void {
    app.updateSettings({ theme: isDark ? 'light' : 'dark' });
  }

  function onPortfolioChange(event: Event): void {
    const value = (event.currentTarget as HTMLSelectElement).value;
    app.selectPortfolio(value);
  }

  function openAdd(): void {
    if (route.name !== 'assets') location.hash = '#/assets';
    ui.openAddAsset();
  }

  onMount(() => {
    if (!location.hash) history.replaceState(null, '', '#/dashboard');
    const onHash = (): void => {
      route = parseHash(location.hash);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('hashchange', onHash);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    systemDark = mq.matches;
    const onScheme = (): void => {
      systemDark = mq.matches;
      if (app.state.settings.theme === 'system') app.applySettings();
    };
    mq.addEventListener('change', onScheme);
    void app.init();
    return () => {
      window.removeEventListener('hashchange', onHash);
      mq.removeEventListener('change', onScheme);
    };
  });
</script>

<div class="shell">
  <aside class="sidebar">
    <div class="brand">
      <div class="brand-mark">PT</div>
      <div class="col" style="gap:1px">
        <span class="brand-name">PT</span>
        <span class="brand-sub">Portföy Takip</span>
      </div>
    </div>

    <nav class="nav" aria-label="Ana menü">
      <span class="nav-label">{t(lang, 'common.portfolio')}</span>
      {#each nav as item (item.key)}
        <a
          class="nav-item"
          class:active={active === item.key}
          href={item.key === 'dashboard' ? '#/dashboard' : `#/${item.key}`}
          aria-current={active === item.key ? 'page' : undefined}
        >
          <Icon name={item.icon} size={19} />
          <span>{t(lang, item.label)}</span>
          {#if item.key === 'assets' && app.totals.count > 0}
            <span class="nav-badge">{app.totals.count}</span>
          {/if}
        </a>
      {/each}
    </nav>

    <div class="sidebar-foot">
      <div class="market-pill">
        <span class="dot {dotClass}"></span>
        <span class="col grow" style="gap:0">
          <span style="font-weight:600;color:var(--text)">
            {app.marketStatus === 'loading' ? t(lang, 'common.loading') : sourceLabel}
          </span>
          <span class="tiny truncate">{app.marketUpdated || '—'}</span>
        </span>
        <button
          class="btn btn-ghost btn-icon btn-sm"
          onclick={() => app.refresh()}
          aria-label={t(lang, 'common.refresh')}
          disabled={app.marketStatus === 'loading'}
        >
          <Icon name="refresh" size={15} />
        </button>
      </div>
      <p class="tiny dim" style="margin:0;padding:0 4px">
        {t(lang, 'sidebar.note')}
      </p>
    </div>
  </aside>

  <div class="main">
    <header class="topbar">
      <div class="row mobile-only" style="gap:9px">
        <div class="brand-mark" style="width:32px;height:32px;border-radius:9px;font-size:12px">PT</div>
      </div>

      <div class="row" style="gap:9px;min-width:0">
        <span class="topbar-label hide-mobile">{t(lang, 'common.portfolio')}</span>
        {#if app.state.portfolios.length > 0}
          <select
            class="select topbar-select"
            value={app.state.selectedPortfolio}
            onchange={onPortfolioChange}
            aria-label={t(lang, 'common.portfolio')}
          >
            <option value="_all">{t(lang, 'assets.totalPortfolio')}</option>
            {#each app.state.portfolios as portfolio (portfolio.id)}
              <option value={portfolio.id}>{portfolio.name}</option>
            {/each}
          </select>
        {:else}
          <span class="chip">{t(lang, 'dash.noPortfolios')}</span>
        {/if}
      </div>

      <div class="topbar-actions">
        <button
          class="btn btn-ghost btn-icon"
          onclick={() => app.togglePrivacy()}
          aria-label={t(lang, 'settings.privacy')}
          aria-pressed={settings.privacy}
          title={t(lang, 'settings.privacy')}
        >
          <Icon name={settings.privacy ? 'eyeOff' : 'eye'} size={18} />
        </button>
        <button
          class="btn btn-ghost btn-icon hide-sm"
          onclick={toggleTheme}
          aria-label={t(lang, 'settings.theme')}
          title={t(lang, 'settings.theme')}
        >
          <Icon name={isDark ? 'sun' : 'moon'} size={18} />
        </button>
        <button
          class="btn btn-ghost btn-icon hide-sm"
          onclick={() => app.refresh()}
          disabled={app.marketStatus === 'loading'}
          aria-label={t(lang, 'common.refresh')}
          title={t(lang, 'common.refresh')}
        >
          <Icon name="refresh" size={18} />
        </button>
        <button class="btn btn-primary hide-mobile" onclick={openAdd}>
          <Icon name="plus" size={16} />
          {t(lang, 'assets.add')}
        </button>
      </div>
    </header>

    <main class="page" id="main">
      {#if route.name === 'dashboard'}
        <Dashboard />
      {:else if route.name === 'assets'}
        <Assets />
      {:else if route.name === 'trades'}
        <Trades />
      {:else if route.name === 'asset'}
        <AssetDetail id={route.id} />
      {:else if route.name === 'settings'}
        <SettingsScreen />
      {/if}
    </main>
  </div>
</div>

<div class="tabbar">
  <nav aria-label="Alt menü">
    {#each nav as item (item.key)}
      <a
        class="tab"
        class:active={active === item.key}
        href={`#/${item.key}`}
        aria-current={active === item.key ? 'page' : undefined}
      >
        <Icon name={item.icon} size={21} />
        <span>{t(lang, item.label)}</span>
      </a>
    {/each}
  </nav>
</div>

<button class="fab" onclick={openAdd} aria-label={t(lang, 'assets.add')}>
  <Icon name="plus" size={24} />
</button>

<Toast />
