<script lang="ts">
  interface Props {
    name: string;
    size?: number;
    stroke?: number;
    class?: string;
  }

  let { name, size = 20, stroke = 1.7, class: cls = '' }: Props = $props();

  const paths: Record<string, string> = {
    dashboard:
      'M4 5.5A1.5 1.5 0 0 1 5.5 4h4A1.5 1.5 0 0 1 11 5.5v3A1.5 1.5 0 0 1 9.5 10h-4A1.5 1.5 0 0 1 4 8.5v-3ZM13 5.5A1.5 1.5 0 0 1 14.5 4h4A1.5 1.5 0 0 1 20 5.5v6A1.5 1.5 0 0 1 18.5 13h-4A1.5 1.5 0 0 1 13 11.5v-6ZM4 14.5A1.5 1.5 0 0 1 5.5 13h4A1.5 1.5 0 0 1 11 14.5v4A1.5 1.5 0 0 1 9.5 20h-4A1.5 1.5 0 0 1 4 18.5v-4ZM13 17.5A1.5 1.5 0 0 1 14.5 16h4A1.5 1.5 0 0 1 20 17.5v1A1.5 1.5 0 0 1 18.5 20h-4A1.5 1.5 0 0 1 13 18.5v-1Z',
    assets: 'M4 8.5 12 4l8 4.5v7L12 20l-8-4.5v-7ZM4 8.5l8 4.5 8-4.5M12 13v7',
    trades: 'M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4',
    settings:
      'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4ZM19.4 13.5a7.7 7.7 0 0 0 0-3l1.7-1.3-1.7-3-2 .8a7.6 7.6 0 0 0-2.6-1.5L14.5 3h-5l-.3 2.5a7.6 7.6 0 0 0-2.6 1.5l-2-.8-1.7 3 1.7 1.3a7.7 7.7 0 0 0 0 3l-1.7 1.3 1.7 3 2-.8a7.6 7.6 0 0 0 2.6 1.5l.3 2.5h5l.3-2.5a7.6 7.6 0 0 0 2.6-1.5l2 .8 1.7-3-1.7-1.3Z',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16.2 16.2 21 21',
    plus: 'M12 5v14M5 12h14',
    x: 'M6 6l12 12M18 6 6 18',
    refresh:
      'M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6',
    download: 'M12 4v11m0 0 4-4m-4 4-4-4M5 19h14',
    upload: 'M12 20V9m0 0 4 4m-4-4-4 4M5 5h14',
    trash: 'M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6',
    edit: 'M4 20h4l10-10a2.8 2.8 0 0 0-4-4L4 16v4ZM14 6l4 4',
    chevronLeft: 'M15 6l-6 6 6 6',
    chevronRight: 'M9 6l6 6-6 6',
    chevronDown: 'M6 9l6 6 6-6',
    arrowUp: 'M12 19V5m0 0-6 6m6-6 6 6',
    arrowDown: 'M12 5v14m0 0 6-6m-6 6-6-6',
    arrowRight: 'M5 12h14m0 0-6-6m6 6-6 6',
    eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
    eyeOff:
      'M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.4 5.9A9.4 9.4 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.8M6.2 7.6A16.6 16.6 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 3.3-.6',
    sun: 'M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM12 2v2M12 20v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2 12h2M20 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
    moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z',
    monitor: 'M4 5h16v11H4zM9 20h6M12 16v4',
    check: 'M4.5 12.5 9.5 17.5 19.5 7',
    alert: 'M12 8v5M12 16.5v.5M10.3 4.2 2.8 17.4A1.8 1.8 0 0 0 4.4 20h15.2a1.8 1.8 0 0 0 1.6-2.6L13.7 4.2a2 2 0 0 0-3.4 0Z',
    info: 'M12 11v5M12 8v.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
    pie: 'M12 3a9 9 0 1 0 9 9h-9V3Z',
    chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    wallet: 'M4 7h16v12H4zM4 7l2.5-3h11L20 7M16 13h2',
    sparkles: 'M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3ZM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z',
    star: 'M12 3.6l2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8L12 3.6Z',
    trophy:
      'M8 4h8v5a4 4 0 0 1-8 0V4ZM8 5H5v2a3 3 0 0 0 3 3M16 5h3v2a3 3 0 0 1-3 3M12 13v4M8 21h8M9.5 17h5v4h-5z',
    external: 'M14 4h6v6M20 4l-8 8M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
    file: 'M6 3h8l4 4v14H6zM14 3v5h5M9 13h6M9 17h6',
    globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18Z',
    lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 1 1 7 0v3',
    filter: 'M4 6h16M7 12h10M10 18h4',
    building: 'M4 20V6l7-3v17M11 20h9V10h-9M7 8v.5M7 12v.5M7 16v.5M15 13v.5M15 17v.5',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2',
    calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
    tag: 'M3 12V4h8l9 9-7 7-9-9ZM7.5 7.5v.5',
    layers: 'M12 3 3 8l9 5 9-5-9-5ZM3 13l9 5 9-5M3 17.5l9 5 9-5',
    percent: 'M6 6h.5M18 18h.5M19 5 5 19',
    shield: 'M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6l7-3ZM9 12l2 2 4-4',
  };

  const d = $derived(paths[name] ?? paths.info);
</script>

<svg
  class={cls}
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width={stroke}
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  <path d={d} />
</svg>
