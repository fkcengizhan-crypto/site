import type { Route } from '../models';

/** Alt menüdeki sekmeler, Flutter sürümüyle aynı sırada. */
export const ROUTES = ['assets', 'profit', 'portfolio', 'closed', 'settings'] as const;
export type NavRoute = (typeof ROUTES)[number];

export function parseHash(hash: string): Route {
  const clean = hash.replace(/^#\/?/, '').split('?')[0] ?? '';
  const parts = clean.split('/').filter(Boolean).map(decodeURIComponent);
  const [head, id] = parts;
  switch (head) {
    case 'assets':
      return { name: 'assets' };
    case 'profit':
      return { name: 'profit' };
    case 'portfolio':
      return id ? { name: 'portfolioDetail', id } : { name: 'portfolio' };
    case 'closed':
    case 'trades':
      return { name: 'closed' };
    case 'settings':
      return { name: 'settings' };
    case 'asset':
      return id ? { name: 'asset', id } : { name: 'assets' };
    case 'top':
      return { name: 'top' };
    // Eski bağlantılar yeni yapıya yönlenir.
    case 'dashboard':
      return { name: 'portfolio' };
    case 'market':
      return { name: 'assets' };
    default:
      return { name: 'portfolio' };
  }
}

export function routeHash(route: Route): string {
  switch (route.name) {
    case 'assets':
      return '#/assets';
    case 'profit':
      return '#/profit';
    case 'portfolioDetail':
      return `#/portfolio/${encodeURIComponent(route.id)}`;
    case 'closed':
      return '#/closed';
    case 'settings':
      return '#/settings';
    case 'asset':
      return `#/asset/${encodeURIComponent(route.id)}`;
    case 'top':
      return '#/top';
    default:
      return '#/portfolio';
  }
}

export function activeNav(route: Route): NavRoute | null {
  if (route.name === 'asset' || route.name === 'top') return 'assets';
  if (route.name === 'portfolioDetail') return 'portfolio';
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
