<script lang="ts">
  interface Props {
    values: number[];
    width?: number;
    height?: number;
    color?: string;
    fill?: boolean;
  }

  let { values, width = 120, height = 34, color = 'var(--accent)', fill = true }: Props = $props();

  const rawId = $props.id();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  const clean = $derived(values.filter((v) => Number.isFinite(v)));
  const bounds = $derived.by(() => {
    if (clean.length === 0) return { min: 0, max: 1 };
    const min = Math.min(...clean);
    const max = Math.max(...clean);
    return min === max ? { min: min - 1, max: max + 1 } : { min, max };
  });

  const path = $derived.by(() => {
    if (clean.length === 0) return '';
    const step = clean.length > 1 ? width / (clean.length - 1) : width;
    return clean
      .map((value, index) => {
        const x = index * step;
        const y =
          height - 3 - ((value - bounds.min) / (bounds.max - bounds.min)) * (height - 6);
        return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  });

  const area = $derived(
    path ? `${path} L ${width} ${height} L 0 ${height} Z` : '',
  );
</script>

<svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id={`spark-${uid}`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color={color} stop-opacity="0.28" />
      <stop offset="100%" stop-color={color} stop-opacity="0" />
    </linearGradient>
  </defs>
  {#if fill && area}
    <path d={area} fill={`url(#spark-${uid})`} />
  {/if}
  <path d={path} fill="none" stroke={color} stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
</svg>
