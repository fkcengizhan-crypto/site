<script lang="ts">
  import Icon from './Icon.svelte';

  interface Props {
    icon?: string;
    title: string;
    text?: string;
    children?: import('svelte').Snippet;
  }

  let { icon = 'sparkles', title, text, children }: Props = $props();
</script>

<div class="empty">
  <div class="empty-icon"><Icon name={icon} size={22} /></div>
  <p class="empty-title">{title}</p>
  {#if text}<p class="empty-text">{text}</p>{/if}
  {#if children}
    <div style="margin-top:8px">{@render children()}</div>
  {/if}
</div>
