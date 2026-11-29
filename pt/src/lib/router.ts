import type { Route } from './types';

export const ROUTES = ['dashboard', 'assets', 'market', 'trades', 'settings'] as const;
export type NavRoute = (typeof ROUTES)[number];

export function parseHash(hash: string): Route {
  const clean = hash.replace(/^#\/?/, '').split('?')[0] ?? '';
  const parts = clean.split('/').filter(Boolean).map(decodeURIComponent);
  const [head, id] = parts;
  switch (head) {
    case 'assets':
      return { name: 'assets' };
    case 'market':
      return { name: 'market' };
    case 'trades':
      return { name: 'trades' };
    case 'settings':
      return { name: 'settings' };
    case 'asset':
      return id ? { name: 'asset', id } : { name: 'assets' };
    case 'dashboard':
      return { name: 'dashboard' };
    default:
      return { name: 'dashboard' };
  }
}

export function routeHash(route: Route): string {
  switch (route.name) {
    case 'assets':
      return '#/assets';
    case 'market':
      return '#/market';
    case 'trades':
      return '#/trades';
    case 'settings':
      return '#/settings';
    case 'asset':
      return `#/asset/${encodeURIComponent(route.id)}`;
    default:
      return '#/dashboard';
  }
}

export function activeNav(route: Route): NavRoute | null {
  if (route.name === 'asset') {
    return route.id.startsWith('stock:') || route.id.startsWith('fund:') ? 'assets' : 'assets';
  }
  if (route.name === 'dashboard') return 'dashboard';
  return route.name;
}

export function navigate(route: Route, replace = false): void {
  const hash = routeHash(route);
  if (location.hash === hash) return;
  if (replace) {
    history.replaceState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    location.hash = hash;
  }
}

export function go(path: string): void {
  if (path.startsWith('#')) {
    location.hash = path;
  } else {
    navigate(parseHash(path));
  }
}
