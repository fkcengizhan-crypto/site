<script lang="ts">
  import { app } from '../state/app_state.svelte';
  import { t, unit } from '../util/l10n';
  import Icon from './Icon.svelte';

  export interface FilterOption {
    id: string;
    name: string;
    /** Sağda görünen kısa etiket; verilmezse pozisyon sayısı yazılır. */
    meta?: string;
  }

  interface Props {
    compact?: boolean;
    /** Verilmezse açık portföyler kullanılır (Trades kendi listesini geçer). */
    options?: FilterOption[];
    selected?: string[];
    ontoggle?: (id: string) => void;
    onselectall?: () => void;
    allowCreate?: boolean;
  }

  let {
    compact = false,
    options,
    selected,
    ontoggle,
    onselectall,
    allowCreate = true,
  }: Props = $props();

  const lang = $derived(app.state.settings.lang);
  const list = $derived<FilterOption[]>(
    options ??
      app.state.portfolios.map((portfolio) => ({
        id: portfolio.id,
        name: portfolio.name,
        meta: `${portfolio.holdings.length} ${unit(lang, 'unit.position', portfolio.holdings.length)}`,
      })),
  );
  const picked = $derived(selected ?? app.state.selectedPortfolios);
  const all = $derived(picked.length === 0 || picked.includes('_all'));
  const summary = $derived.by(() => {
    if (all) return t(lang, 'assets.allPortfolios');
    if (picked.length === 1) {
      return list.find((option) => option.id === picked[0])?.name ?? t(lang, 'assets.allPortfolios');
    }
    return t(lang, 'portfolio.selectedCount', { n: picked.length });
  });

  let open = $state(false);
  let newName = $state('');

  function toggle(id: string): void {
    if (ontoggle) ontoggle(id);
    else app.togglePortfolio(id);
  }

  function selectAll(): void {
    if (onselectall) onselectall();
    else app.selectAllPortfolios();
  }

  function add(): void {
    const name = newName.trim();
    if (!name) return;
    const exists = app.state.portfolios.some(
      (portfolio) => portfolio.name.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'),
    );
    if (exists) {
      app.showToast(t(lang, 'portfolio.duplicate'), 'err');
      return;
    }
    const created = app.createPortfolio(name);
    if (!all) toggle(created.id);
    newName = '';
    app.showToast(t(lang, 'portfolio.added'));
  }
</script>

<div class="portfolio-filter">
  <button
    type="button"
    class="btn portfolio-filter-btn"
    class:compact
    aria-haspopup="menu"
    aria-expanded={open}
    aria-label={t(lang, 'portfolio.filterLabel')}
    title={summary}
    onclick={() => (open = !open)}
  >
    <Icon name="layers" size={15} />
    <span class="truncate grow">{summary}</span>
    {#if !all}
      <span class="badge accent">{picked.length}</span>
    {/if}
    <Icon name="chevronDown" size={14} />
  </button>

  {#if open}
    <button
      type="button"
      class="popover-backdrop"
      aria-label={t(lang, 'common.close')}
      onclick={() => (open = false)}
    ></button>
    <div class="popover portfolio-popover" role="menu" aria-label={t(lang, 'portfolio.filterLabel')}>
      <button
        type="button"
        class="popover-row"
        role="menuitemcheckbox"
        aria-checked={all}
        onclick={selectAll}
      >
        <span class="check-box" class:on={all}>
          {#if all}<Icon name="check" size={12} />{/if}
        </span>
        <span class="grow truncate">{t(lang, 'assets.allPortfolios')}</span>
        <span class="tiny dim">{list.length}</span>
      </button>

      {#each list as option (option.id)}
        {@const checked = !all && picked.includes(option.id)}
        <button
          type="button"
          class="popover-row"
          role="menuitemcheckbox"
          aria-checked={checked}
          onclick={() => toggle(option.id)}
        >
          <span class="check-box" class:on={checked}>
            {#if checked}<Icon name="check" size={12} />{/if}
          </span>
          <span class="grow truncate">{option.name}</span>
          {#if option.meta}
            <span class="tiny dim">{option.meta}</span>
          {/if}
        </button>
      {/each}

      {#if allowCreate}
        <form
          class="popover-add"
          onsubmit={(event) => {
            event.preventDefault();
            add();
          }}
        >
          <input
            class="input"
            bind:value={newName}
            placeholder={t(lang, 'portfolio.newPlaceholder')}
            aria-label={t(lang, 'portfolio.newPlaceholder')}
            maxlength="40"
          />
          <button
            class="btn btn-primary btn-icon"
            type="submit"
            disabled={!newName.trim()}
            aria-label={t(lang, 'portfolio.add')}
            title={t(lang, 'portfolio.add')}
          >
            <Icon name="plus" size={15} />
          </button>
        </form>
      {/if}
    </div>
  {/if}
</div>
