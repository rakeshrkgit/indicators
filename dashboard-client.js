'use strict';

const DATA = window.DASHBOARD_DATA;
const THEME_KEY = 'daily-market-indicators-theme';
const systemTheme = window.matchMedia('(prefers-color-scheme: light)');

function readSavedTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' || saved === 'dark' ? saved : null;
  } catch {
    return null;
  }
}

function readThemeColors() {
  const style = getComputedStyle(document.documentElement);
  return {
    teal: style.getPropertyValue('--teal').trim(),
    blue: style.getPropertyValue('--blue').trim(),
    orange: style.getPropertyValue('--orange').trim(),
    red: style.getPropertyValue('--red').trim(),
    purple: style.getPropertyValue('--purple').trim(),
    muted: style.getPropertyValue('--muted').trim(),
    grid: style.getPropertyValue('--grid').trim(),
    text: style.getPropertyValue('--text').trim(),
  };
}

let themeOverride = readSavedTheme();
let selectedTheme = themeOverride || (systemTheme.matches ? 'light' : 'dark');
document.documentElement.dataset.theme = selectedTheme;
let COLORS = readThemeColors();
const SERIES = {
  macd: [
    ['MACD', 'macd', COLORS.blue, 'line'],
    ['Signal', 'macdSignal', COLORS.orange, 'line'],
    ['Histogram', 'macdHistogram', COLORS.teal, 'bar'],
  ],
  rsi: [['RSI', 'rsi', COLORS.purple, 'line']],
  atr: [['ATR', 'atr', COLORS.orange, 'line']],
  choppiness: [['Choppiness', 'choppiness', COLORS.blue, 'line']],
  adx: [
    ['ADX', 'adx', COLORS.orange, 'line'],
    ['+DI', 'plusDI', COLORS.teal, 'line'],
    ['−DI', 'minusDI', COLORS.red, 'line'],
  ],
  williams: [['Williams %R', 'williamsR', COLORS.purple, 'line']],
};

let selectedWindow = 'all';

function applyTheme(theme, persist = false) {
  selectedTheme = theme;
  document.documentElement.dataset.theme = theme;
  COLORS = readThemeColors();
  const toggle = document.getElementById('theme-toggle');
  toggle.setAttribute('aria-pressed', String(theme === 'light'));
  toggle.textContent = `${theme === 'light' ? 'Light' : 'Dark'} theme`;
  if (persist) {
    themeOverride = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* local file storage may be unavailable */ }
  }
  render();
}

function format(value) {
  return value === null || value === undefined
    ? '—'
    : Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function formatDate(time) {
  return new Date(time).toLocaleDateString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
  });
}

function fitCanvas(canvas) {
  const box = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(box.width * ratio);
  canvas.height = Math.round(box.height * ratio);
  const context = canvas.getContext('2d');
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { context, width: box.width, height: box.height };
}

function drawLegend(panel, entries) {
  const target = document.getElementById(`legend-${panel}`);
  target.innerHTML = entries.map(([label, , color]) =>
    `<span><i class="swatch" style="background:${color}"></i>${label}</span>`).join('');
}

function drawAxes(context, width, height, min, max, margin) {
  context.font = '10px system-ui';
  context.textBaseline = 'middle';
  for (let step = 0; step <= 4; step++) {
    const y = margin.top + (height - margin.top - margin.bottom) * step / 4;
    const value = max - (max - min) * step / 4;
    context.strokeStyle = COLORS.grid;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(margin.left, y);
    context.lineTo(width - margin.right, y);
    context.stroke();
    context.fillStyle = COLORS.muted;
    context.textAlign = 'right';
    context.fillText(format(value), margin.left - 7, y);
  }
  return {
    plotWidth: width - margin.left - margin.right,
    plotHeight: height - margin.top - margin.bottom,
  };
}

function showTooltip(panel, event, row, entries) {
  const box = event.currentTarget.parentElement.getBoundingClientRect();
  const tooltip = document.getElementById(`tip-${panel}`);
  tooltip.style.display = 'block';
  tooltip.style.left = `${Math.max(0, Math.min(event.clientX - box.left + 12, box.width - 175))}px`;
  tooltip.style.top = `${Math.max(0, Math.min(event.clientY - box.top + 8, box.height - 92))}px`;
  tooltip.textContent = [
    formatDate(row.time),
    ...entries.map(([name, key]) => `${name}: ${format(row[key])}`),
  ].join('\n');
}

function bindTimeTooltip(panel, canvas, entries, rows) {
  canvas.onmousemove = event => {
    if (!rows.length) return;
    const rect = canvas.getBoundingClientRect();
    const margin = { left: 54, right: 16 };
    const ratio = Math.max(0, Math.min(1,
      (event.clientX - rect.left - margin.left) / (rect.width - margin.left - margin.right)));
    const index = Math.round(ratio * (rows.length - 1));
    showTooltip(panel, event, rows[index], entries);
  };
  canvas.onmouseleave = () => {
    document.getElementById(`tip-${panel}`).style.display = 'none';
  };
}

function drawSeries(panel, rows, entries, options = {}) {
  const canvas = document.getElementById(`chart-${panel}`);
  const { context, width, height } = fitCanvas(canvas);
  const margin = { left: 56, right: 14, top: 12, bottom: 28 };
  drawLegend(panel, entries);

  const values = entries.flatMap(([, key]) => rows
    .map(row => row[key]).filter(value => value !== null && Number.isFinite(value)));
  if (!values.length) {
    context.fillStyle = COLORS.muted;
    context.fillText('No values available', margin.left, 32);
    return;
  }

  let min = options.min ?? Math.min(...values);
  let max = options.max ?? Math.max(...values);
  if (min === max) { min -= 1; max += 1; }
  if (options.pad !== false && options.min === undefined) {
    const padding = (max - min) * 0.08;
    min -= padding;
    max += padding;
  }
  const { plotWidth, plotHeight } = drawAxes(context, width, height, min, max, margin);
  const x = index => margin.left + (rows.length <= 1 ? 0 : index / (rows.length - 1)) * plotWidth;
  const y = value => margin.top + (max - value) / (max - min) * plotHeight;

  if (options.guides) {
    context.save();
    context.setLineDash([4, 4]);
    context.strokeStyle = '#71829b';
    for (const guide of options.guides) {
      context.beginPath();
      context.moveTo(margin.left, y(guide));
      context.lineTo(width - margin.right, y(guide));
      context.stroke();
    }
    context.restore();
  }

  for (const [, key, color, type] of entries) {
    if (type === 'bar') {
      const baseline = y(Math.max(min, Math.min(max, 0)));
      const barWidth = Math.max(1, plotWidth / rows.length * 0.68);
      rows.forEach((row, index) => {
        const value = row[key];
        if (value === null) return;
        context.fillStyle = value >= 0 ? COLORS.teal : COLORS.red;
        const pointY = y(value);
        context.fillRect(x(index) - barWidth / 2, Math.min(pointY, baseline), barWidth,
          Math.max(1, Math.abs(baseline - pointY)));
      });
      continue;
    }
    context.strokeStyle = color;
    context.lineWidth = 1.7;
    context.beginPath();
    let started = false;
    rows.forEach((row, index) => {
      const value = row[key];
      if (value === null) { started = false; return; }
      if (!started) { context.moveTo(x(index), y(value)); started = true; }
      else context.lineTo(x(index), y(value));
    });
    context.stroke();
  }

  context.fillStyle = COLORS.muted;
  context.textBaseline = 'top';
  context.textAlign = 'left';
  context.fillText(formatDate(rows[0].time), margin.left, height - margin.bottom + 8);
  context.textAlign = 'right';
  context.fillText(formatDate(rows[rows.length - 1].time), width - margin.right, height - margin.bottom + 8);
  bindTimeTooltip(panel, canvas, entries.map(([name, key]) => [name, key]), rows);
}

function drawPrice(rows) {
  const panel = 'price';
  const canvas = document.getElementById(`chart-${panel}`);
  const { context, width, height } = fitCanvas(canvas);
  const margin = { left: 62, right: 16, top: 12, bottom: 28 };
  drawLegend(panel, [
    ['Up candle', '', COLORS.teal], ['Down candle', '', COLORS.red], ['VWAP', 'vwap', COLORS.orange],
  ]);

  const min = Math.min(...rows.map(row => row.low));
  const max = Math.max(...rows.map(row => row.high));
  const padding = (max - min || 1) * 0.06;
  const low = min - padding;
  const high = max + padding;
  const { plotWidth, plotHeight } = drawAxes(context, width, height, low, high, margin);
  const x = index => margin.left + (rows.length <= 1 ? 0 : index / (rows.length - 1)) * plotWidth;
  const y = value => margin.top + (high - value) / (high - low) * plotHeight;
  const candleWidth = Math.max(1, Math.min(8, plotWidth / rows.length * 0.65));

  rows.forEach((row, index) => {
    const pointX = x(index);
    const color = row.close >= row.open ? COLORS.teal : COLORS.red;
    context.strokeStyle = color;
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(pointX, y(row.high));
    context.lineTo(pointX, y(row.low));
    context.stroke();
    const top = y(Math.max(row.open, row.close));
    const bottom = y(Math.min(row.open, row.close));
    context.fillRect(pointX - candleWidth / 2, top, candleWidth, Math.max(1, bottom - top));
  });

  context.strokeStyle = COLORS.orange;
  context.lineWidth = 1.8;
  context.beginPath();
  let started = false;
  rows.forEach((row, index) => {
    if (row.vwap === null) { started = false; return; }
    if (!started) { context.moveTo(x(index), y(row.vwap)); started = true; }
    else context.lineTo(x(index), y(row.vwap));
  });
  context.stroke();

  context.fillStyle = COLORS.muted;
  context.textBaseline = 'top';
  context.textAlign = 'left';
  context.fillText(formatDate(rows[0].time), margin.left, height - margin.bottom + 8);
  context.textAlign = 'right';
  context.fillText(formatDate(rows[rows.length - 1].time), width - margin.right, height - margin.bottom + 8);
  bindTimeTooltip(panel, canvas, [
    ['Open', 'open'], ['High', 'high'], ['Low', 'low'], ['Close', 'close'], ['VWAP', 'vwap'],
  ], rows);
}

function drawProfile(rows) {
  const panel = 'profile';
  const canvas = document.getElementById(`chart-${panel}`);
  const { context, width, height } = fitCanvas(canvas);
  const margin = { left: 72, right: 45, top: 12, bottom: 28 };
  drawLegend(panel, [['Shares traded', '', COLORS.blue]]);

  const min = Math.min(...rows.map(row => row.close));
  const max = Math.max(...rows.map(row => row.close));
  const count = min === max ? 1 : 50;
  const binWidth = count === 1 ? 0 : (max - min) / count;
  const bins = Array.from({ length: count }, (_, index) => ({
    lower: count === 1 ? min : min + index * binWidth,
    upper: count === 1 ? max : index === count - 1 ? max : min + (index + 1) * binWidth,
    volume: 0,
  }));
  for (const row of rows) {
    const index = count === 1 ? 0 : Math.min(count - 1, Math.floor((row.close - min) / binWidth));
    bins[index].volume += row.volume;
  }

  const maxVolume = Math.max(...bins.map(bin => bin.volume), 1);
  const plotHeight = height - margin.top - margin.bottom;
  const step = plotHeight / count;
  bins.forEach((bin, index) => {
    const y = margin.top + (count - 1 - index) * step;
    const barWidth = (width - margin.left - margin.right) * bin.volume / maxVolume;
    context.fillStyle = COLORS.blue;
    context.globalAlpha = 0.72;
    context.fillRect(margin.left, y + 1, barWidth, Math.max(1, step - 2));
    context.globalAlpha = 1;
    context.fillStyle = COLORS.muted;
    context.font = '9px system-ui';
    context.textAlign = 'right';
    context.textBaseline = 'middle';
    if (index % Math.ceil(count / 8) === 0 || index === count - 1) {
      context.fillText(format(bin.lower), margin.left - 7, y + step / 2);
    }
    if (bin.volume > 0 && barWidth > 44) {
      context.textAlign = 'left';
      context.fillStyle = COLORS.text;
      context.fillText(format(bin.volume), margin.left + barWidth + 5, y + step / 2);
    }
  });

  canvas.onmousemove = event => {
    const rect = canvas.getBoundingClientRect();
    const index = Math.max(0, Math.min(count - 1,
      count - 1 - Math.floor((event.clientY - rect.top - margin.top) / (plotHeight / count))));
    const bin = bins[index];
    const tooltip = document.getElementById(`tip-${panel}`);
    tooltip.style.display = 'block';
    tooltip.style.left = `${Math.max(0, Math.min(event.clientX - rect.left + 12, rect.width - 180))}px`;
    tooltip.style.top = `${Math.max(0, Math.min(event.clientY - rect.top + 8, rect.height - 70))}px`;
    tooltip.textContent = `Price: ${format(bin.lower)} to ${format(bin.upper)}\nShares Traded: ${format(bin.volume)}`;
  };
  canvas.onmouseleave = () => {
    document.getElementById(`tip-${panel}`).style.display = 'none';
  };
}

function render() {
  const last = DATA[DATA.length - 1];
  const days = selectedWindow === 'all' ? Infinity : Number(selectedWindow);
  const cutoff = days === Infinity ? -Infinity : last.time - days * 86400000;
  const rows = DATA.filter(row => row.time >= cutoff);
  document.getElementById('range-label').textContent =
    `${formatDate(rows[0].time)} — ${formatDate(rows[rows.length - 1].time)} · ${rows.length} trading sessions`;
  drawPrice(rows);
  drawSeries('macd', rows, SERIES.macd);
  drawSeries('rsi', rows, SERIES.rsi, { min: 0, max: 100, pad: false, guides: [30, 70] });
  drawSeries('atr', rows, SERIES.atr);
  drawSeries('choppiness', rows, SERIES.choppiness, { min: 0, max: 100, pad: false });
  drawSeries('adx', rows, SERIES.adx, { min: 0, max: 100, pad: false, guides: [25] });
  drawSeries('williams', rows, SERIES.williams, { min: -100, max: 0, pad: false, guides: [-80, -20] });
  drawProfile(rows);
}

document.querySelectorAll('[data-window]').forEach(button => {
  button.addEventListener('click', () => {
    selectedWindow = button.dataset.window;
    document.querySelectorAll('[data-window]').forEach(candidate => {
      candidate.classList.toggle('active', candidate === button);
    });
    render();
  });
});
document.getElementById('theme-toggle').addEventListener('click', () => {
  applyTheme(selectedTheme === 'dark' ? 'light' : 'dark', true);
});
systemTheme.addEventListener('change', event => {
  if (!themeOverride) applyTheme(event.matches ? 'light' : 'dark');
});
window.addEventListener('resize', render);
applyTheme(selectedTheme);
