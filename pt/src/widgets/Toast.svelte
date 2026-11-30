<script lang="ts">
  import { app } from '../state/app_state.svelte';
  import Icon from './Icon.svelte';

  const toast = $derived(app.toast);
</script>

<div class="toast-host" aria-live="polite" aria-atomic="true">
  {#if toast}
    {#key toast.id}
      <div class="toast" class:err={toast.kind === 'err'} role="status">
        <Icon name={toast.kind === 'err' ? 'alert' : toast.kind === 'info' ? 'info' : 'check'} size={15} />
        <span>{toast.text}</span>
      </div>
    {/key}
  {/if}
</div>
