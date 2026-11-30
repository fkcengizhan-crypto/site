<script lang="ts">
  import Icon from './Icon.svelte';

  interface Props {
    open: boolean;
    title: string;
    subtitle?: string;
    wide?: boolean;
    onclose: () => void;
    children?: import('svelte').Snippet;
    footer?: import('svelte').Snippet;
  }

  let { open, title, subtitle, wide = false, onclose, children, footer }: Props = $props();

  let panel: HTMLDivElement | undefined = $state();

  $effect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const timer = setTimeout(() => {
      const target = panel?.querySelector<HTMLElement>(
        'input:not([type="hidden"]), select, textarea, button.btn-primary',
      );
      target?.focus();
    }, 30);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      clearTimeout(timer);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  });

  function onKeydown(event: KeyboardEvent): void {
    if (!open) return;
    if (event.key === 'Escape') {
      event.stopPropagation();
      onclose();
    }
  }

  function onScrim(event: MouseEvent): void {
    if (event.target === event.currentTarget) onclose();
  }
</script>

<svelte:window onkeydown={onKeydown} />

{#if open}
  <div class="scrim" role="presentation" onmousedown={onScrim}>
    <div
      class="sheet"
      class:wide
      bind:this={panel}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div class="sheet-head">
        <div class="col">
          <h2 class="sheet-title">{title}</h2>
          {#if subtitle}<span class="card-sub">{subtitle}</span>{/if}
        </div>
        <button class="btn btn-ghost btn-icon btn-sm" onclick={onclose} aria-label="Kapat">
          <Icon name="x" size={17} />
        </button>
      </div>
      <div class="sheet-body">
        {@render children?.()}
      </div>
      {#if footer}
        <div class="sheet-foot">
          {@render footer()}
        </div>
      {/if}
    </div>
  </div>
{/if}
