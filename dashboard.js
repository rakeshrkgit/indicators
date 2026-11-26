'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ASSETS = __dirname;
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function normalizeRow(row) {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key.trim().toLowerCase(), value]));
}

function numberOrNull(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const number = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
  if (!Number.isFinite(number)) throw new TypeError(`Invalid numeric chart value: ${value}`);
  return number;
}

function parseDate(value, index) {
  const text = String(value ?? '').trim();
  const named = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(text);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  let date;
  if (named) {
    const month = MONTHS.indexOf(named[2].toUpperCase());
    if (month < 0) throw new TypeError(`Invalid chart date at row ${index + 1}: ${text}`);
    date = new Date(Date.UTC(Number(named[3]), month, Number(named[1])));
    if (date.getUTCMonth() !== month || date.getUTCDate() !== Number(named[1])) throw new TypeError(`Invalid chart date at row ${index + 1}: ${text}`);
  } else if (iso) {
    date = new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
    if (date.getUTCFullYear() !== Number(iso[1]) || date.getUTCMonth() !== Number(iso[2]) - 1 || date.getUTCDate() !== Number(iso[3])) throw new TypeError(`Invalid chart date at row ${index + 1}: ${text}`);
  } else {
    throw new TypeError(`Invalid chart date at row ${index + 1}: ${text}`);
  }
  return { date: text, time: date.getTime() };
}

function chartData(rows) {
  if (!Array.isArray(rows)) throw new TypeError('Chart rows must be an array');
  let previousTime = -Infinity;
  return rows.map((source, index) => {
    const row = normalizeRow(source);
    const parsedDate = parseDate(row.date, index);
    const item = {
      ...parsedDate,
      open: numberOrNull(row.open),
      high: numberOrNull(row.high),
      low: numberOrNull(row.low),
      close: numberOrNull(row.close),
      volume: numberOrNull(row['shares traded'] ?? row.volume),
      vwap: numberOrNull(row.vwap),
      macd: numberOrNull(row.macd),
      macdSignal: numberOrNull(row.macd_signal),
      macdHistogram: numberOrNull(row.macd_histogram),
      rsi: numberOrNull(row.rsi_14 ?? row.rsi),
      atr: numberOrNull(row.atr_14 ?? row.atr),
      choppiness: numberOrNull(row.choppiness_14 ?? row.choppiness),
      adx: numberOrNull(row.adx_14 ?? row.adx),
      plusDI: numberOrNull(row.plus_di_14 ?? row.plusdi),
      minusDI: numberOrNull(row.minus_di_14 ?? row.minusdi),
      williamsR: numberOrNull(row.williams_r_14 ?? row.williamsr),
    };
    for (const field of ['open', 'high', 'low', 'close', 'volume']) {
      if (item[field] === null) throw new TypeError(`Missing required ${field} at row ${index + 1}`);
    }
    if (item.time <= previousTime) throw new RangeError(`Chart dates must be strictly chronological at row ${index + 1}`);
    previousTime = item.time;
    return item;
  });
}

function htmlEscape(text) {
  return String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function readAsset(name) {
  return fs.readFileSync(path.join(ASSETS, name), 'utf8').replace(/^\uFEFF/, '');
}

function panelMarkup() {
  const panels = [
    ['price', 'Price & VWAP', 'Candles with cumulative VWAP'],
    ['macd', 'MACD', '12 / 26 / 9 EMA'],
    ['rsi', 'RSI', '14 period · 30 / 70 reference levels'],
    ['atr', 'ATR', '14 period true range'],
    ['choppiness', 'Choppiness', '14 period index · 0–100'],
    ['adx', 'ADX & Directional Indicators', '14 period ADX, +DI and −DI'],
    ['williams', 'Williams %R', '14 period · −80 / −20 reference levels'],
    ['profile', 'Volume Profile', 'Daily volume grouped by close price'],
  ];
  return panels.map(([id, title, note]) => `<section class="panel"><div class="panel-heading"><div><h2>${title}</h2><p>${note}</p></div><div class="legend" id="legend-${id}"></div></div><div class="plot"><canvas id="chart-${id}" aria-label="${title} chart"></canvas><div class="tooltip" id="tip-${id}" role="status"></div></div></section>`).join('\n');
}

function buildDashboardHtml(rows, title = 'Daily Market Indicators') {
  const data = chartData(rows);
  if (!data.length) throw new RangeError('Cannot create a dashboard without chart rows');
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const template = readAsset('dashboard-template.html');
  const styles = readAsset('dashboard.css');
  const client = readAsset('dashboard-client.js');
  return template
    .replaceAll('{{TITLE}}', htmlEscape(title))
    .replace('{{STYLES}}', styles)
    .replace('{{PANELS}}', panelMarkup())
    .replace('{{DATA}}', json)
    .replace('{{CLIENT}}', client);
}

module.exports = { buildDashboardHtml, chartData };

