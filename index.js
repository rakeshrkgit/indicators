'use strict';

const DEFAULTS = Object.freeze({
  rsiPeriod: 14,
  macdFast: 12,
  macdSlow: 26,
  macdSignal: 9,
  atrPeriod: 14,
  chopPeriod: 14,
  adxPeriod: 14,
  williamsPeriod: 14,
});

function dateOrdinal(value, index) {
  let year, month, day;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value).trim());
  const named = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(String(value).trim());
  if (iso) [, year, month, day] = iso;
  else if (named) {
    [, day, month, year] = named;
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    month = String(months.indexOf(month.toUpperCase()) + 1).padStart(2, '0');
  } else throw new TypeError(`Invalid date at row ${index + 1}: ${value}`);
  const ordinal = Date.UTC(Number(year), Number(month) - 1, Number(day));
  const date = new Date(ordinal);
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() + 1 !== Number(month) || date.getUTCDate() !== Number(day)) {
    throw new TypeError(`Invalid date at row ${index + 1}: ${value}`);
  }
  return ordinal;
}

function validateBars(bars) {
  if (!Array.isArray(bars)) throw new TypeError('Bars must be an array');
  let previousDate = -Infinity;
  bars.forEach((bar, index) => {
    if (!bar || typeof bar !== 'object') throw new TypeError(`Invalid bar at row ${index + 1}`);
    const date = dateOrdinal(bar.date, index);
    if (date <= previousDate) throw new RangeError(`Bars must be strictly chronological; row ${index + 1} is out of order or duplicated`);
    previousDate = date;
    for (const field of ['open', 'high', 'low', 'close', 'volume']) {
      if (typeof bar[field] !== 'number' || !Number.isFinite(bar[field])) throw new TypeError(`Invalid ${field} at row ${index + 1}`);
    }
    if (bar.volume < 0) throw new RangeError(`Volume must not be negative at row ${index + 1}`);
    if (bar.high < bar.low || bar.high < Math.max(bar.open, bar.close) || bar.low > Math.min(bar.open, bar.close)) {
      throw new RangeError(`Invalid high/low relationship at row ${index + 1}`);
    }
  });
}

function ema(values, period) {
  const result = Array(values.length).fill(null);
  if (values.length < period) return result;
  const alpha = 2 / (period + 1);
  let current = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  result[period - 1] = current;
  for (let i = period; i < values.length; i++) {
    current = alpha * values[i] + (1 - alpha) * current;
    result[i] = current;
  }
  return result;
}

function positiveInteger(options, name) {
  const value = options[name];
  if (!Number.isInteger(value) || value < 1) throw new RangeError(`${name} must be a positive integer`);
  return value;
}

function calculateIndicators(bars, options = {}) {
  validateBars(bars);
  const settings = { ...DEFAULTS, ...options };
  const periods = Object.fromEntries(Object.keys(DEFAULTS).map(key => [key, positiveInteger(settings, key)]));
  if (periods.macdFast >= periods.macdSlow) throw new RangeError('macdFast must be less than macdSlow');

  const count = bars.length;
  const result = bars.map(() => ({
    rsi: null, vwap: null, macd: null, macdSignal: null, macdHistogram: null,
    atr: null, choppiness: null, adx: null, plusDI: null, minusDI: null, williamsR: null,
  }));
  const closes = bars.map(bar => bar.close);
  const trueRanges = [];
  const plusMoves = [];
  const minusMoves = [];
  let cumulativePV = 0;
  let cumulativeVolume = 0;
  for (let i = 0; i < count; i++) {
    const bar = bars[i];
    cumulativePV += ((bar.high + bar.low + bar.close) / 3) * bar.volume;
    cumulativeVolume += bar.volume;
    if (cumulativeVolume > 0) result[i].vwap = cumulativePV / cumulativeVolume;
    if (i === 0) {
      trueRanges.push(bar.high - bar.low);
      plusMoves.push(0);
      minusMoves.push(0);
    } else {
      const previous = bars[i - 1];
      trueRanges.push(Math.max(bar.high - bar.low, Math.abs(bar.high - previous.close), Math.abs(bar.low - previous.close)));
      const up = bar.high - previous.high;
      const down = previous.low - bar.low;
      plusMoves.push(up > down && up > 0 ? up : 0);
      minusMoves.push(down > up && down > 0 ? down : 0);
    }
  }

  const rsiPeriod = periods.rsiPeriod;
  let gain = 0, loss = 0;
  for (let i = 1; i < count; i++) {
    const change = closes[i] - closes[i - 1];
    const up = Math.max(change, 0), down = Math.max(-change, 0);
    if (i <= rsiPeriod) { gain += up; loss += down; }
    else {
      gain = ((rsiPeriod - 1) * gain + up) / rsiPeriod;
      loss = ((rsiPeriod - 1) * loss + down) / rsiPeriod;
    }
    if (i >= rsiPeriod) result[i].rsi = loss === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / loss);
  }

  const fast = ema(closes, periods.macdFast);
  const slow = ema(closes, periods.macdSlow);
  const macdValues = Array(count).fill(null);
  const signalInputs = [];
  for (let i = 0; i < count; i++) {
    if (fast[i] !== null && slow[i] !== null) {
      macdValues[i] = fast[i] - slow[i];
      signalInputs.push({ index: i, value: macdValues[i] });
      result[i].macd = macdValues[i];
    }
  }
  if (signalInputs.length >= periods.macdSignal) {
    const alpha = 2 / (periods.macdSignal + 1);
    let signal = signalInputs.slice(0, periods.macdSignal).reduce((sum, item) => sum + item.value, 0) / periods.macdSignal;
    for (let j = periods.macdSignal - 1; j < signalInputs.length; j++) {
      if (j >= periods.macdSignal) signal = alpha * signalInputs[j].value + (1 - alpha) * signal;
      const index = signalInputs[j].index;
      result[index].macdSignal = signal;
      result[index].macdHistogram = macdValues[index] - signal;
    }
  }

  const atrPeriod = periods.atrPeriod;
  let atr = 0;
  for (let i = 0; i < count; i++) {
    if (i < atrPeriod) atr += trueRanges[i] / atrPeriod;
    else atr = (atr * (atrPeriod - 1) + trueRanges[i]) / atrPeriod;
    if (i >= atrPeriod - 1) result[i].atr = atr;
  }

  const chopPeriod = periods.chopPeriod;
  for (let i = chopPeriod - 1; i < count; i++) {
    const rangeSlice = bars.slice(i - chopPeriod + 1, i + 1);
    const highest = Math.max(...rangeSlice.map(bar => bar.high));
    const lowest = Math.min(...rangeSlice.map(bar => bar.low));
    const trSum = trueRanges.slice(i - chopPeriod + 1, i + 1).reduce((sum, value) => sum + value, 0);
    if (highest > lowest && trSum > 0) result[i].choppiness = 100 * Math.log10(trSum / (highest - lowest)) / Math.log10(chopPeriod);
  }

  const adxPeriod = periods.adxPeriod;
  let smoothTR = 0, smoothPlus = 0, smoothMinus = 0;
  const dxValues = [];
  for (let i = 0; i < count; i++) {
    if (i < adxPeriod) {
      smoothTR += trueRanges[i]; smoothPlus += plusMoves[i]; smoothMinus += minusMoves[i];
    } else {
      smoothTR = smoothTR - smoothTR / adxPeriod + trueRanges[i];
      smoothPlus = smoothPlus - smoothPlus / adxPeriod + plusMoves[i];
      smoothMinus = smoothMinus - smoothMinus / adxPeriod + minusMoves[i];
    }
    if (i >= adxPeriod - 1 && smoothTR > 0) {
      const plusDI = 100 * smoothPlus / smoothTR;
      const minusDI = 100 * smoothMinus / smoothTR;
      const dx = plusDI + minusDI === 0 ? 0 : 100 * Math.abs(plusDI - minusDI) / (plusDI + minusDI);
      result[i].plusDI = plusDI;
      result[i].minusDI = minusDI;
      dxValues.push({ index: i, value: dx });
    }
  }
  if (dxValues.length >= adxPeriod) {
    let adx = dxValues.slice(0, adxPeriod).reduce((sum, item) => sum + item.value, 0) / adxPeriod;
    result[dxValues[adxPeriod - 1].index].adx = adx;
    for (let j = adxPeriod; j < dxValues.length; j++) {
      adx = ((adxPeriod - 1) * adx + dxValues[j].value) / adxPeriod;
      result[dxValues[j].index].adx = adx;
    }
  }

  const williamsPeriod = periods.williamsPeriod;
  for (let i = williamsPeriod - 1; i < count; i++) {
    const window = bars.slice(i - williamsPeriod + 1, i + 1);
    const highest = Math.max(...window.map(bar => bar.high));
    const lowest = Math.min(...window.map(bar => bar.low));
    if (highest > lowest) result[i].williamsR = -100 * (highest - bars[i].close) / (highest - lowest);
  }
  return result;
}

function volumeProfile(bars, binCount = 50) {
  validateBars(bars);
  if (!Number.isInteger(binCount) || binCount < 1) throw new RangeError('binCount must be a positive integer');
  if (bars.length === 0) return [];
  const min = Math.min(...bars.map(bar => bar.close));
  const max = Math.max(...bars.map(bar => bar.close));
  if (min === max) return [{ lower: min, upper: max, volume: bars.reduce((sum, bar) => sum + bar.volume, 0) }];
  const width = (max - min) / binCount;
  const bins = Array.from({ length: binCount }, (_, index) => ({
    lower: min + width * index,
    upper: index === binCount - 1 ? max : min + width * (index + 1),
    volume: 0,
  }));
  for (const bar of bars) bins[Math.min(binCount - 1, Math.floor((bar.close - min) / width))].volume += bar.volume;
  return bins;
}

function parseCsvTable(text) {
  const records = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field.trim().length === 0) { field = ''; quoted = true; }
    else if (char === ',') { row.push(records.length === 0 ? field : field.trim()); field = ''; }
    else if (char === '\n') { row.push(field.trim()); records.push(row); row = []; field = ''; }
    else if (char !== '\r') field += char;
  }
  if (quoted) throw new SyntaxError('Unclosed quoted field in CSV');
  if (field.length || row.length) { row.push(records.length === 0 ? field : field.trim()); records.push(row); }
  while (records.length && records[records.length - 1].every(value => value === '')) records.pop();
  if (!records.length) return { headers: [], rows: [] };
  const headers = records.shift().map((header, index) => header.replace(/^\uFEFF/, '') || 'column' + (index + 1));
  const normalized = headers.map((header, index) => header.replace(/^\uFEFF/, '').trim().toLowerCase() || `column${index + 1}`);
  const rows = records.map(values => Object.fromEntries(normalized.map((header, index) => [header, values[index] ?? ''])));
  return { headers, rows };
}

function parseCsv(text) {
  return parseCsvTable(text).rows;
}
function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function serializeCsv(headers, rows) {
  return [headers, ...rows.map(row => headers.map(header => row[header]))].map(row => row.map(csvCell).join(',')).join('\n') + '\n';
}

function rowsToBars(rows) {
  const aliases = {
    date: ['date'], open: ['open'], high: ['high'], low: ['low'], close: ['close'],
    volume: ['shares traded', 'volume', 'shares_traded'],
  };
  const columns = {};
  for (const [field, choices] of Object.entries(aliases)) {
    columns[field] = choices.find(choice => rows.length && Object.hasOwn(rows[0], choice));
    if (!columns[field]) throw new TypeError(`CSV is missing required ${field} column`);
  }
  return rows.map((row, index) => {
    const bar = { date: row[columns.date] };
    for (const field of ['open', 'high', 'low', 'close', 'volume']) {
      bar[field] = Number(row[columns[field]].replace(/,/g, ''));
      if (!Number.isFinite(bar[field])) throw new TypeError(`Invalid ${field} at row ${index + 2}`);
    }
    return bar;
  });
}

module.exports = { calculateIndicators, volumeProfile, parseCsv, parseCsvTable, serializeCsv, rowsToBars, DEFAULTS };



