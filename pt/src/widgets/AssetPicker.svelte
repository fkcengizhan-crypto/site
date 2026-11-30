<script lang="ts">
import { searchAssets } from '../data/market_repository';
import { app } from '../state/app_state.svelte';
import type { Asset, Category } from '../models';
import Icon from './Icon.svelte';
import { fmtMoney, badgeText } from '../util/fmt';
import { CATEGORY_COLOR } from '../util/math';

interface Props {
  onpick: (asset: Asset) => void;
  placeholder?: string;
  limit?: number;
  category?: Category | 'all';
}

let {
  onpick,
  placeholder = 'Sembol veya ad yaz…',
  limit = 60,
  category = 'all',
}: Props = $props();

let query = $state('');
let active = $state(0);

const results = $derived(searchAssets(app.assets, query, category, limit));

const settings = $derived(app.state.settings);

function pick(asset: Asset): void {
  onpick(asset);
  query = '';
  active = 0;
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    active = Math.min(active + 1, results.length - 1);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    active = Math.max(active - 1, 0);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    const asset = results[active];
    if (asset) pick(asset);
  }
}

const emptyHint = $derived(
  query.trim()
    ? 'Eşleşen varlık yok.'
    : app.marketStatus === 'loading'
      ? 'Veriler yükleniyor…'
      : 'Liste boş.',
);
</script>

<div class="col" style="gap:10px">
  <div class="search">
    <Icon name="search" size={16} />
    <input
      class="input"
      type="search"
      bind:value={query}
      {placeholder}
      onkeydown={onKeydown}
      autocomplete="off"
      spellcheck="false"
      aria-label={placeholder}
    />
  </div>

  <div class="picker-list" role="listbox" aria-label="Varlık listesi">
    {#if results.length === 0}
      <div class="picker-empty">{emptyHint}</div>
    {:else}
      {#each results as asset, index (asset.id)}
        <button
          type="button"
          class="picker-item"
          role="option"
          aria-selected={index === active}
          onclick={() => pick(asset)}
          onmouseenter={() => (active = index)}
        >
          <span
            class="symbol-badge soft"
            style={`--accent:${CATEGORY_COLOR[asset.category]};background:color-mix(in srgb, ${CATEGORY_COLOR[asset.category]} 14%, transparent);color:${CATEGORY_COLOR[asset.category]}`}
          >
            {badgeText(asset.symbol)}
          </span>
          <span class="col grow" style="gap:1px;min-width:0">
            <span class="strong truncate" style="font-size:12.5px">{asset.symbol}</span>
            <span class="tiny dim truncate">{asset.name}</span>
          </span>
          <span class="col" style="align-items:flex-end;gap:1px">
            <span class="num strong" style="font-size:12.5px">
              {fmtMoney(asset.price, 'TL', settings.lang, asset.price < 1 ? 4 : 2)}
            </span>
            {#if asset.change != null}
              <span class="tiny num" class:pos={asset.change > 0} class:neg={asset.change < 0}>
                {asset.change > 0 ? '+' : ''}{asset.change.toFixed(2).replace('.', ',')}%
              </span>
            {/if}
          </span>
        </button>
      {/each}
    {/if}
  </div>
  <p class="tiny dim" style="margin:0">
    {results.length} sonuç · aramak için yaz, seçmek için Enter
  </p>
</div>
