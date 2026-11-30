<script lang="ts">
  import { app } from '../state/app_state.svelte';
  import { t } from '../util/l10n';
  import { fmtMoney, badgeText, parseLocaleNumber, todayIso } from '../util/fmt';
  import type { Asset } from '../models';
  import Modal from './Modal.svelte';
  import AssetPicker from './AssetPicker.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    open: boolean;
    onclose: () => void;
    presetAssetId?: string;
    presetPortfolioId?: string;
  }

  let { open, onclose, presetAssetId, presetPortfolioId }: Props = $props();

  const lang = $derived(app.state.settings.lang);

  let selected = $state<Asset | null>(null);
  let portfolioId = $state('');
  let qty = $state('1');
  let cost = $state('');
  let date = $state(todayIso());
  let newPortfolio = $state('');
  let error = $state('');

  const portfolios = $derived(app.state.portfolios);
  const asset = $derived(selected);

  const preview = $derived.by(() => {
    const q = parseLocaleNumber(qty) ?? 0;
    const c = parseLocaleNumber(cost) ?? 0;
    return { value: q * c, qty: q, cost: c };
  });

  $effect(() => {
    if (!open) return;
    error = '';
    qty = '1';
    date = todayIso();
    newPortfolio = '';
    const selection = app.state.selectedPortfolios;
    const list = app.state.portfolios;
    portfolioId =
      presetPortfolioId && list.some((item) => item.id === presetPortfolioId)
        ? presetPortfolioId
        : selection.length === 1
          ? selection[0]
          : list.length === 1
            ? list[0].id
            : '';
    const preset = presetAssetId ? app.assetById(presetAssetId) : undefined;
    selected = preset ?? null;
    cost = preset ? String(preset.price) : '';
  });

  function pick(assetItem: Asset): void {
    selected = assetItem;
    cost = String(assetItem.price);
    error = '';
  }

  function createPortfolio(): void {
    const name = newPortfolio.trim();
    if (!name) return;
    const portfolio = app.createPortfolio(name);
    portfolioId = portfolio.id;
    newPortfolio = '';
    app.showToast(t(lang, 'assets.portfolioCreated'));
  }

  function save(): void {
    const q = parseLocaleNumber(qty);
    const c = parseLocaleNumber(cost);
    if (!asset) {
      error = t(lang, 'assets.selectAsset');
      return;
    }
    if (!portfolioId) {
      error = t(lang, 'assets.noPortfolioText');
      return;
    }
    if (q == null || q <= 0) {
      error = 'Adet 0’dan büyük olmalı.';
      return;
    }
    if (c == null || c < 0) {
      error = 'Maliyet negatif olamaz.';
      return;
    }
    const ok = app.addHolding(portfolioId, {
      assetId: asset.id,
      qty: q,
      cost: c,
      date,
    });
    if (!ok) {
      error = t(lang, 'toast.error');
      return;
    }
    app.showToast(t(lang, 'assets.added'));
    onclose();
  }
</script>

<Modal
  {open}
  title={t(lang, 'assets.addTitle')}
  subtitle={asset ? `${asset.symbol} · ${asset.name}` : t(lang, 'assets.selectAsset')}
  onclose={onclose}
>
  {#if !asset}
    <AssetPicker onpick={pick} />
  {:else}
    <div class="row-between" style="padding:10px 12px;border:1px solid var(--border);border-radius:12px;background:var(--surface-2)">
      <div class="row" style="gap:10px;min-width:0">
        <span class="symbol-badge soft">{badgeText(asset.symbol)}</span>
        <div class="col" style="gap:1px;min-width:0">
          <span class="strong truncate" style="font-size:13px">{asset.symbol}</span>
          <span class="tiny dim truncate">{asset.name}</span>
        </div>
      </div>
      <button class="btn btn-ghost btn-sm" onclick={() => (selected = null)}>
        {t(lang, 'common.edit')}
      </button>
    </div>

    <div class="row-between" style="font-size:12.5px">
      <span class="muted">{t(lang, 'assets.price')}</span>
      <span class="num strong">{fmtMoney(asset.price, 'TL', lang, asset.price < 1 ? 4 : 2)}</span>
    </div>

    {#if portfolios.length === 0}
      <div class="col" style="gap:8px">
        <span class="label">{t(lang, 'assets.newPortfolio')}</span>
        <div class="row">
          <input class="input" bind:value={newPortfolio} placeholder={t(lang, 'assets.portfolioName')} />
          <button class="btn" onclick={createPortfolio} disabled={!newPortfolio.trim()}>
            {t(lang, 'assets.createPortfolio')}
          </button>
        </div>
        <p class="tiny dim" style="margin:0">{t(lang, 'assets.noPortfolioText')}</p>
      </div>
    {:else}
      <label class="field">
        <span class="label">{t(lang, 'common.portfolio')}</span>
        <select class="select" bind:value={portfolioId}>
          {#each portfolios as portfolio (portfolio.id)}
            <option value={portfolio.id}>{portfolio.name}</option>
          {/each}
        </select>
      </label>
    {/if}

    <div class="form-grid">
      <label class="field">
        <span class="label">{t(lang, 'assets.qtyLabel')}</span>
        <input class="input" inputmode="decimal" bind:value={qty} />
      </label>
      <label class="field">
        <span class="label">{t(lang, 'assets.costLabel')}</span>
        <input class="input" inputmode="decimal" bind:value={cost} placeholder="0,00" />
      </label>
      <label class="field">
        <span class="label">{t(lang, 'assets.dateLabel')}</span>
        <input class="input" type="date" bind:value={date} />
      </label>
    </div>

    <div class="preview-box">
      <div class="preview-row">
        <span class="muted">{t(lang, 'assets.preview')}</span>
        <strong>{fmtMoney(preview.value, 'TL', lang)}</strong>
      </div>
      <div class="preview-row">
        <span class="muted">{t(lang, 'common.count')} × {t(lang, 'assets.avgCost')}</span>
        <strong>{preview.qty} × {fmtMoney(preview.cost, 'TL', lang)}</strong>
      </div>
    </div>
  {/if}

  {#if error}
    <div class="banner" role="alert">
      <Icon name="alert" size={16} />
      <span>{error}</span>
    </div>
  {/if}

  {#snippet footer()}
    <button class="btn" onclick={onclose}>{t(lang, 'common.cancel')}</button>
    <button class="btn btn-primary" onclick={save} disabled={!asset}>
      <Icon name="check" size={16} />
      {t(lang, 'common.save')}
    </button>
  {/snippet}
</Modal>
