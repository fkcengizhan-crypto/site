import { describe, expect, it } from 'vitest';
import { activeNav, parseHash, routeHash } from '../../src/util/router';

describe('hash yönlendirme', () => {
  it('bilinen rotaları okur', () => {
    expect(parseHash('#/portfolio')).toEqual({ name: 'portfolio' });
    expect(parseHash('#/assets')).toEqual({ name: 'assets' });
    expect(parseHash('#/profit')).toEqual({ name: 'profit' });
    expect(parseHash('#/closed')).toEqual({ name: 'closed' });
    expect(parseHash('#/settings')).toEqual({ name: 'settings' });
  });

  it('portföy kimliğini çözer', () => {
    expect(parseHash('#/portfolio/p%201')).toEqual({ name: 'portfolioDetail', id: 'p 1' });
    expect(parseHash('#/portfolio')).toEqual({ name: 'portfolio' });
  });

  it('varlık kimliğini çözer', () => {
    expect(parseHash('#/asset/stock%3AA1CAP')).toEqual({ name: 'asset', id: 'stock:A1CAP' });
    expect(parseHash('#/asset/fund%3AAAL')).toEqual({ name: 'asset', id: 'fund:AAL' });
  });

  it('eksik varlık kimliğinde listeye döner', () => {
    expect(parseHash('#/asset')).toEqual({ name: 'assets' });
    expect(parseHash('#/asset/')).toEqual({ name: 'assets' });
  });

  it('eski bağlantıları yeni yapıya taşır', () => {
    expect(parseHash('#/dashboard')).toEqual({ name: 'portfolio' });
    expect(parseHash('#/market')).toEqual({ name: 'assets' });
    expect(parseHash('#/trades')).toEqual({ name: 'closed' });
  });

  it('boş ve bilinmeyen hash’te portföye döner', () => {
    expect(parseHash('')).toEqual({ name: 'portfolio' });
    expect(parseHash('#/')).toEqual({ name: 'portfolio' });
    expect(parseHash('#/bilinmeyen')).toEqual({ name: 'portfolio' });
  });

  it('sorgu dizesini yok sayar', () => {
    expect(parseHash('#/assets?foo=1')).toEqual({ name: 'assets' });
  });

  it('en iyi performanslar rotasını okur', () => {
    expect(parseHash('#/top')).toEqual({ name: 'top' });
    expect(routeHash({ name: 'top' })).toBe('#/top');
  });

  it('rota ↔ hash gidiş-dönüş', () => {
    expect(routeHash({ name: 'portfolio' })).toBe('#/portfolio');
    expect(routeHash({ name: 'profit' })).toBe('#/profit');
    expect(routeHash({ name: 'closed' })).toBe('#/closed');
    expect(routeHash({ name: 'portfolioDetail', id: 'p 1' })).toBe('#/portfolio/p%201');
    expect(routeHash({ name: 'asset', id: 'stock:A1CAP' })).toBe('#/asset/stock%3AA1CAP');
    expect(parseHash(routeHash({ name: 'asset', id: 'fund:AAL' }))).toEqual({
      name: 'asset',
      id: 'fund:AAL',
    });
  });

  it('aktif menüyü seçer', () => {
    expect(activeNav({ name: 'asset', id: 'stock:A' })).toBe('assets');
    expect(activeNav({ name: 'top' })).toBe('assets');
    expect(activeNav({ name: 'portfolioDetail', id: 'p1' })).toBe('portfolio');
    expect(activeNav({ name: 'settings' })).toBe('settings');
    expect(activeNav({ name: 'portfolio' })).toBe('portfolio');
  });
});
