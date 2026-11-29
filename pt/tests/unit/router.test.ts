import { describe, expect, it } from 'vitest';
import { activeNav, parseHash, routeHash } from '../../src/lib/router';

describe('hash yönlendirme', () => {
  it('bilinen rotaları okur', () => {
    expect(parseHash('#/dashboard')).toEqual({ name: 'dashboard' });
    expect(parseHash('#/assets')).toEqual({ name: 'assets' });
    expect(parseHash('#/trades')).toEqual({ name: 'trades' });
    expect(parseHash('#/settings')).toEqual({ name: 'settings' });
  });

  it('varlık kimliğini çözer', () => {
    expect(parseHash('#/asset/stock%3AA1CAP')).toEqual({ name: 'asset', id: 'stock:A1CAP' });
    expect(parseHash('#/asset/fund%3AAAL')).toEqual({ name: 'asset', id: 'fund:AAL' });
  });

  it('eksik varlık kimliğinde listeye döner', () => {
    expect(parseHash('#/asset')).toEqual({ name: 'assets' });
    expect(parseHash('#/asset/')).toEqual({ name: 'assets' });
  });

  it('boş ve bilinmeyen hash’te panoya döner', () => {
    expect(parseHash('')).toEqual({ name: 'dashboard' });
    expect(parseHash('#/')).toEqual({ name: 'dashboard' });
    expect(parseHash('#/bilinmeyen')).toEqual({ name: 'dashboard' });
  });

  it('sorgu dizesini yok sayar', () => {
    expect(parseHash('#/assets?foo=1')).toEqual({ name: 'assets' });
  });

  it('rota → hash gidiş-dönüşü', () => {
    expect(routeHash({ name: 'dashboard' })).toBe('#/dashboard');
    expect(routeHash({ name: 'trades' })).toBe('#/trades');
    expect(routeHash({ name: 'asset', id: 'stock:A1CAP' })).toBe('#/asset/stock%3AA1CAP');
    expect(parseHash(routeHash({ name: 'asset', id: 'fund:AAL' }))).toEqual({
      name: 'asset',
      id: 'fund:AAL',
    });
  });

  it('aktif menüyü seçer', () => {
    expect(activeNav({ name: 'asset', id: 'stock:A' })).toBe('assets');
    expect(activeNav({ name: 'settings' })).toBe('settings');
    expect(activeNav({ name: 'dashboard' })).toBe('dashboard');
  });
});
