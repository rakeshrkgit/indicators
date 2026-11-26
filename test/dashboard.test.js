const test = require('node:test');
const assert = require('node:assert/strict');
const { buildDashboardHtml } = require('../dashboard');

const rows = [{
  Date: '01-OCT-2024', Open: '10', High: '12', Low: '9', Close: '11', 'Shares Traded': '100',
  VWAP: '10.5', MACD: '', MACD_Signal: '', MACD_Histogram: '', RSI_14: '', ATR_14: '',
  Choppiness_14: '', ADX_14: '', Plus_DI_14: '', Minus_DI_14: '', Williams_R_14: '',
}];

test('generates a standalone dashboard with all requested chart panels and controls', () => {
  const html = buildDashboardHtml(rows, 'NIFTY 50');
  for (const text of ['NIFTY 50', 'Price & VWAP', 'MACD', 'RSI', 'ATR', 'Choppiness', 'ADX & Directional Indicators', 'Williams %R', 'Volume Profile', '1M', '3M', '6M', '1Y', 'All']) {
    assert.ok(html.includes(text), `dashboard should include ${text}`);
  }
  assert.equal((html.match(/NIFTY 50/g) || []).length, 2);
  assert.match(html, /<canvas/);
  assert.doesNotMatch(html, /https?:\/\//);
});

test('escapes titles and preserves warmup gaps', () => {
  const html = buildDashboardHtml(rows, '</script><script>alert(1)</script>');
  assert.ok(html.includes('&lt;/script&gt;'));
  assert.equal((html.match(/<script>/g) || []).length, 1);
  assert.ok(html.includes('"rsi":null'));
});

test('rejects chart rows with invalid or nonchronological dates', () => {
  assert.throws(() => buildDashboardHtml([{ ...rows[0], Date: 'not-a-date' }]), /Invalid chart date/);
  assert.throws(() => buildDashboardHtml([rows[0], { ...rows[0] }]), /strictly chronological/);
});


test('includes an accessible persistent theme toggle and both theme palettes', () => {
  const html = buildDashboardHtml(rows, 'NIFTY 50');
  assert.match(html, /id="theme-toggle"/);
  assert.match(html, /aria-pressed/);
  assert.match(html, /prefers-color-scheme/);
  assert.match(html, /localStorage/);
  assert.match(html, /data-theme="light"/);
  assert.match(html, /data-theme="dark"/);
});

test('removes a leading BOM from inline CSS and script assets', () => {
  const html = buildDashboardHtml(rows, 'NIFTY 50');
  assert.doesNotMatch(html, /<style>\uFEFF/);
  assert.doesNotMatch(html, /<script>window\.DASHBOARD_DATA=[^\n]*\n\uFEFF/);
});
