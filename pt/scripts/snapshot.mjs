#!/usr/bin/env node
/**
 * Canlı piyasa verisini indirip public/data/snapshot.json içine yazar.
 * Uygulama çevrimdışıyken bu dosyayı yedek olarak kullanır.
 *
 * Kullanım: npm run snapshot
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const LIVE_URL =
  'https://raw.githubusercontent.com/fkcengizhan-crypto/piyasa_verileri/main/piyasa_verileri.json.gz';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TARGET = resolve(ROOT, 'public/data/snapshot.json');

const TIMEOUT_MS = 30_000;

function isPositive(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function cleanStocks(items) {
  if (!Array.isArray(items)) return [];
  const out = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const k = typeof item.k === 'string' ? item.k.trim() : '';
    if (!k || !isPositive(item.p)) continue;
    out.push({
      k,
      p: item.p,
      n: typeof item.n === 'string' ? item.n.trim() : k,
      ch: typeof item.ch === 'number' && Number.isFinite(item.ch) ? item.ch : null,
    });
  }
  return out;
}

function cleanFunds(items) {
  if (!Array.isArray(items)) return [];
  const out = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const k = typeof item.k === 'string' ? item.k.trim() : '';
    if (!k || !isPositive(item.p)) continue;
    out.push({
      k,
      p: item.p,
      n: typeof item.n === 'string' ? item.n.trim() : k,
      t: typeof item.t === 'string' ? item.t.trim() : '',
      ch: typeof item.ch === 'number' && Number.isFinite(item.ch) ? item.ch : null,
    });
  }
  return out;
}

function cleanMarket(items) {
  if (!Array.isArray(items)) return [];
  const out = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const k = typeof item.k === 'string' ? item.k.trim() : '';
    if (!k || !isPositive(item.p)) continue;
    out.push({
      k,
      p: item.p,
      ch: typeof item.ch === 'number' && Number.isFinite(item.ch) ? item.ch : null,
    });
  }
  return out;
}

async function main() {
  process.stdout.write(`indiriliyor: ${LIVE_URL}\n`);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let buffer;
  try {
    const response = await fetch(LIVE_URL, {
      signal: controller.signal,
      headers: { accept: 'application/gzip, application/octet-stream' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
    buffer = Buffer.from(await response.arrayBuffer());
  } finally {
    clearTimeout(timer);
  }

  const text = gunzipSync(buffer).toString('utf8');
  const raw = JSON.parse(text);

  const stocks = cleanStocks(raw.stocks);
  const funds = cleanFunds(raw.funds);
  const market = cleanMarket(raw.market);

  if (stocks.length === 0 && funds.length === 0) {
    throw new Error('İndirilen veride hisse ve fon listesi boş; dosya yazılmadı.');
  }

  const payload = {
    v: typeof raw.v === 'number' ? raw.v : 1,
    updated: typeof raw.updated === 'string' ? raw.updated : '',
    stocks,
    funds,
    market,
  };

  await mkdir(dirname(TARGET), { recursive: true });
  await writeFile(TARGET, `${JSON.stringify(payload)}\n`, 'utf8');

  const kb = (Buffer.byteLength(JSON.stringify(payload)) / 1024).toFixed(1);
  process.stdout.write(
    `yazıldı: public/data/snapshot.json — ${stocks.length} hisse, ${funds.length} fon, ${market.length} piyasa satırı (${kb} kB)\n`,
  );
  process.stdout.write(`güncelleme damgası: ${payload.updated || '—'}\n`);
}

main().catch((error) => {
  process.stderr.write(`snapshot başarısız: ${error.message}\n`);
  process.exitCode = 1;
});
