<script lang="ts">
  import { onMount } from 'svelte';
  import { app } from './state/app_state.svelte';
  import { parseHash, type NavRoute } from './util/router';
  import { ui } from './state/global.svelte';
  import { t } from './util/l10n';
  import type { Route } from './models';
  import Icon from './widgets/Icon.svelte';
  import Toast from './widgets/Toast.svelte';
  import AssetsTab from './screens/assets_tab.svelte';
  import ProfitLossTab from './screens/profit_loss_tab.svelte';
  import PortfolioTab from './screens/portfolio_tab.svelte';
  import PortfolioDetail from './screens/portfolio_detail.svelte';
  import ClosedTradesTab from './screens/closed_trades_tab.svelte';
  import AssetDetail from './screens/asset_detail.svelte';
  import TopPerformers from './screens/top_performers.svelte';
  import SettingsScreen from './screens/settings_tab.svelte';

  let route = $state<Route>(parseHash(typeof location === 'undefined' ? '' : location.hash));

  const lang = $derived(app.state.settings.lang);
  const settings = $derived(app.state.settings);

  /** Flutter sürümüyle aynı sıra: Varlıklar, Kâr/Zarar, Portföy, Kapananlar, Ayarlar. */
  const nav: { key: NavRoute; icon: string; label: string }[] = [
    { key: 'assets', icon: 'assets', label: 'nav.assets' },
    { key: 'profit', icon: 'chart', label: 'nav.profit' },
    { key: 'portfolio', icon: 'dashboard', label: 'nav.portfolio' },
    { key: 'closed', icon: 'trades', label: 'nav.closed' },
    { key: 'settings', icon: 'settings', label: 'nav.settings' },
  ];

  const active = $derived.by((): NavRoute => {
    if (route.name === 'asset' || route.name === 'top') return 'assets';
    if (route.name === 'portfolioDetail') return 'portfolio';
    return route.name;
  });

  const showFab = $derived(
    route.name === 'assets' || route.name === 'portfolio' || route.name === 'portfolioDetail',
  );

  const pageLabel = $derived(
    route.name === 'top'
      ? 'top.title'
      : (nav.find((item) => item.key === active)?.label ?? 'nav.portfolio'),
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

  function openAdd(): void {
    if (route.name !== 'assets' && route.name !== 'portfolioDetail') {
      location.hash = '#/assets';
    }
    ui.openAddAsset();
  }

  onMount(() => {
    if (!location.hash) history.replaceState(null, '', '#/portfolio');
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
          href={`#/${item.key}`}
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
        <span class="topbar-label">{t(lang, pageLabel)}</span>
        {#if app.state.portfolios.length === 0 && route.name !== 'settings'}
          <span class="chip hide-sm">{t(lang, 'dash.noPortfolios')}</span>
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
      {#if route.name === 'portfolio'}
        <PortfolioTab />
      {:else if route.name === 'portfolioDetail'}
        <PortfolioDetail id={route.id} />
      {:else if route.name === 'assets'}
        <AssetsTab />
      {:else if route.name === 'profit'}
        <ProfitLossTab />
      {:else if route.name === 'closed'}
        <ClosedTradesTab />
      {:else if route.name === 'asset'}
        <AssetDetail id={route.id} />
      {:else if route.name === 'top'}
        <TopPerformers />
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

{#if showFab}
  <button class="fab" onclick={openAdd} aria-label={t(lang, 'assets.add')}>
    <Icon name="plus" size={24} />
  </button>
{/if}

<Toast />

