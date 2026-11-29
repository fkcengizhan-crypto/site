import { describe, expect, it } from 'vitest';
import {
  fmtCompact,
  fmtMoney,
  fmtNum,
  fmtPct,
  fmtQty,
  parseLocaleNumber,
  todayIso,
} from '../../src/lib/format';

describe('para ve sayı biçimlendirme', () => {
  it('tr-TR para birimini doğru yazar', () => {
    expect(fmtMoney(1234.56, 'TL', 'tr')).toBe('₺1.234,56');
    expect(fmtMoney(0, 'TL', 'tr')).toBe('₺0,00');
    expect(fmtMoney(1234567.891, 'USD', 'tr')).toBe('$1.234.567,89');
  });

  it('en-US biçimini korur', () => {
    expect(fmtMoney(1234.56, 'TL', 'en')).toBe('₺1,234.56');
  });

  it('yüzdeyi işaretli yazar', () => {
    expect(fmtPct(12.345, 'tr')).toBe('+12,35%');
    expect(fmtPct(-3.5, 'tr')).toBe('-3,50%');
    expect(fmtPct(0, 'tr')).toBe('0,00%');
    expect(fmtPct(null, 'tr')).toBe('—');
  });

  it('adet biçiminde gereksiz ondalık göstermez', () => {
    expect(fmtQty(10, 'tr')).toBe('10');
    expect(fmtQty(10.5, 'tr')).toBe('10,5');
    expect(fmtQty(0.1234, 'tr')).toBe('0,1234');
  });

  it('compact sayı üretir', () => {
    expect(fmtCompact(1500000, 'tr')).toMatch(/1,5\s*Mn/);
  });

  it('NaN güvenli', () => {
    expect(fmtNum(Number.NaN, 'tr')).toBe('—');
    expect(fmtMoney(Number.POSITIVE_INFINITY, 'TL', 'tr')).toBe('—');
  });

  it('bugünün ISO tarihini verir', () => {
    expect(todayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('yerel sayı ayrıştırma', () => {
  it('virgüllü ondalığı okur', () => {
    expect(parseLocaleNumber('12,5')).toBe(12.5);
  });

  it('binlik nokta + ondalık virgülü okur', () => {
    expect(parseLocaleNumber('1.234,56')).toBe(1234.56);
    expect(parseLocaleNumber(' 1 234,56 ')).toBe(1234.56);
  });

  it('noktalı ondalığı okur', () => {
    expect(parseLocaleNumber('1234.56')).toBe(1234.56);
  });

  it('para simgesini ve boşluğu yok sayar', () => {
    expect(parseLocaleNumber('₺ 1.000,25')).toBe(1000.25);
  });

  it('geçersiz girişte null döner', () => {
    expect(parseLocaleNumber('')).toBeNull();
    expect(parseLocaleNumber('abc')).toBeNull();
    expect(parseLocaleNumber('1,2,3')).toBeNull();
  });
});
