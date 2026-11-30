<script lang="ts">
  import { app } from '../state/app_state.svelte';
  import { t } from '../util/l10n';
  import { fmtMoney, parseLocaleNumber, todayIso } from '../util/fmt';
  import { isFundAsset, taxRateFor, type AssetView } from '../util/math';
  import Modal from './Modal.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    open: boolean;
    view: AssetView | null;
    onclose: () => void;
  }

  let { open, view, onclose }: Props = $props();

  const lang = $derived(app.state.settings.lang);

  let qty = $state('');
  let price = $state('');
  let date = $state(todayIso());
  let taxPct = $state('0');
  let error = $state('');

  $effect(() => {
    if (!open || !view) return;
    error = '';
    qty = String(view.qty);
    price = String(view.asset.price);
    date = todayIso();
    const rate = isFundAsset(view.asset)
      ? taxRateFor(view.holding.date, view.asset.fundType ?? view.asset.name)
      : 0;
    taxPct = String(Math.round(rate * 1000) / 10);
  });

  const parsed = $derived.by(() => {
    const q = parseLocaleNumber(qty) ?? 0;
    const p = parseLocaleNumber(price) ?? 0;
    const rate = Math.min(Math.max((parseLocaleNumber(taxPct) ?? 0) / 100, 0), 0.5);
    const gross = view ? (p - view.holding.cost) * q : 0;
    const tax = gross > 0 ? gross * rate : 0;
    return { q: Math.min(q, view?.qty ?? 0), p, rate, gross, tax, net: gross - tax };
  });

  function save(): void {
    if (!view) return;
    if (parsed.q <= 0) {
      error = 'Adet 0’dan büyük olmalı.';
      return;
    }
    if (parsed.p < 0) {
      error = 'Satış fiyatı negatif olamaz.';
      return;
    }
    const trade = app.closeHolding(view.portfolioId, view.holding.id, {
      qty: parsed.q,
      sellPrice: parsed.p,
      sellDate: date,
      taxRate: parsed.rate,
    });
    if (!trade) {
      error = t(lang, 'toast.error');
      return;
    }
    app.showToast(t(lang, 'assets.closed'));
    onclose();
  }
</script>

<Modal
  {open}
  title={t(lang, 'assets.closeTitle')}
  subtitle={view ? `${view.asset.symbol} · ${view.portfolioName}` : ''}
  onclose={onclose}
>
  {#if view}
    <div class="stat-grid">
      <div class="stat">
        <span class="stat-label">{t(lang, 'detail.qty')}</span>
        <span class="stat-value">{view.qty}</span>
      </div>
      <div class="stat">
        <span class="stat-label">{t(lang, 'detail.avgCost')}</span>
        <span class="stat-value">{fmtMoney(view.holding.cost, 'TL', lang)}</span>
      </div>
      <div class="stat">
        <span class="stat-label">{t(lang, 'detail.price')}</span>
        <span class="stat-value">{fmtMoney(view.asset.price, 'TL', lang, 4)}</span>
      </div>
    </div>

    <div class="form-grid">
      <label class="field">
        <span class="label">{t(lang, 'assets.qtyLabel')}</span>
        <input class="input" inputmode="decimal" bind:value={qty} />
      </label>
      <label class="field">
        <span class="label">{t(lang, 'assets.sellPrice')}</span>
        <input class="input" inputmode="decimal" bind:value={price} />
      </label>
      <label class="field">
        <span class="label">{t(lang, 'assets.sellDate')}</span>
        <input class="input" type="date" bind:value={date} />
      </label>
      <label class="field">
        <span class="label">{t(lang, 'assets.taxRate')} (%)</span>
        <input class="input" inputmode="decimal" bind:value={taxPct} />
      </label>
    </div>

    <div class="preview-box">
      <div class="preview-row">
        <span class="muted">{t(lang, 'assets.gross')}</span>
        <strong class:pos={parsed.gross > 0} class:neg={parsed.gross < 0}>
          {fmtMoney(parsed.gross, 'TL', lang)}
        </strong>
      </div>
      <div class="preview-row">
        <span class="muted">{t(lang, 'assets.tax')} ({taxPct || '0'}%)</span>
        <strong>{fmtMoney(parsed.tax, 'TL', lang)}</strong>
      </div>
      <div class="preview-row">
        <span class="muted">{t(lang, 'assets.net')}</span>
        <strong class:pos={parsed.net > 0} class:neg={parsed.net < 0}>
          {fmtMoney(parsed.net, 'TL', lang)}
        </strong>
      </div>
    </div>

    {#if error}
      <div class="banner" role="alert">
        <Icon name="alert" size={16} />
        <span>{error}</span>
      </div>
    {/if}
  {/if}

  {#snippet footer()}
    <button class="btn" onclick={onclose}>{t(lang, 'common.cancel')}</button>
    <button class="btn btn-primary" onclick={save} disabled={!view}>
      <Icon name="check" size={16} />
      {t(lang, 'common.confirm')}
    </button>
  {/snippet}
</Modal>
