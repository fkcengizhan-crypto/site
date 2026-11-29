<script lang="ts">
  interface Props {
    values: number[];
    labels?: string[];
    height?: number;
    showAxis?: boolean;
    formatValue?: (value: number) => string;
    color?: string;
    area?: boolean;
  }

  let {
    values,
    labels = [],
    height = 190,
    showAxis = true,
    formatValue,
    color = 'var(--accent)',
    area = true,
  }: Props = $props();

  const rawId = $props.id();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const W = 640;
  const H = 220;
  const padL = $derived(showAxis ? 52 : 8);
  const padR = 8;
  const padT = 14;
  const padB = $derived(showAxis ? 24 : 8);

  const clean = $derived(values.filter((v) => Number.isFinite(v)));
  const bounds = $derived.by(() => {
    if (clean.length === 0) return { min: 0, max: 1 };
    let min = Math.min(...clean);
    let max = Math.max(...clean);
    if (min === max) {
      min -= Math.abs(min) * 0.05 || 1;
      max += Math.abs(max) * 0.05 || 1;
    }
    const pad = (max - min) * 0.12;
    // Pozitif serilerde sıfırın altına inme; negatif serilerde sıfırı aşma.
    const lo = min >= 0 ? Math.max(0, min - pad) : min - pad;
    const hi = max <= 0 ? Math.min(0, max + pad) : max + pad;
    return { min: lo, max: hi };
  });

  const points = $derived(
    clean.map((value, index) => {
      const x =
        padL +
        (clean.length === 1 ? (W - padL - padR) / 2 : (index * (W - padL - padR)) / (clean.length - 1));
      const y =
        padT + (1 - (value - bounds.min) / (bounds.max - bounds.min)) * (H - padT - padB);
      return { x, y, value };
    }),
  );

  const path = $derived.by(() => {
    if (points.length === 0) return '';
    if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
    let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[Math.max(0, i - 1)];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[Math.min(points.length - 1, i + 2)];
      const t = 0.18;
      const c1x = p1.x + (p2.x - p0.x) * t;
      const c1y = p1.y + (p2.y - p0.y) * t;
      const c2x = p2.x - (p3.x - p1.x) * t;
      const c2y = p2.y - (p3.y - p1.y) * t;
      d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
    }
    return d;
  });

  const areaPath = $derived.by(() => {
    if (points.length < 2) return '';
    const base = H - padB;
    return `${path} L ${points[points.length - 1].x.toFixed(2)} ${base} L ${points[0].x.toFixed(2)} ${base} Z`;
  });

  const grid = $derived([0, 0.25, 0.5, 0.75, 1]);

  const fmt = $derived(formatValue ?? ((v: number) => String(Math.round(v))));

  let hover = $state<number | null>(null);

  function onMove(event: PointerEvent): void {
    if (points.length === 0) return;
    const svg = event.currentTarget as SVGSVGElement;
    const rect = svg.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width;
    const x = ratio * W;
    let best = 0;
    let dist = Infinity;
    for (let i = 0; i < points.length; i++) {
      const d = Math.abs(points[i].x - x);
      if (d < dist) {
        dist = d;
        best = i;
      }
    }
    hover = best;
  }

  const hoverPoint = $derived(hover != null ? points[hover] : null);
  const hoverLabel = $derived.by(() => {
    if (hover == null) return '';
    const text = labels[hover];
    return text ?? '';
  });
</script>

<div class="chart-host" style={`--chart-h:${height}px`}>
  <svg
    class="chart"
    viewBox={`0 0 ${W} ${H}`}
    role="img"
    aria-label="Değer grafiği"
    onpointermove={onMove}
    onpointerleave={() => (hover = null)}
  >
    <defs>
      <linearGradient id={`grad-${uid}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color={color} stop-opacity="0.26" />
        <stop offset="100%" stop-color={color} stop-opacity="0.01" />
      </linearGradient>
    </defs>

    {#if showAxis}
      <g class="chart-grid">
        {#each grid as g}
          {@const y = padT + g * (H - padT - padB)}
          <line x1={padL} x2={W - padR} y1={y} y2={y} />
          <text class="chart-axis" x={padL - 8} y={y + 3} text-anchor="end">
            {fmt(bounds.max - g * (bounds.max - bounds.min))}
          </text>
        {/each}
      </g>
    {/if}

    {#if area && areaPath}
      <path d={areaPath} fill={`url(#grad-${uid})`} />
    {/if}
    {#if path}
      <path class="chart-line" d={path} stroke={color} />
    {/if}

    {#if points.length > 0}
      <circle
        class="chart-dot"
        cx={points[points.length - 1].x}
        cy={points[points.length - 1].y}
        r="3.4"
        stroke={color}
      />
    {/if}

    {#if hoverPoint}
      <g>
        <line
          x1={hoverPoint.x}
          x2={hoverPoint.x}
          y1={padT}
          y2={H - padB}
          stroke="var(--border-strong)"
          stroke-dasharray="3 4"
        />
        <circle cx={hoverPoint.x} cy={hoverPoint.y} r="4.5" fill={color} stroke="var(--surface)" stroke-width="2" />
        <g transform={`translate(${Math.min(Math.max(hoverPoint.x, padL + 44), W - padR - 44)}, ${Math.max(hoverPoint.y - 26, 10)})`}>
          <rect x="-44" y="-15" width="88" height="20" rx="6" fill="var(--text)" opacity="0.92" />
          <text x="0" y="-1" text-anchor="middle" font-size="10.5" fill="var(--bg)" font-weight="600">
            {fmt(hoverPoint.value)}
          </text>
        </g>
      </g>
    {/if}

    {#if showAxis && labels.length > 0}
      <text class="chart-axis" x={padL} y={H - 6} text-anchor="start">{labels[0]}</text>
      <text class="chart-axis" x={W - padR} y={H - 6} text-anchor="end">
        {labels[labels.length - 1]}
      </text>
    {/if}
  </svg>
  {#if hoverLabel}
    <span class="chart-caption small dim">{hoverLabel}</span>
  {/if}
</div>

<style>
  .chart-host {
    position: relative;
    width: 100%;
  }
  .chart-caption {
    position: absolute;
    top: 0;
    right: 4px;
    pointer-events: none;
  }
</style>
