import type { AppState, ClosedTrade } from '../models';
import { APP_ID, APP_VERSION, normalizeState } from './data_store';

export interface BackupFile {
  app: typeof APP_ID;
  version: number;
  exportedAt: string;
  state: AppState;
}

export function backupPayload(state: AppState, now = new Date()): BackupFile {
  return {
    app: APP_ID,
    version: APP_VERSION,
    exportedAt: now.toISOString(),
    state: normalizeState(state),
  };
}

export function csvEscape(value: string | number): string {
  const text = String(value);
  return /[",;\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function tradesToCsv(trades: ClosedTrade[]): string {
  const head = [
    'Sembol',
    'Ad',
    'Kategori',
    'Portföy',
    'Adet',
    'Alış',
    'Satış',
    'Alış Tarihi',
    'Satış Tarihi',
    'Stopaj %',
    'Brüt K/Z',
    'Net K/Z',
  ];
  const rows = trades.map((t) => {
    const gross = (t.sellPrice - t.buyPrice) * t.qty;
    const net = gross > 0 ? gross * (1 - t.taxRate) : gross;
    return [
      t.symbol,
      t.name,
      t.category,
      t.portfolioName,
      t.qty,
      t.buyPrice,
      t.sellPrice,
      t.buyDate,
      t.sellDate,
      (t.taxRate * 100).toFixed(2).replace('.', ','),
      gross.toFixed(2).replace('.', ','),
      net.toFixed(2).replace('.', ','),
    ];
  });
  return [head, ...rows].map((row) => row.map(csvEscape).join(';')).join('\r\n');
}
