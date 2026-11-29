<script lang="ts">
  interface Slice {
    label: string;
    value: number;
    color: string;
  }

  interface Props {
    slices: Slice[];
    size?: number;
    thickness?: number;
    centerValue?: string;
    centerLabel?: string;
  }

  let { slices, size = 168, thickness = 19, centerValue = '', centerLabel = '' }: Props = $props();

  const total = $derived(slices.reduce((sum, s) => sum + Math.max(s.value, 0), 0));
  const radius = $derived((size - thickness) / 2);
  const circumference = $derived(2 * Math.PI * radius);

  const segments = $derived.by(() => {
    let offset = 0;
    return slices
      .filter((s) => s.value > 0)
      .map((slice) => {
        const fraction = total > 0 ? slice.value / total : 0;
        const dash = fraction * circumference;
        const segment = {
          ...slice,
          dash,
          gap: circumference - dash,
          offset,
          pct: fraction * 100,
        };
        offset += dash;
        return segment;
      });
  });
</script>

<svg
  width={size}
  height={size}
  viewBox={`0 0 ${size} ${size}`}
  class="donut"
  role="img"
  aria-label="Dağılım grafiği"
>
  <circle
    cx={size / 2}
    cy={size / 2}
    r={radius}
    fill="none"
    stroke="var(--surface-3)"
    stroke-width={thickness}
  />
  <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
    {#each segments as segment (segment.label)}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={segment.color}
        stroke-width={thickness}
        stroke-dasharray={`${Math.max(segment.dash - 2, 0)} ${segment.gap + 2}`}
        stroke-dashoffset={-segment.offset}
        stroke-linecap="butt"
      />
    {/each}
  </g>
  {#if centerValue}
    <text x="50%" y="49%" text-anchor="middle" class="donut-center-value">{centerValue}</text>
  {/if}
  {#if centerLabel}
    <text x="50%" y="60%" text-anchor="middle" class="donut-center-label">{centerLabel}</text>
  {/if}
</svg>
