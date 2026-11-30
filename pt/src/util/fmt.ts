import type { Currency, Lang } from '../models';

const LOCALE: Record<Lang, string> = { tr: 'tr-TR', en: 'en-US' };

export function currencySymbol(currency: Currency): string {
  switch (currency) {
    case 'USD':
      return '$';
    case 'EUR':
      return '€';
    default:
      return '₺';
  }
}

export function fmtNum(value: number, lang: Lang, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(LOCALE[lang], {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

/** Tam sayıya yakın değerlerde gereksiz ,00 göstermez. */
export function fmtQty(value: number, lang: Lang): string {
  if (!Number.isFinite(value)) return '—';
  const digits = Math.abs(value - Math.round(value)) < 1e-9 ? 0 : 4;
  return new Intl.NumberFormat(LOCALE[lang], {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(value);
}

export function fmtMoney(
  value: number,
  currency: Currency,
  lang: Lang,
  digits = 2,
): string {
  if (!Number.isFinite(value)) return '—';
  return currencySymbol(currency) + fmtNum(value, lang, digits);
}

export function fmtCompact(value: number, lang: Lang, digits = 1): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(LOCALE[lang], {
    notation: 'compact',
    maximumFractionDigits: digits,
  }).format(value);
}

export function fmtPct(value: number | null | undefined, lang: Lang, digits = 2): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const text = new Intl.NumberFormat(LOCALE[lang], {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    signDisplay: 'exceptZero',
  }).format(value);
  return `${text}%`;
}

/** Yüzdeyi işaretsiz yazar — oran, ağırlık, vergi gibi "değişim olmayan" değerler için. */
export function fmtPctPlain(
  value: number | null | undefined,
  lang: Lang,
  digits = 2,
): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const text = new Intl.NumberFormat(LOCALE[lang], {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
  return `${text}%`;
}

/**
 * Sembol rozeti için kısa etiket: "THYAO" → "THY", "Gr Altın" → "GA".
 * Rozetler 4 karakterlik kutuda okunur kalmalı.
 */
export function badgeText(symbol: string): string {
  const words = symbol
    .trim()
    .split(/[\s./_]+/)
    .filter(Boolean);
  if (words.length > 1) {
    return words
      .slice(0, 2)
      .map((word) => word[0])
      .join('')
      .toLocaleUpperCase('tr');
  }
  const single = words[0] ?? '';
  return (single.length > 4 ? single.slice(0, 3) : single).toLocaleUpperCase('tr');
}

export function fmtDate(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return '—';
  const date = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(LOCALE[lang], {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function fmtDateShort(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return '—';
  const date = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(LOCALE[lang], {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  }).format(date);
}

export function fmtDateTime(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(LOCALE[lang], {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * "1.234,56", "1234.56", "12,5" gibi girişleri sayıya çevirir.
 * Hem nokta hem virgül varsa nokta binlik ayırıcı sayılır.
 */
export function parseLocaleNumber(input: string): number | null {
  const text = input.trim().replace(/[\s₺$€]/g, '');
  if (!text) return null;
  let normalized: string;
  if (text.includes(',') && text.includes('.')) {
    normalized = text.replace(/\./g, '').replace(',', '.');
  } else if (text.includes(',')) {
    normalized = text.replace(',', '.');
  } else {
    normalized = text;
  }
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}
