<script lang="ts">
  import { fmtMoney } from '../util/fmt';
  import { app } from '../state/app_state.svelte';
  import type { Currency } from '../models';

  interface Props {
    value: number;
    currency?: Currency;
    digits?: number;
    sign?: boolean;
    class?: string;
  }

  let { value, currency, digits = 2, sign = false, class: cls = '' }: Props = $props();

  const settings = $derived(app.state.settings);
  const masked = $derived(settings.privacy);
  const text = $derived.by(() => {
    if (masked) return '••••••';
    const cur = currency ?? settings.currency;
    const converted = value / app.rateFor(cur);
    if (!sign) return fmtMoney(converted, cur, settings.lang, digits);
    const prefix = value > 0 ? '+' : value < 0 ? '−' : '';
    return prefix + fmtMoney(Math.abs(converted), cur, settings.lang, digits);
  });
</script>

<span class={['num', cls].filter(Boolean).join(' ')} class:privacy-mask={masked}>{text}</span>
